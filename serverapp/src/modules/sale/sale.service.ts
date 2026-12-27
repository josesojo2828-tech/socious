import {  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BUSINESS_PAYMENT_METHOD_CODES,
  CASHEA_PAYMENT_METHOD,
} from "src/shared/constants/payment-methods";
import { computeCreditDueDate } from "./util/credit-due-date";
import {
  CASHEA_CADENCE_DAYS,
  buildCasheaSchedule,
  casheaFinancedUSD,
  validateCasheaPlan,
} from "./util/cashea-plan";
import { resolveReportRange } from "src/shared/utils/report-range";
import { PrismaService } from "nestjs-prisma";
import { PaymentStatus, ProductStatus, SaleStatus } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { ExchangeService } from "../exchange/exchange.service";
import { deriveProductStatus } from "../product/product.service";
import { TenantSettingsService } from "src/shared/services/tenant-settings.service";
import { SequenceService, SequenceDb } from "src/shared/services/sequence.service";
import {
  buildDocumentTotals,
  buildPaymentAmounts,
  derivePaymentStatus,
  remainingBalance,
  round2,
  type RateSnapshot,
} from "src/shared/utils/money";
import { applyBomStock } from "src/shared/utils/bom-stock";
import {
  applyLotOutflow,
  ensureOpeningLot,
  planLotAllocation,
  restoreLotQuantity,
  type LotAllocation,
} from "../product-lot/lot-stock";
import { currencyForPaymentMethod } from "src/shared/constants/payment-methods";
import { randomBytes } from "crypto";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { emitEvent } from "src/shared/event/event-envelope";
import type { EventName } from "src/shared/event/event-taxonomy";
import {
  AddSaleItemsDto,
  AddSalePaymentDto,
  ApplyClientPaymentDto,
  CreateSaleDto,
  ListSalesQueryDto,
  SaleItemInputDto,
  SalesReportQueryDto,
  WaiveSaleDto,
} from "./dto/sale.dto";
import { computeSaleBalance, summarizeClientBalances } from "./sale-balance";
import { buildSaleInvoiceWorkbookBuffer } from "./sale-invoice-excel";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Accounts-receivable open items are listed with a hard cap so a tenant with
 * thousands of unpaid invoices does not ship an unbounded payload. The cap is
 * explicit and the response reports `openItemsTotal`/`truncated`, so nothing is
 * hidden silently: the UI can say "showing the first N of M".
 */
const OPEN_ITEMS_CAP = 1000;

export interface SaleScope {
  organizationId: string | null;
  createdById?: string | null;
}

interface ResolvedItem {
  productId: string | null;
  presentationId: string | null;
  productName: string;
  quantity: number;
  unitPriceUSD: number;
  /** Cost snapshot at sale time (used by finance reports). */
  unitCostUSD: number;
  discountUSD: number;
  taxRate: number;
  taxUSD: number;
  totalUSD: number;
  isService: boolean;
  /** Rollo elegido por el vendedor, o null cuando se consume por FIFO. */
  lotId: string | null;
  /** Lotes que sirven esta línea (vacío si el producto no controla rollos). */
  lotPlan: LotAllocation[];
}

/**
 * Sales and invoicing (S7).
 *
 * The document is ACCRUAL: `issueDate` is when the sale happened and it is
 * what monthly reports count. Each `SalePayment` carries its own `paidAt`, so a
 * sale issued in January and settled in May still reports as January revenue
 * with a May collection. Rates are frozen on the document and never re-read.
 */
