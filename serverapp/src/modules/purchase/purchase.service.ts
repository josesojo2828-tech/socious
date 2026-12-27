import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { TenantSettingsService } from "src/shared/services/tenant-settings.service";
import { BUSINESS_PAYMENT_METHOD_CODES } from "src/shared/constants/payment-methods";
import { PrismaService } from "nestjs-prisma";
import { PaymentStatus, PurchaseStatus, SaleStatus } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { ExchangeService } from "../exchange/exchange.service";
import { ensureOpeningLot, syncAggregateStock } from "../product-lot/lot-stock";
import { SequenceService, SequenceDb } from "src/shared/services/sequence.service";
import {
  buildDocumentTotals,
  buildPaymentAmounts,
  derivePaymentStatus,
  remainingBalance,
  round2,
  type RateSnapshot,
} from "src/shared/utils/money";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { StorageService } from "../file/storage.service";
import { emitEvent } from "src/shared/event/event-envelope";
import type { EventName } from "src/shared/event/event-taxonomy";
import {
  AddPurchasePaymentDto,
  CreatePurchaseDto,
  ImportPurchaseFromLinkDto,
  CreatePurchaseReturnDto,
  ListPurchasesQueryDto,
  PurchasePaymentInputDto,
  PurchasesReportQueryDto,
} from "./dto/purchase.dto";
import { computePurchaseBalance } from "./purchase-balance";
import { extractPublicInvoiceId } from "./public-invoice-link";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/**
 * Accounts-payable open items are listed with a hard cap so a tenant with
 * thousands of unpaid purchases does not ship an unbounded payload. The cap is
 * explicit and the response reports `openItemsTotal`/`truncated`, so nothing is
 * hidden silently: the UI can say "showing the first N of M".
 */
const OPEN_ITEMS_CAP = 1000;

export interface PurchaseScope {
  organizationId: string | null;
  createdById?: string | null;
}

interface ResolvedItem {
  productId: string | null;
  productName: string;
  quantity: number;
  unitCostUSD: number;
  totalUSD: number;
}

/**
 * Purchases from suppliers (S8).
 *
 * Same accrual rule as sales: `issueDate` is when the purchase happened, every
 * payment keeps its own `paidAt`, and the frozen rates live on the document.
 * Stock only moves when the merchant marks the purchase as received.
 */