@Injectable()
export class SaleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeService: ExchangeService,
    private readonly sequenceService: SequenceService,
    private readonly tenantSettings: TenantSettingsService,
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * S2: a tenant with `cash.shiftControl` off never attaches a sale to a shift
   * (the cash register is always active). Passing one explicitly is a config
   * mismatch, not a silent no-op.
   */
  private async assertCashShiftAllowed(
    scope: SaleScope,
    cashShiftId: string | null | undefined,
  ): Promise<void> {
    if (!cashShiftId) return;

    const settings = await this.tenantSettings.get(scope.organizationId);
    if (settings.cash.shiftControl) return;

    throw new ConflictException(
      "El control de caja está desactivado: registra la venta sin turno de caja o habilita el control en Configuración.",
    );
  }

  private scopeWhere(organizationId: string | null): Prisma.SaleWhereInput {
    return { organizationId, deletedAt: null };
  }

  /** URL-safe opaque invoice id (never the sequential sale number). */
  private generatePublicId(): string {
    return randomBytes(9).toString("base64url");
  }

  /**
   * Adds the canonical balance fields to a sale response. Every read surface
   * (list, detail, reports) uses this same computation.
   */
  private withSaleBalance<
    T extends {
      totalUSD: unknown;
      waivedUSD?: unknown;
      casheaFinancedUSD?: unknown;
      payments?: Array<{ amountUSD: unknown; paymentMethod?: string | null }> | null;
      returns?: Array<{ totalUSD: unknown }> | null;
    },
  >(sale: T) {
    const balance = computeSaleBalance(sale);
    return {
      ...sale,
      ...balance,
    };
  }

  // ------------------------------------------------------------------
  // Create
  // ------------------------------------------------------------------

  /**
   * Creates a sale. `options.skipStock` is the financial-only path used by the
   * historical import: it still validates the products and computes totals,
   * payments and the client balance, but neither checks nor moves stock.
   */
  async create(
    scope: SaleScope,
    data: CreateSaleDto,
    options: { skipStock?: boolean; skipWholesale?: boolean } = {},
  ) {
    const skipStock = options.skipStock === true;
    /**
     * Documentos con precio ya cerrado (pedido online, importacion): el
     * mayorista no reescribe lo que el cliente ya aceptó pagar.
     */
    const skipWholesale = options.skipWholesale === true || skipStock;
    if (!data.items?.length) {
      throw new BadRequestException("La venta necesita al menos un artículo.");
    }

    // A credit sale (any credit terms or an explicit due date) is a debt
    // against a client: without one there is nobody to charge, so the document
    // is refused instead of becoming an anonymous receivable. Cash sales keep
    // working without a client.
    const isCreditSale = Boolean(data.creditCadence) || Boolean(data.dueDate);
    if (isCreditSale && !data.clientId?.trim()) {
      throw new BadRequestException(
        "Las ventas a crédito requieren un cliente.",
      );
    }

    await this.assertCashShiftAllowed(scope, data.cashShiftId);

    for (const payment of data.payments ?? []) {
      await this.assertPaymentMethod(scope.organizationId, payment.paymentMethod);
    }

    const rates = await this.exchangeService.resolveRates(
      scope.organizationId,
      { rateBcv: data.rateBcv, rateUsdt: data.rateUsdt },
    );

    return this.prisma.$transaction(async (tx) => {
      const items = await this.resolveItems(
        scope,
        data.items,
        tx,
        skipStock,
        skipWholesale,
      );

      const subtotalUSD = round2(
        items.reduce((sum, item) => sum + item.quantity * item.unitPriceUSD, 0),
      );
      const discountUSD = round2(data.discountUSD ?? 0);
      const taxUSD = round2(items.reduce((sum, item) => sum + item.taxUSD, 0));

      const totals = buildDocumentTotals(
        { subtotalUSD, discountUSD, taxUSD },
        rates,
      );

      // The sale is ACCRUAL: a back-dated issue must also drive the credit
      // terms, so the due date is counted from the issue date (falling back to
      // today for a missing/invalid one), never from "now".
      const issueDate = data.issueDate ? new Date(data.issueDate) : new Date();

      let dueDate = data.dueDate ? new Date(data.dueDate) : null;
      let creditTerms: string | null = null;
      if (data.creditCadence) {
        creditTerms = JSON.stringify({
          cadence: data.creditCadence,
          everyNDays: data.creditEveryNDays ?? null,
          monthlyDay: data.creditMonthlyDay ?? null,
        });
        if (!dueDate) {
          const from = Number.isNaN(issueDate.getTime())
            ? new Date()
            : issueDate;
          dueDate = computeCreditDueDate(
            data.creditCadence,
            {
              everyNDays: data.creditEveryNDays,
              monthlyDay: data.creditMonthlyDay,
            },
            from,
          );
        }
      }

      // Client validity + credit-limit enforcement (server-side authority):
      // a credit sale (or any unpaid balance left on the client) may never
      // exceed `creditLimitUSD`. A limit of 0 means "no limit configured".
      let clientRow: { id: string; creditLimitUSD: unknown } | null = null;
      if (data.clientId) {
        clientRow = await tx.client.findFirst({
          where: {
            id: data.clientId,
            organizationId: scope.organizationId,
            deletedAt: null,
          },
          select: { id: true, creditLimitUSD: true },
        });
        if (!clientRow) {
          throw new NotFoundException("Cliente no encontrado.");
        }
      }

      // Cashea (BNPL): the plan is frozen on the document. The financed part is
      // a receivable against Cashea, so it never becomes the client's debt.
      let casheaPlan: {
        casheaInitialUSD: number;
        casheaFinancedUSD: number;
        casheaInstallmentCount: number;
        casheaInstallmentUSD: number;
        casheaFirstDueDate: Date;
      } | null = null;
      if (data.cashea) {
        const invalid = validateCasheaPlan(totals.totalUSD, data.cashea);
        if (invalid) throw new BadRequestException(invalid);

        const firstDueDate = new Date(data.cashea.firstDueDate);
        if (Number.isNaN(firstDueDate.getTime())) {
          throw new BadRequestException(
            "La fecha de la primera cuota de Cashea no es válida.",
          );
        }

        casheaPlan = {
          casheaInitialUSD: round2(data.cashea.initialUSD),
          casheaFinancedUSD: casheaFinancedUSD(
            totals.totalUSD,
            data.cashea.initialUSD,
          ),
          casheaInstallmentCount: data.cashea.installmentCount,
          casheaInstallmentUSD: round2(data.cashea.installmentUSD),
          casheaFirstDueDate: firstDueDate,
        };
      }

      if (clientRow) {
        const clientPaidInputUSD = round2(
          (data.payments ?? []).reduce((sum, payment) => {
            if (payment.paymentMethod === CASHEA_PAYMENT_METHOD) return sum;
            const paymentCurrency =
              currencyForPaymentMethod(payment.paymentMethod) ??
              payment.currency;
            const converted = buildPaymentAmounts(
              Number(payment.amountOriginal),
              paymentCurrency,
              rates,
            );
            return sum + converted.amountUSD;
          }, 0),
        );
        const owedByClient = Math.max(
          0,
          round2(
            remainingBalance(totals.totalUSD, clientPaidInputUSD) -
              (casheaPlan?.casheaFinancedUSD ?? 0),
          ),
        );
        const creditLimitUSD = Number(clientRow.creditLimitUSD ?? 0);
        if (owedByClient > 0.01 && creditLimitUSD > 0) {
          const existingSales = await tx.sale.findMany({
            where: {
              organizationId: scope.organizationId,
              clientId: clientRow.id,
              deletedAt: null,
              status: SaleStatus.COMPLETED,
            },
            select: {
              clientId: true,
              totalUSD: true,
              waivedUSD: true,
              casheaFinancedUSD: true,
              payments: {
                where: { paymentMethod: { not: CASHEA_PAYMENT_METHOD } },
                select: { amountUSD: true },
              },
              returns: {
                where: { deletedAt: null },
                select: { totalUSD: true },
              },
            },
          });
          const currentOutstandingUSD =
            summarizeClientBalances(existingSales).get(clientRow.id)
              ?.outstandingUSD ?? 0;
          const nextOutstandingUSD = round2(
            currentOutstandingUSD + owedByClient,
          );
          if (nextOutstandingUSD > creditLimitUSD + 0.01) {
            const availableUSD = Math.max(
              0,
              round2(creditLimitUSD - currentOutstandingUSD),
            );
            throw new BadRequestException(
              `La venta a crédito supera el límite del cliente: límite $${creditLimitUSD.toFixed(2)}, saldo actual $${currentOutstandingUSD.toFixed(2)}, disponible $${availableUSD.toFixed(2)}, esta venta deja $${owedByClient.toFixed(2)} pendientes.`,
            );
          }
        }
      }

      const providedSaleNumber = data.saleNumber?.trim();      const saleNumber =
        providedSaleNumber && providedSaleNumber.length > 0
          ? providedSaleNumber
          : await this.sequenceService.nextFormatted(
              "SALE",
              scope.organizationId,
              "VTA",
              5,
              tx as SequenceDb,
            );

      const sale = await tx.sale.create({
        data: {
          saleNumber,
          organizationId: scope.organizationId,
          clientId: data.clientId ?? null,
          orderId: data.orderId ?? null,
          issueDate,
          dueDate,
          creditTerms,
          ...(casheaPlan ?? {}),
          rateBcv: rates.rateBcv,
          rateUsdt: rates.rateUsdt,
          subtotalUSD: totals.subtotalUSD,
          discountUSD: totals.discountUSD,
          taxUSD: totals.taxUSD,
          totalUSD: totals.totalUSD,
          totalVES: totals.totalVES,
          totalUSDT: totals.totalUSDT,
          paymentStatus: PaymentStatus.UNPAID,
          status: SaleStatus.COMPLETED,
          notes: data.notes?.trim() || null,
          createdById: scope.createdById ?? null,
          publicId: this.generatePublicId(),
        },
      });

      await this.persistItems(tx, sale.id, items);
      if (!skipStock) {
        await this.applyStock(scope, tx, items, sale.saleNumber);
      }

      const payments = await this.persistPayments(
        tx,
        scope,
        sale.id,
        data.cashShiftId ?? null,
        rates,
        data.payments ?? [],
      );

      const paidUSD = round2(
        payments.reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );
      // Only what the client paid counts against the client's own debt.
      const clientPaidUSD = round2(
        payments
          .filter(
            (payment) => payment.paymentMethod !== CASHEA_PAYMENT_METHOD,
          )
          .reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );
      const paymentStatus = derivePaymentStatus(totals.totalUSD, paidUSD);

      await tx.sale.update({
        where: { id: sale.id },
        data: { paymentStatus },
      });

      if (data.orderId) {
        await tx.order.updateMany({
          where: { id: data.orderId, saleId: null },
          data: { saleId: sale.id, status: "CONFIRMED" },
        });
      }

      if (data.clientId) {
        // Only what the client personally owes becomes client debt: on a Cashea
        // sale that is the part of the initial the counter did not collect.
        const owedByClient = Math.max(
          0,
          remainingBalance(totals.totalUSD, clientPaidUSD) -
            (casheaPlan?.casheaFinancedUSD ?? 0),
        );
        await this.addToClientBalance(tx, data.clientId, round2(owedByClient));
      }

      const created = await tx.sale.findUnique({
        where: { id: sale.id },
        include: { items: true, payments: true, client: true },
      });

      this.emitBusinessEvent(
        "erp.sale.created",
        scope.createdById,
        scope.organizationId,
        {
          saleId: sale.id,
          saleNumber: sale.saleNumber,
          totalUSD: totals.totalUSD,
          clientId: data.clientId ?? null,
          count: items.length,
        },
      );

      return created;
    });
  }

  // ------------------------------------------------------------------
  // Payments (accrual vs collection)
  // ------------------------------------------------------------------

  async addPayment(scope: SaleScope, saleId: string, data: AddSalePaymentDto) {
    await this.assertPaymentMethod(scope.organizationId, data.paymentMethod);
    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
      });
      if (!sale) throw new NotFoundException("Venta no encontrada.");
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException(
          "Solo se pueden cobrar ventas activas.",
        );
      }

      // A collection is valued with the rate of the day it actually happened
      // (the latest snapshot on or before `paidAt`), not the sale's rate.
      const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
      const rates: RateSnapshot = await this.exchangeService.resolveRatesAt(
        scope.organizationId ?? null,
        paidAt,
      );

      // An abono can never collect more than the document still owes: the
      // historical overpayments (client "credit") are not a supported flow.
      const existing = await tx.salePayment.findMany({
        where: { saleId: sale.id },
        select: { amountUSD: true, paymentMethod: true },
      });
      const paidBefore = round2(
        existing.reduce((sum, row) => sum + Number(row.amountUSD), 0),
      );
      const returnedAgg = await tx.saleReturn.aggregate({
        _sum: { totalUSD: true },
        where: { saleId: sale.id, deletedAt: null },
      });
      const returnedBefore = round2(
        Number(returnedAgg._sum.totalUSD ?? 0),
      );
      const remaining = Math.max(
        0,
        round2(
          remainingBalance(
            Number(sale.totalUSD),
            paidBefore,
            Number(sale.waivedUSD ?? 0),
          ) - returnedBefore,
        ),
      );
      const incoming = buildPaymentAmounts(
        Number(data.amountOriginal),
        data.currency,
        rates,
      );
      if (incoming.amountUSD > remaining + 0.01) {
        throw new BadRequestException(
          `El abono ($${incoming.amountUSD.toFixed(2)}) supera lo que resta de la venta ($${remaining.toFixed(2)}).`,
        );
      }

      const [payment] = await this.persistPayments(
        tx,
        scope,
        sale.id,
        null,
        rates,
        [data],
      );

      const payments = await tx.salePayment.findMany({
        where: { saleId: sale.id },
        select: { amountUSD: true },
      });
      const paidUSD = round2(
        payments.reduce((sum, row) => sum + Number(row.amountUSD), 0),
      );
      const netTotalUSD = round2(
        Math.max(0, Number(sale.totalUSD) - returnedBefore),
      );
      const paymentStatus = derivePaymentStatus(
        netTotalUSD,
        paidUSD,
        Number(sale.waivedUSD ?? 0),
      );

      await tx.sale.update({
        where: { id: sale.id },
        data: { paymentStatus },
      });

      if (sale.clientId) {
        // The outstanding balance shrinks by what this payment collected — but
        // on a Cashea sale only the client's share counts (see the helper).
        await this.addToClientBalance(
          tx,
          sale.clientId,
          this.clientDeltaForCollection(sale, existing, payment),
        );
      }

      this.emitBusinessEvent(
        "erp.sale.payment_received",
        scope.createdById,
        scope.organizationId,
        {
          saleId: sale.id,
          saleNumber: sale.saleNumber,
          amount: Number(payment.amountUSD),
          currency: payment.currency,
          paymentMethod: payment.paymentMethod,
        },
      );

      return { payment, paymentStatus, paidUSD };
    });
  }

  /**
   * Applies ONE client deposit FIFO across every open sale of the client,
   * atomically inside a single transaction. If any step fails, nothing is
   * persisted: no half-applied deposit between invoices.
   */
  async applyClientPayment(
    scope: SaleScope,
    clientId: string,
    data: ApplyClientPaymentDto,
  ) {
    if (data.paymentMethod === CASHEA_PAYMENT_METHOD) {
      throw new BadRequestException(
        "Cashea no es un cobro al cliente: usa el método con que el cliente pagó su inicial.",
      );
    }
    await this.assertPaymentMethod(scope.organizationId, data.paymentMethod);
    await this.assertCashShiftAllowed(scope, data.cashShiftId);

    const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
    const rates = await this.exchangeService.resolveRatesAt(
      scope.organizationId ?? null,
      paidAt,
    );
    const currency =
      currencyForPaymentMethod(data.paymentMethod) ?? data.currency;
    const deposit = buildPaymentAmounts(
      Number(data.amountOriginal),
      currency,
      rates,
    );

    return this.prisma.$transaction(async (tx) => {
      const client = await tx.client.findFirst({
        where: {
          id: clientId,
          organizationId: scope.organizationId,
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (!client) throw new NotFoundException("Cliente no encontrado.");

      const openSales = await tx.sale.findMany({
        where: {
          organizationId: scope.organizationId,
          clientId,
          deletedAt: null,
          status: SaleStatus.COMPLETED,
          paymentStatus: {
            in: [PaymentStatus.UNPAID, PaymentStatus.PARTIAL],
          },
        },
        select: {
          id: true,
          saleNumber: true,
          totalUSD: true,
          waivedUSD: true,
          casheaFinancedUSD: true,
          issueDate: true,
          payments: {
            where: { paymentMethod: { not: CASHEA_PAYMENT_METHOD } },
            select: { amountUSD: true, paymentMethod: true },
          },
          returns: {
            where: { deletedAt: null },
            select: { totalUSD: true },
          },
        },
        orderBy: { issueDate: "asc" },
      });

      const openBalances = openSales
        .map((sale) => ({
          sale,
          balance: computeSaleBalance(sale),
        }))
        .filter((row) => row.balance.outstandingUSD > 0.005);

      const totalOpenUSD = round2(
        openBalances.reduce((sum, row) => sum + row.balance.outstandingUSD, 0),
      );
      if (openBalances.length === 0) {
        throw new ConflictException("El cliente no tiene ventas abiertas.");
      }
      if (deposit.amountUSD > totalOpenUSD + 0.01) {
        throw new BadRequestException(
          `El abono ($${deposit.amountUSD.toFixed(2)}) supera el saldo total del cliente ($${totalOpenUSD.toFixed(2)}).`,
        );
      }

      let leftUSD = round2(deposit.amountUSD);
      let appliedUSD = 0;
      const payments: Array<{
        id: string;
        saleId: string;
        saleNumber: string;
        amountUSD: number;
        paymentStatus: PaymentStatus;
      }> = [];

      for (const { sale, balance } of openBalances) {
        if (leftUSD <= 0.005) break;
        const allocationUSD = round2(
          Math.min(balance.outstandingUSD, leftUSD),
        );
        if (allocationUSD <= 0.005) continue;

        const amountVES = round2(allocationUSD * rates.rateBcv);
        const amountOriginal =
          currency === "USD"
            ? allocationUSD
            : currency === "VES"
              ? amountVES
              : round2(amountVES / rates.rateUsdt);

        const payment = await tx.salePayment.create({
          data: {
            saleId: sale.id,
            cashShiftId: data.cashShiftId ?? null,
            amountUSD: allocationUSD,
            amountVES,
            amountOriginal,
            currency,
            paymentMethod: data.paymentMethod,
            rateBcv: rates.rateBcv,
            rateUsdt: rates.rateUsdt,
            reference: data.reference?.trim() || null,
            paidAt,
            notes: data.notes?.trim() || null,
            createdById: scope.createdById ?? null,
          },
        });

        const paidAfterUSD = round2(balance.paidUSD + allocationUSD);
        const paymentStatus = derivePaymentStatus(
          balance.netTotalUSD,
          paidAfterUSD,
          balance.waivedUSD,
        ) as PaymentStatus;
        await tx.sale.update({
          where: { id: sale.id },
          data: { paymentStatus },
        });

        leftUSD = round2(leftUSD - allocationUSD);
        appliedUSD = round2(appliedUSD + allocationUSD);
        payments.push({
          id: payment.id,
          saleId: sale.id,
          saleNumber: sale.saleNumber,
          amountUSD: allocationUSD,
          paymentStatus,
        });

        this.emitBusinessEvent(
          "erp.sale.payment_received",
          scope.createdById,
          scope.organizationId,
          {
            saleId: sale.id,
            saleNumber: sale.saleNumber,
            amount: allocationUSD,
            currency,
            paymentMethod: data.paymentMethod,
          },
        );
      }

      await this.addToClientBalance(tx, clientId, -appliedUSD);

      return {
        clientId,
        appliedUSD,
        totalOpenUSD,
        remainingOpenUSD: round2(Math.max(0, totalOpenUSD - appliedUSD)),
        payments,
      };
    });
  }

  /**
   * Waives (forgives) the remaining balance of an active sale.
   *
   * This is NOT a collection: the amount is stored on `waivedUSD` (with an
   * optional reason), the sale becomes PAID, and the client's balance shrinks.
   * Payment reports keep counting only real payments, so "cobrado" stays honest.
   */
  async waive(
    scope: SaleScope,
    saleId: string,
    data: WaiveSaleDto,
    actorId?: string | null,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
      });
      if (!sale) throw new NotFoundException("Venta no encontrada.");
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException(
          "Solo se pueden exonerar ventas activas (no anuladas).",
        );
      }

      const payments = await tx.salePayment.findMany({
        where: { saleId: sale.id },
        select: { amountUSD: true },
      });
      const paidUSD = round2(
        payments.reduce((sum, row) => sum + Number(row.amountUSD), 0),
      );
      const waivedBefore = round2(Number(sale.waivedUSD ?? 0));
      const returnedAgg = await tx.saleReturn.aggregate({
        _sum: { totalUSD: true },
        where: { saleId: sale.id, deletedAt: null },
      });
      const returnedUSD = round2(Number(returnedAgg._sum.totalUSD ?? 0));
      const remaining = Math.max(
        0,
        round2(
          remainingBalance(Number(sale.totalUSD), paidUSD, waivedBefore) -
            returnedUSD,
        ),
      );
      if (remaining <= 0) {
        throw new ConflictException(
          "La venta no tiene saldo pendiente para exonerar.",
        );
      }

      const waivedUSD = round2(waivedBefore + remaining);
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          waivedUSD,
          waiveReason: data.concept?.trim() ? data.concept.trim() : null,
          waivedAt: new Date(),
          waivedById: actorId ?? null,
          paymentStatus: PaymentStatus.PAID,
        },
      });

      if (sale.clientId) {
        await this.addToClientBalance(tx, sale.clientId, -remaining);
      }

      return tx.sale.findUnique({
        where: { id: sale.id },
        include: { items: true, payments: true, client: true },
      });
    });
  }

  // ------------------------------------------------------------------
  // Reassign the client of an existing sale
  // ------------------------------------------------------------------

  /**
   * Moves a sale to another client. Only the outstanding balance is moved
   * between the two client ledgers (never the full sale total), so fully
   * paid/waived/returned sales do not create fake debt for the new client.
   */
  async updateClient(scope: SaleScope, saleId: string, clientId: string) {
    const nextClientId = clientId.trim();

    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
        include: {
          payments: true,
          returns: { select: { totalUSD: true } },
        },
      });

      if (!sale) throw new NotFoundException("Venta no encontrada.");
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException(
          "No se puede cambiar el cliente de una venta anulada.",
        );
      }

      const nextClient = await tx.client.findFirst({
        where: {
          id: nextClientId,
          organizationId: scope.organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!nextClient) throw new NotFoundException("Cliente no encontrado.");

      if (sale.clientId === nextClientId) {
        return tx.sale.findUnique({
          where: { id: sale.id },
          include: { client: true },
        });
      }

      const clientPaidUSD = round2(
        (sale.payments ?? [])
          .filter((payment) => payment.paymentMethod !== CASHEA_PAYMENT_METHOD)
          .reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );
      const returnedUSD = round2(
        (sale.returns ?? []).reduce(
          (sum, saleReturn) => sum + Number(saleReturn.totalUSD ?? 0),
          0,
        ),
      );
      const outstandingUSD = Math.max(
        0,
        round2(
          remainingBalance(
            Number(sale.totalUSD),
            clientPaidUSD,
            Number(sale.waivedUSD ?? 0),
          ) -
            returnedUSD -
            Number(sale.casheaFinancedUSD ?? 0),
        ),
      );

      if (sale.clientId) {
        await this.addToClientBalance(tx, sale.clientId, -outstandingUSD);
      }
      await this.addToClientBalance(tx, nextClientId, outstandingUSD);

      await tx.saleReturn.updateMany({
        where: { saleId: sale.id },
        data: { clientId: nextClientId },
      });

      return tx.sale.update({
        where: { id: sale.id },
        data: { clientId: nextClientId },
        include: { client: true },
      });
    });
  }

  // ------------------------------------------------------------------
  // Append items to an existing sale
  // ------------------------------------------------------------------

  /**
   * Appends products to an existing sale. The document identity (`saleNumber`,
   * `issueDate`) is frozen; only the lines, stock, totals and payment status
   * move. New lines reuse the same resolver and stock booking as `create`, so
   * the pre-check, made-to-order, lots and wholesale rules stay identical.
   */
  async addItems(scope: SaleScope, saleId: string, data: AddSaleItemsDto) {
    if (!data.items?.length) {
      throw new BadRequestException("La venta necesita al menos un artículo.");
    }

    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
        include: { items: true },
      });
      if (!sale) throw new NotFoundException("Venta no encontrada.");
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException(
          "Solo se pueden agregar productos a ventas activas.",
        );
      }

      const items = await this.resolveItems(scope, data.items, tx);
      await this.applyStock(scope, tx, items, sale.saleNumber);
      await this.persistItems(tx, sale.id, items);

      // Recompute from ALL lines (existing + appended) with the sale's own
      // frozen rate snapshot, never today's rates.
      const rates: RateSnapshot = {
        rateBcv: Number(sale.rateBcv),
        rateUsdt: Number(sale.rateUsdt),
      };
      const lines = [...sale.items, ...items];
      const subtotalUSD = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.quantity) * Number(line.unitPriceUSD),
          0,
        ),
      );
      const taxUSD = round2(
        lines.reduce((sum, line) => {
          const gross = round2(
            Number(line.quantity) * Number(line.unitPriceUSD) -
              Number(line.discountUSD ?? 0),
          );
          return sum + round2((gross * Number(line.taxRate ?? 0)) / 100);
        }, 0),
      );
      const totals = buildDocumentTotals(
        {
          subtotalUSD,
          discountUSD: Number(sale.discountUSD ?? 0),
          taxUSD,
        },
        rates,
      );

      // Mirror `create`: every payment counts against the total, but only the
      // client's own money (not a Cashea settlement) counts against the debt.
      const payments = await tx.salePayment.findMany({
        where: { saleId: sale.id },
        select: { amountUSD: true, paymentMethod: true },
      });
      const paidUSD = round2(
        payments.reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );
      const clientPaidUSD = round2(
        payments
          .filter(
            (payment) => payment.paymentMethod !== CASHEA_PAYMENT_METHOD,
          )
          .reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );
      const returnedAgg = await tx.saleReturn.aggregate({
        _sum: { totalUSD: true },
        where: { saleId: sale.id, deletedAt: null },
      });
      const returnedUSD = round2(Number(returnedAgg._sum.totalUSD ?? 0));
      const waivedUSD = Number(sale.waivedUSD ?? 0);
      const paymentStatus = derivePaymentStatus(
        round2(Math.max(0, totals.totalUSD - returnedUSD)),
        paidUSD,
        waivedUSD,
      );

      if (sale.clientId) {
        // `create` charges the client `remainingBalance(total, clientPaid)`
        // minus the financed Cashea part. Appending lines only raises the
        // outstanding amount, so apply that delta instead of the whole balance.
        const financed = Number(sale.casheaFinancedUSD ?? 0);
        const owedBefore = Math.max(
          0,
          remainingBalance(
            Number(sale.totalUSD),
            clientPaidUSD,
            waivedUSD,
          ) -
            financed -
            returnedUSD,
        );
        const owedAfter = Math.max(
          0,
          remainingBalance(totals.totalUSD, clientPaidUSD, waivedUSD) -
            financed -
            returnedUSD,
        );
        await this.addToClientBalance(
          tx,
          sale.clientId,
          round2(owedAfter - owedBefore),
        );
      }

      return tx.sale.update({
        where: { id: sale.id },
        data: {
          subtotalUSD: totals.subtotalUSD,
          discountUSD: totals.discountUSD,
          taxUSD: totals.taxUSD,
          totalUSD: totals.totalUSD,
          totalVES: totals.totalVES,
          totalUSDT: totals.totalUSDT,
          paymentStatus,
        },
        include: {
          items: {
            include: {
              product: { select: { unit: true } },
              lot: { select: { code: true } },
            },
          },
          payments: { orderBy: { paidAt: "desc" } },
          client: true,
          order: true,
          returns: {
            orderBy: { issueDate: "desc" },
            select: {
              id: true,
              returnNumber: true,
              totalUSD: true,
              issueDate: true,
              reason: true,
              items: { select: { saleItemId: true, quantity: true } },
            },
          },
        },
      });
    });
  }

  // ------------------------------------------------------------------
  // Read
  // ------------------------------------------------------------------

  async list(scope: SaleScope, query: ListSalesQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    const filters: Prisma.SaleWhereInput[] = [
      this.scopeWhere(scope.organizationId),
    ];

    if (query.clientId) filters.push({ clientId: query.clientId });
    if (query.productId) {
      filters.push({ items: { some: { productId: query.productId } } });
    }
    if (query.paymentStatus) filters.push({ paymentStatus: query.paymentStatus });
    if (query.status) filters.push({ status: query.status });

    if (query.from || query.to) {
      filters.push({
        issueDate: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }

    if (query.q?.trim()) {
      const q = query.q.trim();
      filters.push({
        OR: [
          { saleNumber: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
          { client: { name: { contains: q, mode: "insensitive" } } },
          {
            items: {
              some: { productName: { contains: q, mode: "insensitive" } },
            },
          },
        ],
      });
    }

    const where: Prisma.SaleWhereInput = { AND: filters };
    const [list, total] = await Promise.all([
      this.prisma.sale.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { issueDate: "desc" },
        include: {
          client: { select: { id: true, name: true } },
          payments: { orderBy: { paidAt: "desc" } },
          items: true,
          returns: { select: { totalUSD: true, returnNumber: true } },
        },
      }),
      this.prisma.sale.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      list: list.map((sale) => this.withSaleBalance(sale)),
      total,
      totalRecords: total,
      totalPages,
      currentPage: page,
      limit,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    };
  }

  async getOne(scope: SaleScope, id: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
      include: {
        items: {
          include: {
            product: { select: { unit: true } },
            lot: { select: { code: true } },
          },
        },
        payments: { orderBy: { paidAt: "desc" } },
        client: true,
        order: true,
        returns: {
          orderBy: { issueDate: "desc" },
          select: {
            id: true,
            returnNumber: true,
            totalUSD: true,
            issueDate: true,
            reason: true,
            items: { select: { saleItemId: true, quantity: true } },
          },
        },
      },
    });

    if (!sale) throw new NotFoundException("Venta no encontrada.");
    return this.withSaleBalance(sale);
  }

  /**
   * Ensures the sale has a public invoice id and returns the share payload.
   * Old sales created before public ids existed get one lazily here.
   */
  async ensurePublicShare(scope: SaleScope, saleId: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
      select: { id: true, saleNumber: true, publicId: true, excelKey: true },
    });
    if (!sale) throw new NotFoundException("Venta no encontrada.");

    if (sale.publicId) return sale;
    return this.prisma.sale.update({
      where: { id: sale.id },
      data: { publicId: this.generatePublicId() },
      select: { id: true, saleNumber: true, publicId: true, excelKey: true },
    });
  }

  /** Stores the MinIO key of the generated invoice Excel on the sale. */
  async setInvoiceExcel(scope: SaleScope, saleId: string, key: string) {
    const shared = await this.ensurePublicShare(scope, saleId);
    await this.prisma.sale.update({
      where: { id: shared.id },
      data: { excelKey: key },
    });
    return {
      saleId: shared.id,
      saleNumber: shared.saleNumber,
      publicId: shared.publicId,
      excelKey: key,
      excelUrl: `/api/public/invoices/${shared.publicId}/excel`,
    };
  }

  /**
   * Public, token-scoped invoice data for `/f/<publicId>` and the purchase
   * import. Only what an invoice needs is exposed — never internal ids,
   * payments, notes or the client's contact details.
   */
  async getPublicInvoice(publicId: string) {
    const token = publicId?.trim();
    if (!token) throw new NotFoundException("Factura no encontrada.");

    const sale = await this.prisma.sale.findFirst({
      where: { publicId: token, deletedAt: null },
      include: {
        organization: {
          select: {
            name: true,
            logoUrl: true,
            taxId: true,
            address: true,
            phone: true,
            email: true,
          },
        },
        client: { select: { name: true } },
        items: {
          include: {
            product: { select: { sku: true, barcode: true, unit: true } },
          },
        },
      },
    });
    if (!sale) throw new NotFoundException("Factura no encontrada.");

    return {
      publicId: sale.publicId,
      saleNumber: sale.saleNumber,
      issueDate: sale.issueDate,
      status: sale.status,
      issuer: sale.organization
        ? {
            name: sale.organization.name,
            logoUrl: sale.organization.logoUrl,
            taxId: sale.organization.taxId,
            address: sale.organization.address,
            phone: sale.organization.phone,
            email: sale.organization.email,
          }
        : null,
      customerName: sale.client?.name ?? null,
      items: sale.items.map((item) => ({
        productName: item.productName,
        sku: item.product?.sku ?? null,
        barcode: item.product?.barcode ?? null,
        unit: item.product?.unit ?? null,
        quantity: Number(item.quantity),
        unitPriceUSD: Number(item.unitPriceUSD),
        discountUSD: Number(item.discountUSD ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        totalUSD: Number(item.totalUSD),
      })),
      totals: {
        subtotalUSD: Number(sale.subtotalUSD),
        discountUSD: Number(sale.discountUSD ?? 0),
        taxUSD: Number(sale.taxUSD ?? 0),
        totalUSD: Number(sale.totalUSD),
        totalVES: Number(sale.totalVES),
        totalUSDT: Number(sale.totalUSDT),
        rateBcv: Number(sale.rateBcv),
        rateUsdt: Number(sale.rateUsdt),
      },
      hasExcel: Boolean(sale.excelKey),
    };
  }

  /** Public lookup of the stored Excel key for the share download route. */
  async getPublicInvoiceExcel(publicId: string) {
    const token = publicId?.trim();
    if (!token) throw new NotFoundException("Factura no encontrada.");

    const sale = await this.prisma.sale.findFirst({
      where: { publicId: token, deletedAt: null },
      select: { saleNumber: true, excelKey: true },
    });
    if (!sale) throw new NotFoundException("Factura no encontrada.");
    if (!sale.excelKey) {
      throw new NotFoundException("Esta factura no tiene Excel disponible.");
    }
    return { saleNumber: sale.saleNumber, excelKey: sale.excelKey };
  }

  /** Builds the invoice Excel on the server (mobile and fallback export). */
  async buildInvoiceExcel(scope: SaleScope, saleId: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
      include: {
        organization: { select: { name: true } },
        client: { select: { name: true } },
        items: {
          include: {
            product: { select: { sku: true, unit: true } },
          },
        },
      },
    });
    if (!sale) throw new NotFoundException("Venta no encontrada.");

    const buffer = buildSaleInvoiceWorkbookBuffer({
      issuerName: sale.organization?.name ?? null,
      saleNumber: sale.saleNumber,
      issueDate: sale.issueDate,
      customerName: sale.client?.name ?? null,
      items: sale.items.map((item) => ({
        sku: item.product?.sku ?? null,
        productName: item.productName,
        quantity: Number(item.quantity),
        unit: item.product?.unit ?? null,
        unitPriceUSD: Number(item.unitPriceUSD),
        discountUSD: Number(item.discountUSD ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        totalUSD: Number(item.totalUSD),
      })),
      subtotalUSD: Number(sale.subtotalUSD),
      discountUSD: Number(sale.discountUSD ?? 0),
      taxUSD: Number(sale.taxUSD ?? 0),
      totalUSD: Number(sale.totalUSD),
      totalVES: Number(sale.totalVES),
      totalUSDT: Number(sale.totalUSDT),
      rateBcv: Number(sale.rateBcv),
      rateUsdt: Number(sale.rateUsdt),
    });
    return { saleNumber: sale.saleNumber, buffer };
  }

  /**
   * Cashea calendar for one sale: the frozen plan, the derived 14-day schedule
   * and how much Cashea has already settled.
   */
  async getCasheaPlan(scope: SaleScope, saleId: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, ...this.scopeWhere(scope.organizationId) },
      select: {
        id: true,
        saleNumber: true,
        totalUSD: true,
        casheaInitialUSD: true,
        casheaFinancedUSD: true,
        casheaInstallmentCount: true,
        casheaInstallmentUSD: true,
        casheaFirstDueDate: true,
        payments: {
          where: { paymentMethod: CASHEA_PAYMENT_METHOD },
          select: { amountUSD: true, paidAt: true },
          orderBy: { paidAt: "asc" },
        },
      },
    });

    if (!sale) throw new NotFoundException("Venta no encontrada.");
    if (
      sale.casheaFinancedUSD == null ||
      sale.casheaFirstDueDate == null ||
      sale.casheaInstallmentCount == null ||
      sale.casheaInstallmentUSD == null
    ) {
      throw new NotFoundException("La venta no está registrada como Cashea.");
    }

    const financedUSD = Number(sale.casheaFinancedUSD);
    const receivedUSD = round2(
      sale.payments.reduce((sum, row) => sum + Number(row.amountUSD), 0),
    );

    return {
      isCashea: true,
      saleId: sale.id,
      saleNumber: sale.saleNumber,
      totalUSD: Number(sale.totalUSD),
      initialUSD: Number(sale.casheaInitialUSD ?? 0),
      financedUSD,
      installmentCount: sale.casheaInstallmentCount,
      installmentUSD: Number(sale.casheaInstallmentUSD),
      firstDueDate: sale.casheaFirstDueDate,
      cadenceDays: CASHEA_CADENCE_DAYS,
      receivedUSD,
      pendingUSD: round2(Math.max(0, financedUSD - receivedUSD)),
      schedule: buildCasheaSchedule(
        sale.casheaFirstDueDate,
        sale.casheaInstallmentCount,
        Number(sale.casheaInstallmentUSD),
      ),
    };
  }

  /**
   * Accrual report: what was invoiced per month vs what was collected per
   * month, plus the accounts-receivable aging. This is the "ventas de enero
   * cobradas en mayo" view.
   */
  async getReport(scope: SaleScope, query: SalesReportQueryDto) {
    const issueRange = resolveReportRange(query);

    const openItemsWhere: Prisma.SaleWhereInput = {
      ...this.scopeWhere(scope.organizationId),
      status: SaleStatus.COMPLETED,
      paymentStatus: { in: [PaymentStatus.UNPAID, PaymentStatus.PARTIAL] },
      // Cashea sales are NOT client receivables: the financed part is owed by
      // Cashea, so they never age as an overdue client account.
      casheaFinancedUSD: null,
    };

    const [accrued, collected, sales, unpaid, openItemsTotal] = await Promise.all([
      this.prisma.sale.findMany({
        where: {
          ...this.scopeWhere(scope.organizationId),
          issueDate: issueRange,
          status: SaleStatus.COMPLETED,
        },
        select: { issueDate: true, totalUSD: true, paymentStatus: true },
      }),
      this.prisma.salePayment.findMany({
        where: {
          sale: this.scopeWhere(scope.organizationId),
          paidAt: issueRange,
        },
        select: {
          id: true,
          paidAt: true,
          amountUSD: true,
          saleId: true,
          paymentMethod: true,
          sale: {
            select: {
              saleNumber: true,
              client: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.sale.aggregate({
        where: {
          ...this.scopeWhere(scope.organizationId),
          issueDate: issueRange,
          status: SaleStatus.COMPLETED,
        },
        _sum: { totalUSD: true, totalVES: true, totalUSDT: true },
        _count: { id: true },
      }),
      this.prisma.sale.findMany({
        where: openItemsWhere,
        select: {
          id: true,
          saleNumber: true,
          issueDate: true,
          dueDate: true,
          totalUSD: true,
          waivedUSD: true,
          casheaFinancedUSD: true,
          client: { select: { id: true, name: true } },
          returns: {
            where: { deletedAt: null },
            select: { totalUSD: true },
          },
        },
        orderBy: { issueDate: "asc" },
        take: OPEN_ITEMS_CAP,
      }),
      this.prisma.sale.count({ where: openItemsWhere }),
    ]);

    // The open item's amount is what is still owed, not what was invoiced: a
    // partially paid sale must only contribute its remaining balance.
    const openSaleIds = unpaid.map((sale) => sale.id);
    const paidBySale = new Map<string, number>();
    if (openSaleIds.length > 0) {
      const paymentTotals = await this.prisma.salePayment.groupBy({
        by: ["saleId"],
        where: {
          saleId: { in: openSaleIds },
          // Only what the client paid reduces a client's open balance.
          paymentMethod: { not: CASHEA_PAYMENT_METHOD },
        },
        _sum: { amountUSD: true },
      });
      for (const row of paymentTotals) {
        paidBySale.set(row.saleId, Number(row._sum.amountUSD ?? 0));
      }
    }

    const monthKey = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    const accrualByMonth = new Map<string, { totalUSD: number; count: number }>();
    for (const sale of accrued) {
      const key = monthKey(new Date(sale.issueDate));
      const bucket = accrualByMonth.get(key) ?? { totalUSD: 0, count: 0 };
      bucket.totalUSD = round2(bucket.totalUSD + Number(sale.totalUSD));
      bucket.count += 1;
      accrualByMonth.set(key, bucket);
    }

    const collectionsByMonth = new Map<string, { totalUSD: number; count: number }>();
    for (const payment of collected) {
      const key = monthKey(new Date(payment.paidAt));
      const bucket = collectionsByMonth.get(key) ?? { totalUSD: 0, count: 0 };
      bucket.totalUSD = round2(bucket.totalUSD + Number(payment.amountUSD));
      bucket.count += 1;
      collectionsByMonth.set(key, bucket);
    }

    const today = new Date();
    const aging = {
      current: 0,
      days1_30: 0,
      days31_60: 0,
      over60: 0,
      open: 0,
    };

    const openItems = unpaid
      .map((sale) => {
        const balance = computeSaleBalance({
          totalUSD: sale.totalUSD,
          waivedUSD: sale.waivedUSD,
          casheaFinancedUSD: sale.casheaFinancedUSD,
          payments: [
            {
              amountUSD: paidBySale.get(sale.id) ?? 0,
              paymentMethod: "CLIENT",
            },
          ],
          returns: sale.returns,
        });
        const balanceUSD = balance.outstandingUSD;
        if (balanceUSD <= 0.005) return null;

        // No due date is an OPEN ACCOUNT: it is not overdue, it simply has no
        // agreed term yet, so it gets its own bucket and reports 0 days overdue.
        const isOpen = sale.dueDate == null;
        let daysOverdue = 0;

        if (isOpen) {
          aging.open = round2(aging.open + balanceUSD);
        } else {
          const due = new Date(sale.dueDate as Date);
          const days = Math.floor((today.getTime() - due.getTime()) / 86_400_000);
          daysOverdue = Math.max(0, days);

          if (days <= 0) aging.current = round2(aging.current + balanceUSD);
          else if (days <= 30) aging.days1_30 = round2(aging.days1_30 + balanceUSD);
          else if (days <= 60) aging.days31_60 = round2(aging.days31_60 + balanceUSD);
          else aging.over60 = round2(aging.over60 + balanceUSD);
        }

        return {
          id: sale.id,
          saleNumber: sale.saleNumber,
          issueDate: sale.issueDate,
          dueDate: sale.dueDate,
          totalUSD: balance.totalOriginalUSD,
          totalOriginalUSD: balance.totalOriginalUSD,
          returnedUSD: balance.returnedUSD,
          netTotalUSD: balance.netTotalUSD,
          paidUSD: balance.paidUSD,
          waivedUSD: balance.waivedUSD,
          casheaFinancedUSD: balance.casheaFinancedUSD,
          outstandingUSD: balance.outstandingUSD,
          balanceUSD,
          daysOverdue,
          isOpen,
          client: sale.client,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const adjustedOpenItemsTotal =
      openItemsTotal > unpaid.length
        ? openItemsTotal - (unpaid.length - openItems.length)
        : openItems.length;

    const recentCollections = [...collected]
      .sort(
        (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime(),
      )
      .slice(0, 5)
      .map((payment) => ({
        id: payment.id ?? `${payment.saleId}-${new Date(payment.paidAt).getTime()}`,
        saleId: payment.saleId,
        saleNumber: payment.sale?.saleNumber ?? "—",
        clientName: payment.sale?.client?.name ?? null,
        amountUSD: Number(payment.amountUSD ?? 0),
        paymentMethod: payment.paymentMethod ?? null,
        paidAt: payment.paidAt,
      }));

    return {
      issued: {
        count: sales._count.id,
        totalUSD: Number(sales._sum.totalUSD ?? 0),
        totalVES: Number(sales._sum.totalVES ?? 0),
        totalUSDT: Number(sales._sum.totalUSDT ?? 0),
      },
      accrualByMonth: [...accrualByMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({ month, ...value })),
      collectionsByMonth: [...collectionsByMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({ month, ...value })),
      recentCollections,
      aging,
      openItems,
      openItemsTotal: adjustedOpenItemsTotal,
      truncated: adjustedOpenItemsTotal > openItems.length,
    };
  }

  // ------------------------------------------------------------------
  // Cancel
  // ------------------------------------------------------------------

  /**
   * Cancels a sale and returns its stock. Collections already made stay as
   * they are: the money moved, so the report must keep showing it.
   *
   * The reason is mandatory (defense in depth on top of the DTO validation):
   * a void without a motive is not auditable, so the trimmed text is persisted
   * on the document.
   */
  async cancel(scope: SaleScope, id: string, reason: string) {
    const cancelReason = typeof reason === "string" ? reason.trim() : "";
    if (!cancelReason) {
      throw new BadRequestException("El motivo de anulación es obligatorio.");
    }

    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: { id, ...this.scopeWhere(scope.organizationId) },
        include: { items: true },
      });
      if (!sale) throw new NotFoundException("Venta no encontrada.");
      if (sale.status === SaleStatus.CANCELLED) {
        throw new ConflictException("La venta ya está anulada.");
      }

      const paidAgg = await tx.salePayment.aggregate({
        _sum: { amountUSD: true },
        where: {
          saleId: sale.id,
          paymentMethod: { not: CASHEA_PAYMENT_METHOD },
        },
      });
      const clientPaidUSD = Number(paidAgg._sum.amountUSD ?? 0);

      const cancelledReturnAgg = await tx.saleReturn.aggregate({
        _sum: { totalUSD: true },
        where: { saleId: sale.id, deletedAt: null },
      });
      const cancelledReturnedUSD = round2(
        Number(cancelledReturnAgg._sum.totalUSD ?? 0),
      );

      for (const item of sale.items) {
        if (!item.productId) continue;

        // BOM (S3): components come back with the cancellation.
        await applyBomStock(
          tx,
          scope,
          item.productId,
          Number(item.quantity),
          sale.saleNumber,
          "RETURN",
          `anulación ${sale.saleNumber}`,
        );

        // Rollos (S4): la anulación devuelve los metros al rollo de la línea.
        const saleProduct = await tx.product.findFirst({
          where: { id: item.productId },
          select: { id: true, tracksLots: true },
        });
        if (saleProduct?.tracksLots) {
          await restoreLotQuantity(tx, {
            organizationId: scope.organizationId,
            createdById: scope.createdById ?? null,
            productId: item.productId,
            presentationId: item.presentationId ?? null,
            lotId: item.lotId ?? null,
            quantity: Number(item.quantity),
            reference: sale.saleNumber,
            notes: "Anulación de venta",
          });
          continue;
        }

        if (item.presentationId) {
          const presentation = await tx.productPresentation.findFirst({
            where: { id: item.presentationId },
            select: { id: true, name: true, stock: true },
          });
          if (presentation) {
            const previousStock = Number(presentation.stock ?? 0);
            const nextStock = round2(
              previousStock + Number(item.quantity),
            );

            await tx.stockMovement.create({
              data: {
                productId: item.productId,
                presentationId: item.presentationId,
                organizationId: scope.organizationId,
                createdById: scope.createdById ?? null,
                type: "RETURN",
                quantity: Number(item.quantity),
                previousStock,
                newStock: nextStock,
                reference: sale.saleNumber,
                notes: `Anulación de venta (presentación ${presentation.name})`,
              },
            });

            await tx.productPresentation.update({
              where: { id: item.presentationId },
              data: { stock: nextStock },
            });
          }
          continue;
        }
        const product = await tx.product.findFirst({
          where: { id: item.productId },
        });
        if (!product || product.isService) continue;

        const previousStock = Number(product.stock ?? 0);
        const nextStock = round2(previousStock + Number(item.quantity));

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            organizationId: scope.organizationId,
            createdById: scope.createdById ?? null,
            type: "RETURN",
            quantity: Number(item.quantity),
            previousStock,
            newStock: nextStock,
            reference: sale.saleNumber,
            notes: "Anulación de venta",
          },
        });

        await tx.product.update({
          where: { id: item.productId },
          data: { stock: nextStock },
        });
      }

      if (sale.clientId) {
        // Cancelling removes what the CLIENT still owed on this sale: on a
        // Cashea sale the financed part was never the client's debt, and
        // returns/waivers were already reversed from the ledger.
        const stillOwed = round2(
          Math.max(
            0,
            remainingBalance(
              Number(sale.totalUSD),
              clientPaidUSD,
              Number(sale.waivedUSD ?? 0),
            ) -
              cancelledReturnedUSD -
              Number(sale.casheaFinancedUSD ?? 0),
          ),
        );
        if (stillOwed > 0) {
          await this.addToClientBalance(tx, sale.clientId, -stillOwed);
        }
      }

      const cancelled = await tx.sale.update({
        where: { id: sale.id },
        data: { status: SaleStatus.CANCELLED, cancelReason },
        include: { items: true, payments: true },
      });

      this.emitBusinessEvent(
        "erp.sale.cancelled",
        scope.createdById,
        scope.organizationId,
        { saleId: sale.id, saleNumber: sale.saleNumber, reason: cancelReason },
      );

      return cancelled;
    });
  }

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private async resolveItems(
    scope: SaleScope,
    inputs: SaleItemInputDto[],
    tx: Prisma.TransactionClient,
    skipStock = false,
    skipWholesale = false,
  ): Promise<ResolvedItem[]> {
    const resolved: ResolvedItem[] = [];

    // Mayorista (S3): el flag del cliente se lee una vez por venta. Con el
    // flag apagado, los datos de mayoreo del producto se ignoran.
    const organization = scope.organizationId
      ? await tx.organization.findFirst({
          where: { id: scope.organizationId },
          select: { isWholesaler: true },
        })
      : null;
    const wholesaler = organization?.isWholesaler === true && !skipWholesale;

    for (const input of inputs) {
      const quantity = Number(input.quantity);
      let unitPriceUSD = Number(input.unitPriceUSD);
      const discountUSD = Number(input.discountUSD ?? 0);
      const taxRate = Number(input.taxRate ?? 0);

      let productName = input.productName?.trim();
      let isService = false;
      let tracksLots = false;
      let unitCostUSD = 0;
      let productId: string | null = input.productId ?? null;
      let presentationId: string | null = input.presentationId ?? null;

      if (presentationId) {
        const presentation = await tx.productPresentation.findFirst({
          where: { id: presentationId },
          select: {
            id: true,
            productId: true,
            name: true,
            stock: true,
            salePriceUSD: true,
            costPriceUSD: true,
            product: {
              select: {
                tracksLots: true,
                madeToOrder: true,
                costPriceUSD: true,
              },
            },
          },
        });
        if (!presentation) {
          throw new NotFoundException("La presentación no existe.");
        }
        if (productId && presentation.productId !== productId) {
          throw new BadRequestException(
            "La presentación no pertenece a ese producto.",
          );
        }
        // Hecho a pedido: sin stock disponible se vende igual (el stock puede
        // quedar negativo y se contabiliza en el kardex, solo se salta el
        // bloqueo por insuficiencia).
        if (
          !skipStock &&
          !presentation.product?.madeToOrder &&
          Number(presentation.stock ?? 0) < quantity
        ) {
          throw new BadRequestException(
            `Stock insuficiente para "${presentation.name}": hay ${Number(presentation.stock ?? 0)} y se piden ${quantity}.`,
          );
        }
        productId = presentation.productId;
        productName = presentation.name;
        tracksLots = presentation.product?.tracksLots ?? false;
        unitCostUSD =
          presentation.costPriceUSD != null
            ? Number(presentation.costPriceUSD)
            : Number(presentation.product?.costPriceUSD ?? 0);
        // Backend authority: a presentation with its own price dictates it;
        // an inheriting one (null) trusts the client figure as before.
        if (presentation.salePriceUSD != null) {
          unitPriceUSD = Number(presentation.salePriceUSD);
        }
      }

      if (productId && !presentationId) {
        const product = await tx.product.findFirst({
          where: {
            id: productId,
            organizationId: scope.organizationId,
            deletedAt: null,
          },
          select: {
            id: true,
            name: true,
            isService: true,
            costPriceUSD: true,
            salePriceUSD: true,
            tracksLots: true,
            madeToOrder: true,
            wholesalePriceUSD: true,
            wholesaleMinQuantity: true,
          },
        });

        if (!product) {
          throw new NotFoundException(
            `El producto "${productName ?? productId}" no existe en tu catálogo.`,
          );
        }

        isService = product.isService;
        tracksLots = product.tracksLots;
        productName = product.name;
        productId = product.id;
        unitCostUSD = Number(product.costPriceUSD ?? 0);

        // Precio de mayoreo resuelto por el servidor (S3): el cliente no lo
        // manda, se deduce de la cantidad. Debajo del mínimo no cambia nada.
        const wholesaleMin = Number(product.wholesaleMinQuantity ?? 0);
        const wholesalePrice = Number(product.wholesalePriceUSD ?? 0);
        if (
          !isService &&
          wholesaler &&
          // Un precio en cero no es una oferta: se ignora (S3).
          wholesalePrice > 0 &&
          wholesaleMin > 0 &&
          quantity >= wholesaleMin
        ) {
          unitPriceUSD = wholesalePrice;
        }

        if (!isService && !skipStock && !product.madeToOrder) {
          const stock = await tx.product.findFirst({
            where: { id: product.id },
            select: { stock: true },
          });
          if (Number(stock?.stock ?? 0) < quantity) {
            throw new BadRequestException(
              `Stock insuficiente para "${product.name}": hay ${Number(stock?.stock ?? 0)} y se piden ${quantity}.`,
            );
          }
        }
      } else if (!productName) {
        throw new BadRequestException("Cada artículo necesita un nombre.");
      }

      // Rollos (S4): se planifica antes de escribir nada. El lote explícito
      // manda; sin él, se consume por FIFO. Un producto sin lotes sigue igual.
      let lotId: string | null = input.lotId ?? null;
      let lotPlan: LotAllocation[] = [];
      if (lotId && !tracksLots) {
        throw new BadRequestException(
          `"${productName}" no controla rollos: no se puede elegir un lote.`,
        );
      }
      if (productId && tracksLots && !isService && !skipStock) {
        await ensureOpeningLot(tx, {
          organizationId: scope.organizationId,
          productId,
          presentationId,
        });
        lotPlan = await planLotAllocation(tx, {
          productId,
          presentationId,
          quantity,
          lotId,
          productName: productName as string,
        });
        lotId = lotPlan.length === 1 ? lotPlan[0].lotId : null;
      } else {
        lotId = null;
      }

      const gross = round2(quantity * unitPriceUSD - discountUSD);
      const taxUSD = round2((gross * taxRate) / 100);
      const totalUSD = round2(Math.max(0, gross + taxUSD));

      resolved.push({
        productId,
        presentationId,
        productName: productName as string,
        quantity,
        unitPriceUSD,
        unitCostUSD,
        discountUSD,
        taxRate,
        taxUSD,
        totalUSD,
        isService,
        lotId,
        lotPlan,
      });
    }

    return resolved;
  }

  private async persistItems(
    tx: Prisma.TransactionClient,
    saleId: string,
    items: ResolvedItem[],
  ): Promise<void> {
    for (const item of items) {
      await tx.saleItem.create({
        data: {
          saleId,
          productId: item.productId,
          presentationId: item.presentationId,
          lotId: item.lotId,
          productName: item.productName,
          quantity: item.quantity,
          unitPriceUSD: item.unitPriceUSD,
          unitCostUSD: item.unitCostUSD,
          discountUSD: item.discountUSD,
          taxRate: item.taxRate,
          totalUSD: item.totalUSD,
        },
      });
    }
  }

  /** Kardex: every sold unit leaves the stock with the sale number attached. */
  private async applyStock(
    scope: SaleScope,
    tx: Prisma.TransactionClient,
    items: ResolvedItem[],
    reference: string,
  ): Promise<void> {
    for (const item of items) {
      if (!item.productId) continue;

      // BOM (S3): components move regardless of the parent's own stock rules
      // — a service-like composite (Impresión) still consumes its insumos.
      await applyBomStock(
        tx,
        scope,
        item.productId,
        item.quantity,
        reference,
        "SALE",
        item.productName,
      );

      if (item.isService) continue;

      // Rollos (S4): el plan ya trae los lotes que sirven la línea. Se descuenta
      // cada rollo y el agregado se resincroniza desde la suma, así catálogo y
      // kardex no se separan nunca.
      if (item.lotPlan.length > 0) {
        await applyLotOutflow(tx, {
          organizationId: scope.organizationId,
          createdById: scope.createdById ?? null,
          productId: item.productId,
          presentationId: item.presentationId,
          plan: item.lotPlan,
          reference,
        });
        continue;
      }

      // Presentation sale: its own stock is the one that moves (the product
      // bulk stays untouched), and the Kardex books a row per presentation.
      if (item.presentationId) {
        const presentation = await tx.productPresentation.findFirst({
          where: { id: item.presentationId },
          select: { id: true, name: true, stock: true },
        });
        if (presentation) {
          const previousStock = Number(presentation.stock ?? 0);
          const nextStock = round2(previousStock - item.quantity);

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              presentationId: item.presentationId,
              organizationId: scope.organizationId,
              createdById: scope.createdById ?? null,
              type: "SALE",
              quantity: item.quantity,
              previousStock,
              newStock: nextStock,
              reference,
              notes: `Venta de presentación ${presentation.name}`,
            },
          });

          await tx.productPresentation.update({
            where: { id: item.presentationId },
            data: { stock: nextStock },
          });
        }
        continue;
      }

      const product = await tx.product.findFirst({
        where: { id: item.productId },
        select: {
          id: true,
          stock: true,
          status: true,
          isService: true,
          madeToOrder: true,
        },
      });
      if (!product) continue;

      const previousStock = Number(product.stock ?? 0);
      const nextStock = round2(previousStock - item.quantity);

      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          organizationId: scope.organizationId,
          createdById: scope.createdById ?? null,
          type: "SALE",
          quantity: item.quantity,
          previousStock,
          newStock: nextStock,
          reference,
          notes: null,
        },
      });

      await tx.product.update({
        where: { id: item.productId },
        data: {
          stock: nextStock,
          // Made-to-order products may go negative on purpose: they are never
          // flagged OUT_OF_STOCK, they stay sellable while they are produced.
          status:
            nextStock <= 0 &&
            !product.madeToOrder &&
            product.status !== ("ON_SALE" as any)
              ? ("OUT_OF_STOCK" as any)
              : product.status,
        },
      });
    }
  }

  /** Built-in business codes plus the tenant's own active methods (S1). */
  private async assertPaymentMethod(
    organizationId: string | null,
    code: string,
  ): Promise<void> {
    if (BUSINESS_PAYMENT_METHOD_CODES.includes(code)) {
      if (organizationId) {
        const settings = await this.tenantSettings.get(organizationId);
        if (settings.payments?.disabledCodes?.includes(code)) {
          throw new BadRequestException(
            `El método "${code}" está deshabilitado en la configuración.`,
          );
        }
      }
      return;
    }
    if (!organizationId) {
      throw new BadRequestException(`Método de pago no reconocido: "${code}".`);
    }
    const custom = await this.prisma.tenantPaymentMethod.findFirst({
      where: { organizationId, code, active: true },
      select: { id: true },
    });
    if (!custom) {
      throw new BadRequestException(`Método de pago no reconocido: "${code}".`);
    }
  }

  private async persistPayments(
    tx: Prisma.TransactionClient,
    scope: SaleScope,
    saleId: string,
    cashShiftId: string | null,
    rates: RateSnapshot,
    inputs: unknown[],
  ): Promise<any[]> {
    const created: any[] = [];

    for (const input of inputs as Array<Record<string, any>>) {
      // The method owns the currency: a Pago Móvil is VES no matter what the
      // client sent, so the conversion never uses a mismatched unit.
      const currency =
        currencyForPaymentMethod(input.paymentMethod) ?? input.currency;
      const amounts = buildPaymentAmounts(
        Number(input.amountOriginal),
        currency,
        rates,
      );

      const payment = await tx.salePayment.create({
        data: {
          saleId,
          cashShiftId,
          amountUSD: amounts.amountUSD,
          amountVES: amounts.amountVES,
          amountOriginal: amounts.amountOriginal,
          currency,
          paymentMethod: input.paymentMethod,
          rateBcv: rates.rateBcv,
          rateUsdt: rates.rateUsdt,
          reference: input.reference?.trim() || null,
          paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
          notes: input.notes?.trim() || null,
          createdById: scope.createdById ?? null,
        },
      });

      created.push(payment);
    }

    return created;
  }

  /**
   * How much a collection shrinks the client's balance.
   *
   * On a regular sale every abono reduces what the client owes. On a Cashea
   * sale the client only owes the part of the initial the counter did not
   * collect: the financed part is Cashea's obligation, so a CASHEA settlement
   * never touches the client and a client abono is capped at its own share.
   */
  private clientDeltaForCollection(
    sale: {
      casheaFinancedUSD?: Prisma.Decimal | number | null;
      casheaInitialUSD?: Prisma.Decimal | number | null;
    },
    paidBefore: Array<{
      amountUSD: Prisma.Decimal | number;
      paymentMethod?: string | null;
    }>,
    payment: {
      amountUSD: Prisma.Decimal | number;
      paymentMethod?: string | null;
    },
  ): number {
    // A CASHEA settlement is Cashea paying the merchant, never the client, so
    // it never moves the client balance — on a Cashea sale or on any other.
    if (payment.paymentMethod === CASHEA_PAYMENT_METHOD) return 0;

    const collected = Number(payment.amountUSD);
    if (sale.casheaFinancedUSD == null) return -collected;

    const clientPaidBefore = paidBefore
      .filter((row) => row.paymentMethod !== CASHEA_PAYMENT_METHOD)
      .reduce((sum, row) => sum + Number(row.amountUSD), 0);
    const clientOwedBefore = Math.max(
      0,
      Number(sale.casheaInitialUSD ?? 0) - clientPaidBefore,
    );

    return -Math.min(collected, round2(clientOwedBefore));
  }

  private async addToClientBalance(
    tx: Prisma.TransactionClient,
    clientId: string,
    deltaUSD: number,
  ): Promise<void> {
    if (deltaUSD === 0) return;

    await tx.client.update({
      where: { id: clientId },
      data: { currentBalanceUSD: { increment: deltaUSD } },
    });
  }

  /**
   * Fire-and-forget business telemetry (S11). A public cart submission has no
   * actor, so it is intentionally not logged here.
   */
  private emitBusinessEvent(
    eventName: EventName,
    actorId: string | null | undefined,
    organizationId: string | null,
    payload: Record<string, unknown>,
  ): void {
    if (!this.eventEmitter || !actorId) return;

    emitEvent(this.eventEmitter, {
      eventName,
      actorId,
      orgId: organizationId,
      source: "api",
      payload,
    });
  }

}