@Injectable()
export class PurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeService: ExchangeService,
    private readonly sequenceService: SequenceService,
    private readonly tenantSettings: TenantSettingsService,
    // Invoice attachments (S14 #5): private keys minted through signed URLs.
    private readonly storageService: StorageService,
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  private scopeWhere(organizationId: string | null): Prisma.PurchaseWhereInput {
    return { organizationId, deletedAt: null };
  }

  /** Built-in codes plus the tenant's own active methods (S1). */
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

  async create(scope: PurchaseScope, data: CreatePurchaseDto) {
    for (const payment of data.payments ?? []) {
      await this.assertPaymentMethod(
        scope.organizationId,
        payment.paymentMethod,
      );
    }
    if (!data.items?.length) {
      throw new BadRequestException("La compra necesita al menos un artículo.");
    }

    const rates = await this.exchangeService.resolveRates(
      scope.organizationId,
      { rateBcv: data.rateBcv, rateUsdt: data.rateUsdt },
    );

    return this.prisma.$transaction(async (tx) => {
      const items = await this.resolveItems(scope, data.items, tx);

      const subtotalUSD = round2(
        items.reduce((sum, item) => sum + item.quantity * item.unitCostUSD, 0),
      );
      const totals = buildDocumentTotals({ subtotalUSD, taxUSD: 0 }, rates);

      const purchaseNumber = await this.sequenceService.nextFormatted(
        "PURCHASE",
        scope.organizationId,
        "COM",
        5,
        tx as SequenceDb,
      );

      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber,
          organizationId: scope.organizationId,
          supplierId: data.supplierId ?? null,
          issueDate: data.issueDate ? new Date(data.issueDate) : new Date(),
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : null,
          rateBcv: rates.rateBcv,
          rateUsdt: rates.rateUsdt,
          subtotalUSD: totals.subtotalUSD,
          taxUSD: totals.taxUSD,
          totalUSD: totals.totalUSD,
          totalVES: totals.totalVES,
          totalUSDT: totals.totalUSDT,
          status: PurchaseStatus.PENDING,
          paymentStatus: PaymentStatus.UNPAID,
          notes: data.notes?.trim() || null,
          // Private invoice (S14 #5): never on the public asset allowlist.
          invoiceKey: data.invoiceKey?.trim() || null,
          createdById: scope.createdById ?? null,
        },
      });

      for (const item of items) {
        await tx.purchaseItem.create({
          data: {
            purchaseId: purchase.id,
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            unitCostUSD: item.unitCostUSD,
            totalUSD: item.totalUSD,
          },
        });
      }

      const payments = await this.persistPayments(
        tx,
        scope,
        purchase.id,
        rates,
        data.payments ?? [],
      );
      const paidUSD = round2(
        payments.reduce((sum, payment) => sum + Number(payment.amountUSD), 0),
      );

      await tx.purchase.update({
        where: { id: purchase.id },
        data: { paymentStatus: derivePaymentStatus(totals.totalUSD, paidUSD) },
      });

      if (data.supplierId) {
        await this.addToSupplierBalance(
          tx,
          data.supplierId,
          remainingBalance(totals.totalUSD, paidUSD),
        );
      }

      const created = await tx.purchase.findUnique({
        where: { id: purchase.id },
        include: { items: true, payments: true, supplier: true },
      });

      this.emitBusinessEvent(
        "erp.purchase.created",
        scope.createdById,
        scope.organizationId,
        {
          purchaseId: purchase.id,
          purchaseNumber: purchase.purchaseNumber,
          totalUSD: totals.totalUSD,
          supplierId: data.supplierId ?? null,
          count: items.length,
        },
      );

      return created;
    });
  }

  /**
   * Resolves a shared public invoice link (`/f/<publicId>`) and maps its lines
   * into purchase lines for the caller's tenant. Catalog products are matched
   * by SKU, then barcode, then name; unmatched lines stay as free-text lines
   * with the seller's product name and unit cost so nothing is lost.
   */
  async importFromInvoiceLink(
    scope: PurchaseScope,
    data: ImportPurchaseFromLinkDto,
  ) {
    const publicId = extractPublicInvoiceId(data?.url ?? "");
    if (!publicId) {
      throw new BadRequestException(
        "El enlace no corresponde a una factura válida.",
      );
    }
    if (!scope.organizationId) {
      throw new BadRequestException(
        "Selecciona una organización para importar productos.",
      );
    }

    const sale = await this.prisma.sale.findFirst({
      where: { publicId, deletedAt: null },
      include: {
        organization: { select: { name: true } },
        items: {
          include: {
            product: { select: { sku: true, barcode: true, unit: true } },
          },
        },
      },
    });
    if (!sale) {
      throw new NotFoundException(
        "No se encontró una factura con ese enlace.",
      );
    }
    if (sale.status !== SaleStatus.COMPLETED) {
      throw new BadRequestException(
        "La factura fue anulada y no se puede importar.",
      );
    }
    if (sale.items.length === 0) {
      throw new BadRequestException("La factura no tiene productos.");
    }

    const skus = [
      ...new Set(
        sale.items
          .map((item) => item.product?.sku?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const barcodes = [
      ...new Set(
        sale.items
          .map((item) => item.product?.barcode?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const names = [
      ...new Set(sale.items.map((item) => item.productName.trim()).filter(Boolean)),
    ];
    const conditions: Prisma.ProductWhereInput[] = [];
    if (skus.length > 0) conditions.push({ sku: { in: skus } });
    if (barcodes.length > 0) conditions.push({ barcode: { in: barcodes } });
    if (names.length > 0) {
      conditions.push({ name: { in: names, mode: "insensitive" } });
    }

    const catalog =
      conditions.length > 0
        ? await this.prisma.product.findMany({
            where: {
              organizationId: scope.organizationId,
              deletedAt: null,
              OR: conditions,
            },
            select: {
              id: true,
              name: true,
              sku: true,
              barcode: true,
              unit: true,
            },
          })
        : [];

    const normalize = (value: string | null | undefined) =>
      (value ?? "").trim().toLowerCase();
    const bySku = new Map<string, (typeof catalog)[number]>();
    const byBarcode = new Map<string, (typeof catalog)[number]>();
    const byName = new Map<string, (typeof catalog)[number]>();
    for (const product of catalog) {
      if (product.sku) bySku.set(normalize(product.sku), product);
      if (product.barcode) byBarcode.set(normalize(product.barcode), product);
      byName.set(normalize(product.name), product);
    }

    const items = sale.items.map((item) => {
      const sku = item.product?.sku ?? null;
      const barcode = item.product?.barcode ?? null;
      const matched =
        (sku ? bySku.get(normalize(sku)) : undefined) ??
        (barcode ? byBarcode.get(normalize(barcode)) : undefined) ??
        byName.get(normalize(item.productName));
      const quantity = Number(item.quantity);
      const lineTotal = Number(item.totalUSD);
      const unitCostUSD =
        quantity > 0 ? round2(lineTotal / quantity) : 0;

      return {
        productId: matched?.id ?? null,
        productName: matched?.name ?? item.productName,
        quantity,
        unitCostUSD,
        sku: matched?.sku ?? sku,
        unit: matched?.unit ?? item.product?.unit ?? null,
        matched: Boolean(matched),
      };
    });

    const matchedCount = items.filter((item) => item.matched).length;
    return {
      publicId,
      saleNumber: sale.saleNumber,
      issueDate: sale.issueDate,
      issuerName: sale.organization?.name ?? null,
      items,
      matchedCount,
      unmatchedCount: items.length - matchedCount,
      totalUSD: round2(
        items.reduce((sum, item) => sum + item.quantity * item.unitCostUSD, 0),
      ),
    };
  }

  /**
   * Marks the purchase as received and books the stock entry in the kardex.
   * Receiving twice is refused: the units would be counted twice.
   */
  async receive(scope: PurchaseScope, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({
        where: { id, ...this.scopeWhere(scope.organizationId) },
        include: { items: true },
      });
      if (!purchase) throw new NotFoundException("Compra no encontrada.");
      if (purchase.status === PurchaseStatus.RECEIVED) {
        throw new ConflictException("La compra ya fue recibida.");
      }
      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new ConflictException(
          "No se puede recibir una compra anulada.",
        );
      }

      for (const item of purchase.items) {
        if (!item.productId) continue;

        const product = await tx.product.findFirst({
          where: { id: item.productId, deletedAt: null },
        });
        if (!product || product.isService) continue;

        const quantity = Number(item.quantity);

        // Rollos (S3): la compra recibida entra como un lote más, con su costo.
        // El stock del producto se recalcula desde la suma de los lotes.
        if (product.tracksLots) {
          await ensureOpeningLot(tx, {
            organizationId: scope.organizationId,
            productId: product.id,
          });

          const lot = await tx.productLot.create({
            data: {
              organizationId: scope.organizationId,
              productId: product.id,
              code: purchase.purchaseNumber,
              initialQuantity: quantity,
              remainingQuantity: quantity,
              unitCostUSD: Number(item.unitCostUSD),
              receivedAt: purchase.deliveryDate ?? new Date(),
              notes: "Recibido por compra",
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              lotId: lot.id,
              organizationId: scope.organizationId,
              createdById: scope.createdById ?? null,
              type: "PURCHASE",
              quantity,
              unitCostUSD: Number(item.unitCostUSD),
              previousStock: 0,
              newStock: quantity,
              reference: purchase.purchaseNumber,
              notes: "Entrada de rollo por compra",
            },
          });

          await syncAggregateStock(tx, product.id, null);
          await tx.product.update({
            where: { id: item.productId },
            data: { costPriceUSD: Number(item.unitCostUSD) },
          });
          continue;
        }

        const previousStock = Number(product.stock ?? 0);
        const nextStock = round2(previousStock + Number(item.quantity));

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            organizationId: scope.organizationId,
            createdById: scope.createdById ?? null,
            type: "PURCHASE",
            quantity: Number(item.quantity),
            unitCostUSD: Number(item.unitCostUSD),
            previousStock,
            newStock: nextStock,
            reference: purchase.purchaseNumber,
            notes: null,
          },
        });

        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: nextStock,
            costPriceUSD: Number(item.unitCostUSD),
          },
        });
      }

      const received = await tx.purchase.update({
        where: { id: purchase.id },
        data: { status: PurchaseStatus.RECEIVED },
        include: { items: true },
      });

      this.emitBusinessEvent(
        "erp.purchase.received",
        scope.createdById,
        scope.organizationId,
        {
          purchaseId: purchase.id,
          purchaseNumber: purchase.purchaseNumber,
          count: purchase.items.length,
        },
      );

      return received;
    });
  }

  async createReturn(
    scope: PurchaseScope,
    purchaseId: string,
    data: CreatePurchaseReturnDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({
        where: { id: purchaseId, ...this.scopeWhere(scope.organizationId) },
        include: {
          items: true,
          payments: { select: { amountUSD: true } },
        },
      });
      if (!purchase) throw new NotFoundException("Compra no encontrada.");
      if (purchase.status !== PurchaseStatus.RECEIVED) {
        throw new ConflictException(
          "Solo se pueden devolver productos de compras recibidas.",
        );
      }

      const previousReturns = await tx.purchaseReturnItem.findMany({
        where: {
          return: { purchaseId: purchase.id, deletedAt: null },
        },
        select: { purchaseItemId: true, quantity: true },
      });
      const returnedByItem = new Map<string, number>();
      for (const row of previousReturns) {
        if (!row.purchaseItemId) continue;
        returnedByItem.set(
          row.purchaseItemId,
          (returnedByItem.get(row.purchaseItemId) ?? 0) + Number(row.quantity ?? 0),
        );
      }

      const resolved: Array<{
        item: (typeof purchase.items)[number];
        quantity: number;
        totalUSD: number;
      }> = [];

      for (const input of data.items ?? []) {
        const item = purchase.items.find(
          (row) => row.id === input.purchaseItemId,
        );
        if (!item) {
          throw new BadRequestException(
            "Uno de los artículos no pertenece a esta compra.",
          );
        }
        const quantity = round2(Number(input.quantity));
        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new BadRequestException(
            "La cantidad a devolver debe ser mayor que cero.",
          );
        }
        const already = round2(returnedByItem.get(item.id) ?? 0);
        const available = round2(Number(item.quantity) - already);
        if (quantity > available + 0.0001) {
          throw new BadRequestException(
            `Solo se pueden devolver hasta ${Math.max(0, available)} unidad(es) de "${item.productName}".`,
          );
        }
        returnedByItem.set(item.id, round2(already + quantity));
        resolved.push({
          item,
          quantity,
          totalUSD: round2(quantity * Number(item.unitCostUSD)),
        });
      }

      if (resolved.length === 0) {
        throw new BadRequestException(
          "La devolución necesita al menos un artículo.",
        );
      }

      const totalUSD = round2(
        resolved.reduce((sum, row) => sum + row.totalUSD, 0),
      );
      const returnNumber = await this.sequenceService.nextFormatted(
        "PURCHASE_RETURN",
        scope.organizationId,
        "DPV",
        5,
        tx as SequenceDb,
      );
      const reason = data.reason?.trim() || null;

      const created = await tx.purchaseReturn.create({
        data: {
          returnNumber,
          organizationId: scope.organizationId,
          purchaseId: purchase.id,
          supplierId: purchase.supplierId,
          reason,
          totalUSD,
          notes: data.notes?.trim() || null,
          createdById: scope.createdById ?? null,
        },
      });

      for (const row of resolved) {
        const { item, quantity } = row;
        await tx.purchaseReturnItem.create({
          data: {
            returnId: created.id,
            purchaseItemId: item.id,
            productId: item.productId,
            productName: item.productName,
            quantity,
            unitCostUSD: Number(item.unitCostUSD),
            totalUSD: row.totalUSD,
          },
        });

        if (!item.productId) continue;
        const product = await tx.product.findFirst({
          where: { id: item.productId },
        });
        if (!product || product.isService) continue;

        if (product.tracksLots) {
          const lots = await tx.productLot.findMany({
            where: {
              productId: product.id,
              presentationId: null,
              active: true,
              remainingQuantity: { gt: 0 },
            },
            orderBy: { receivedAt: "asc" },
          });
          const available = round2(
            lots.reduce((sum, lot) => sum + Number(lot.remainingQuantity), 0),
          );
          if (available + 0.0001 < quantity) {
            throw new BadRequestException(
              `Stock insuficiente para devolver "${item.productName}": hay ${available}.`,
            );
          }
          let left = quantity;
          for (const lot of lots) {
            if (left <= 0.0001) break;
            const previousLot = Number(lot.remainingQuantity);
            const take = round2(Math.min(previousLot, left));
            if (take <= 0) continue;
            const nextLot = round2(previousLot - take);
            await tx.productLot.update({
              where: { id: lot.id },
              data: { remainingQuantity: nextLot },
            });
            await tx.stockMovement.create({
              data: {
                productId: product.id,
                lotId: lot.id,
                organizationId: scope.organizationId,
                createdById: scope.createdById ?? null,
                type: "PURCHASE_RETURN",
                quantity: take,
                unitCostUSD: Number(item.unitCostUSD),
                previousStock: previousLot,
                newStock: nextLot,
                reference: returnNumber,
                notes: reason,
              },
            });
            left = round2(left - take);
          }
          await syncAggregateStock(tx, product.id, null);
        } else {
          const previousStock = Number(product.stock ?? 0);
          if (previousStock + 0.0001 < quantity) {
            throw new BadRequestException(
              `Stock insuficiente para devolver "${item.productName}": hay ${round2(previousStock)}.`,
            );
          }
          const nextStock = round2(previousStock - quantity);
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              organizationId: scope.organizationId,
              createdById: scope.createdById ?? null,
              type: "PURCHASE_RETURN",
              quantity,
              unitCostUSD: Number(item.unitCostUSD),
              previousStock,
              newStock: nextStock,
              reference: returnNumber,
              notes: reason,
            },
          });
          await tx.product.update({
            where: { id: product.id },
            data: { stock: nextStock },
          });
        }
      }

      const allReturns = await tx.purchaseReturn.aggregate({
        _sum: { totalUSD: true },
        where: { purchaseId: purchase.id, deletedAt: null },
      });
      const netTotalUSD = round2(
        Math.max(
          0,
          Number(purchase.totalUSD) -
            Number(allReturns._sum.totalUSD ?? totalUSD),
        ),
      );
      const paidUSD = round2(
        (purchase.payments ?? []).reduce(
          (sum, payment) => sum + Number(payment.amountUSD ?? 0),
          0,
        ),
      );
      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          paymentStatus: derivePaymentStatus(netTotalUSD, paidUSD),
        },
      });

      if (purchase.supplierId) {
        await this.addToSupplierBalance(tx, purchase.supplierId, -totalUSD);
      }

      return tx.purchaseReturn.findUnique({
        where: { id: created.id },
        include: { items: true },
      });
    });
  }

  async addPayment(
    scope: PurchaseScope,
    id: string,
    data: AddPurchasePaymentDto,
  ) {
    await this.assertPaymentMethod(scope.organizationId, data.paymentMethod);
    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({
        where: { id, ...this.scopeWhere(scope.organizationId) },
      });
      if (!purchase) throw new NotFoundException("Compra no encontrada.");
      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new ConflictException(
          "No se puede pagar una compra anulada.",
        );
      }

      // A payment is valued with the rate of the day it happened (same rule
      // as sales collections), never with the rate frozen when the purchase
      // was issued.
      const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
      const rates: RateSnapshot = await this.exchangeService.resolveRatesAt(
        scope.organizationId,
        paidAt,
      );

      const [payment] = await this.persistPayments(
        tx,
        scope,
        purchase.id,
        rates,
        [{ ...data, paidAt: paidAt.toISOString() }],
      );

      const payments = await tx.purchasePayment.findMany({
        where: { purchaseId: purchase.id },
        select: { amountUSD: true },
      });
      const paidUSD = round2(
        payments.reduce((sum, row) => sum + Number(row.amountUSD), 0),
      );
      const returnsAgg = await tx.purchaseReturn.aggregate({
        _sum: { totalUSD: true },
        where: { purchaseId: purchase.id, deletedAt: null },
      });
      const returnedUSD = round2(Number(returnsAgg._sum.totalUSD ?? 0));
      const netTotalUSD = round2(
        Math.max(0, Number(purchase.totalUSD) - returnedUSD),
      );
      const paymentStatus = derivePaymentStatus(netTotalUSD, paidUSD);

      await tx.purchase.update({
        where: { id: purchase.id },
        data: { paymentStatus },
      });

      if (purchase.supplierId) {
        await this.addToSupplierBalance(
          tx,
          purchase.supplierId,
          -Number(payment.amountUSD),
        );
      }

      this.emitBusinessEvent(
        "erp.purchase.payment_made",
        scope.createdById,
        scope.organizationId,
        {
          purchaseId: purchase.id,
          purchaseNumber: purchase.purchaseNumber,
          amount: Number(payment.amountUSD),
          currency: payment.currency,
          paymentMethod: payment.paymentMethod,
        },
      );

      return { payment, paymentStatus, paidUSD };
    });
  }

  async cancel(scope: PurchaseScope, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({
        where: { id, ...this.scopeWhere(scope.organizationId) },
      });
      if (!purchase) throw new NotFoundException("Compra no encontrada.");
      if (purchase.status === PurchaseStatus.CANCELLED) {
        throw new ConflictException("La compra ya está anulada.");
      }
      if (purchase.status === PurchaseStatus.RECEIVED) {
        throw new ConflictException(
          "La compra ya fue recibida y su stock ya movió: anularla revertiría el inventario.",
        );
      }

      const paidAgg = await tx.purchasePayment.aggregate({
        _sum: { amountUSD: true },
        where: { purchaseId: purchase.id },
      });

      if (purchase.supplierId) {
        const stillOwed = remainingBalance(
          Number(purchase.totalUSD),
          Number(paidAgg._sum.amountUSD ?? 0),
        );
        if (stillOwed > 0) {
          await this.addToSupplierBalance(tx, purchase.supplierId, -stillOwed);
        }
      }

      return tx.purchase.update({
        where: { id: purchase.id },
        data: { status: PurchaseStatus.CANCELLED },
      });
    });
  }

  async list(scope: PurchaseScope, query: ListPurchasesQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    const filters: Prisma.PurchaseWhereInput[] = [
      this.scopeWhere(scope.organizationId),
    ];

    if (query.supplierId) filters.push({ supplierId: query.supplierId });
    if (query.status) filters.push({ status: query.status });
    if (query.paymentStatus) {
      filters.push({ paymentStatus: query.paymentStatus });
    }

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
          { purchaseNumber: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
          { supplier: { name: { contains: q, mode: "insensitive" } } },
        ],
      });
    }

    const where: Prisma.PurchaseWhereInput = { AND: filters };
    const [list, total] = await Promise.all([
      this.prisma.purchase.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { issueDate: "desc" },
        include: {
          supplier: { select: { id: true, name: true } },
          items: true,
          payments: { orderBy: { paidAt: "desc" } },
          returns: {
            where: { deletedAt: null },
            select: {
              id: true,
              returnNumber: true,
              issueDate: true,
              totalUSD: true,
            },
          },
        },
      }),
      this.prisma.purchase.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      list: list.map((purchase) => ({
        ...purchase,
        ...computePurchaseBalance(purchase),
      })),
      total,
      totalRecords: total,
      totalPages,
      currentPage: page,
      limit,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    };
  }

  async getOne(scope: PurchaseScope, id: string) {
    const purchase = await this.prisma.purchase.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
      include: {
        items: {
          include: {
            product: {
              select: { stock: true, tracksLots: true, isService: true },
            },
          },
        },
        payments: { orderBy: { paidAt: "desc" } },
        supplier: true,
        returns: {
          where: { deletedAt: null },
          orderBy: { issueDate: "desc" },
          include: { items: true },
        },
      },
    });

    if (!purchase) throw new NotFoundException("Compra no encontrada.");
    return { ...purchase, ...computePurchaseBalance(purchase) };
  }

  /**
   * Key of the attached invoice (S14 #5). The key is PRIVATE: it only
   * leaves the server through this org-scoped endpoint, never through the
   * public asset route (`purchase_` is not a public prefix).
   */
  async getInvoice(scope: PurchaseScope, id: string) {
    const purchase = await this.prisma.purchase.findFirst({
      where: { id, ...this.scopeWhere(scope.organizationId) },
      select: { invoiceKey: true },
    });

    if (!purchase) throw new NotFoundException("Compra no encontrada.");
    if (!purchase.invoiceKey) {
      throw new NotFoundException("La compra no tiene una factura adjunta.");
    }

    // La clave es PRIVADA: el controller la streamea autenticado (el host de
    // MinIO no es alcanzable desde el navegador ni en dev).
    return { key: purchase.invoiceKey };
  }

  /** Payables: what was purchased per month vs what was paid per month. */
  async getReport(scope: PurchaseScope, query: PurchasesReportQueryDto) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    const issueRange = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };

    const [accrued, paid, purchases, unpaid, openItemsTotal] = await Promise.all([
      this.prisma.purchase.findMany({
        where: {
          ...this.scopeWhere(scope.organizationId),
          issueDate: issueRange,
          status: { not: PurchaseStatus.CANCELLED },
        },
        select: { issueDate: true, totalUSD: true },
      }),
      this.prisma.purchasePayment.findMany({
        where: {
          purchase: this.scopeWhere(scope.organizationId),
          paidAt: issueRange,
        },
        select: { paidAt: true, amountUSD: true },
      }),
      this.prisma.purchase.aggregate({
        where: {
          ...this.scopeWhere(scope.organizationId),
          issueDate: issueRange,
          status: { not: PurchaseStatus.CANCELLED },
        },
        _sum: { totalUSD: true, totalVES: true, totalUSDT: true },
        _count: { id: true },
      }),
      this.prisma.purchase.findMany({
        where: {
          ...this.scopeWhere(scope.organizationId),
          status: { not: PurchaseStatus.CANCELLED },
          paymentStatus: { in: [PaymentStatus.UNPAID, PaymentStatus.PARTIAL] },
        },
        select: {
          id: true,
          purchaseNumber: true,
          issueDate: true,
          dueDate: true,
          totalUSD: true,
          status: true,
          supplier: { select: { id: true, name: true } },
          returns: {
            where: { deletedAt: null },
            select: { totalUSD: true },
          },
        },
        orderBy: { issueDate: "asc" },
        take: OPEN_ITEMS_CAP,
      }),
      this.prisma.purchase.count({
        where: {
          ...this.scopeWhere(scope.organizationId),
          status: { not: PurchaseStatus.CANCELLED },
          paymentStatus: { in: [PaymentStatus.UNPAID, PaymentStatus.PARTIAL] },
        },
      }),
    ]);

    // The open item's amount is what is still owed, not what was invoiced: a
    // partially paid purchase must only contribute its remaining balance.
    const openPurchaseIds = unpaid.map((row) => row.id);
    const paidByPurchase = new Map<string, number>();
    if (openPurchaseIds.length > 0) {
      const paymentTotals = await this.prisma.purchasePayment.groupBy({
        by: ["purchaseId"],
        where: { purchaseId: { in: openPurchaseIds } },
        _sum: { amountUSD: true },
      });
      for (const row of paymentTotals) {
        paidByPurchase.set(row.purchaseId, Number(row._sum.amountUSD ?? 0));
      }
    }

    const monthKey = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    const accrualByMonth = new Map<string, { totalUSD: number; count: number }>();
    for (const row of accrued) {
      const key = monthKey(new Date(row.issueDate));
      const bucket = accrualByMonth.get(key) ?? { totalUSD: 0, count: 0 };
      bucket.totalUSD = round2(bucket.totalUSD + Number(row.totalUSD));
      bucket.count += 1;
      accrualByMonth.set(key, bucket);
    }

    const paymentsByMonth = new Map<string, { totalUSD: number; count: number }>();
    for (const row of paid) {
      const key = monthKey(new Date(row.paidAt));
      const bucket = paymentsByMonth.get(key) ?? { totalUSD: 0, count: 0 };
      bucket.totalUSD = round2(bucket.totalUSD + Number(row.amountUSD));
      bucket.count += 1;
      paymentsByMonth.set(key, bucket);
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
      .map((row) => {
        const balance = computePurchaseBalance({
          totalUSD: row.totalUSD,
          payments: [{ amountUSD: paidByPurchase.get(row.id) ?? 0 }],
          returns: row.returns,
        });
        const totalUSD = balance.netTotalUSD;
        const balanceUSD = balance.outstandingUSD;
        if (balanceUSD <= 0.005) return null;

      // No due date is an OPEN ACCOUNT: it is not overdue, it simply has no
      // agreed term yet, so it gets its own bucket and reports 0 days overdue.
      const isOpen = row.dueDate == null;
      let daysOverdue = 0;

      if (isOpen) {
        aging.open = round2(aging.open + balanceUSD);
      } else {
        const due = new Date(row.dueDate as Date);
        const days = Math.floor((today.getTime() - due.getTime()) / 86_400_000);
        daysOverdue = Math.max(0, days);

        if (days <= 0) aging.current = round2(aging.current + balanceUSD);
        else if (days <= 30) aging.days1_30 = round2(aging.days1_30 + balanceUSD);
        else if (days <= 60) aging.days31_60 = round2(aging.days31_60 + balanceUSD);
        else aging.over60 = round2(aging.over60 + balanceUSD);
      }

        return {
          id: row.id,
          purchaseNumber: row.purchaseNumber,
          issueDate: row.issueDate,
          dueDate: row.dueDate,
          totalUSD,
          totalOriginalUSD: balance.totalOriginalUSD,
          returnedUSD: balance.returnedUSD,
          netTotalUSD: balance.netTotalUSD,
          paidUSD: balance.paidUSD,
          outstandingUSD: balance.outstandingUSD,
          balanceUSD,
          daysOverdue,
          isOpen,
          status: row.status,
          supplier: row.supplier,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      issued: {
        count: purchases._count.id,
        totalUSD: Number(purchases._sum.totalUSD ?? 0),
        totalVES: Number(purchases._sum.totalVES ?? 0),
        totalUSDT: Number(purchases._sum.totalUSDT ?? 0),
      },
      accrualByMonth: [...accrualByMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({ month, ...value })),
      paymentsByMonth: [...paymentsByMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({ month, ...value })),
      aging,
      openItems,
      openItemsTotal,
      truncated: openItemsTotal > openItems.length,
    };
  }

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private async resolveItems(
    scope: PurchaseScope,
    inputs: CreatePurchaseDto["items"],
    tx: Prisma.TransactionClient,
  ): Promise<ResolvedItem[]> {
    const resolved: ResolvedItem[] = [];

    for (const input of inputs) {
      const quantity = Number(input.quantity);
      const unitCostUSD = Number(input.unitCostUSD);
      let productName = input.productName?.trim();
      let productId: string | null = input.productId ?? null;

      if (productId) {
        const product = await tx.product.findFirst({
          where: {
            id: productId,
            organizationId: scope.organizationId,
            deletedAt: null,
          },
          select: { id: true, name: true },
        });

        if (!product) {
          throw new NotFoundException(
            `El producto "${productName ?? productId}" no existe en tu catálogo.`,
          );
        }
        productName = product.name;
        productId = product.id;
      } else if (!productName) {
        throw new BadRequestException("Cada artículo necesita un nombre.");
      }

      resolved.push({
        productId,
        productName: productName as string,
        quantity,
        unitCostUSD,
        totalUSD: round2(quantity * unitCostUSD),
      });
    }

    return resolved;
  }

  private async persistPayments(
    tx: Prisma.TransactionClient,
    scope: PurchaseScope,
    purchaseId: string,
    rates: RateSnapshot,
    inputs: unknown[],
  ): Promise<any[]> {
    const created: any[] = [];

    for (const input of inputs as PurchasePaymentInputDto[]) {
      const amounts = buildPaymentAmounts(
        Number(input.amountOriginal),
        input.currency,
        rates,
      );

      const payment = await tx.purchasePayment.create({
        data: {
          purchaseId,
          cashShiftId: input.cashShiftId ?? null,
          amountUSD: amounts.amountUSD,
          amountVES: amounts.amountVES,
          amountOriginal: amounts.amountOriginal,
          currency: input.currency,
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

  private async addToSupplierBalance(
    tx: Prisma.TransactionClient,
    supplierId: string,
    deltaUSD: number,
  ): Promise<void> {
    if (deltaUSD === 0) return;

    await tx.supplier.update({
      where: { id: supplierId },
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
