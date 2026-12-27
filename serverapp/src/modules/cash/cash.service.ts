import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import type { Prisma } from "@prisma/client";
import { TenantSettingsService } from "src/shared/services/tenant-settings.service";
import { ExchangeService } from "../exchange/exchange.service";
import { round2, buildPaymentAmounts, type RateSnapshot } from "src/shared/utils/money";
import {
  currencyForPaymentMethod,
  defaultCashMethodForCurrency,
  isCashPaymentMethod,
  isSupportedCurrency,
  type CurrencyCode,
} from "src/shared/constants/payment-methods";
import {
  CreateCashMovementDto,
  CreateCashRegisterDto,
  ListShiftsQueryDto,
  OpenShiftDto,
  CloseShiftDto,
  UpdateCashRegisterDto,
} from "./dto/cash.dto";

import { EventEmitter2 } from "@nestjs/event-emitter";
import { emitEvent } from "src/shared/event/event-envelope";
import type { EventName } from "src/shared/event/event-taxonomy";
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export interface CashScope {
  organizationId: string | null;
  userId?: string | null;
}

export interface ShiftMovementRow {
  type: string;
  amountUSD: unknown;
  paymentMethod?: string | null;
}

export interface ShiftPaymentRow {
  amountUSD: unknown;
  paymentMethod?: string | null;
}

export interface ShiftCashBucket {
  openingUSD: number;
  incomeUSD: number;
  expenseUSD: number;
  salesUSD: number;
  purchasesUSD: number;
  expectedUSD: number;
}

export interface ShiftDigitalMethodRow {
  paymentMethod: string;
  inflowUSD: number;
  outflowUSD: number;
  netUSD: number;
  count: number;
}

export interface ShiftDigitalBucket {
  incomeUSD: number;
  expenseUSD: number;
  salesUSD: number;
  purchasesUSD: number;
  netUSD: number;
  byMethod: ShiftDigitalMethodRow[];
}

export interface ShiftTotals {
  expectedCashUSD: number;
  expectedDigitalUSD: number;
  cash: ShiftCashBucket;
  digital: ShiftDigitalBucket;
}

/**
 * Single source of truth for the drawer math: physical cash (opening float +
 * cash movements + cash collections − cash supplier payments) is separated
 * from digital flow (Zelle, Pago Móvil, transfer, Card, Cashea, customs).
 * Every amount is normalized to USD (amountUSD) with the day's rate.
 */
export function computeShiftTotals(input: {
  initialAmountUSD: unknown;
  movements: ShiftMovementRow[];
  salePayments: ShiftPaymentRow[];
  purchasePayments: ShiftPaymentRow[];
}): ShiftTotals {
  const opening = round2(Number(input.initialAmountUSD ?? 0));
  let cashIncome = 0;
  let cashExpense = 0;
  let digitalIncome = 0;
  let digitalExpense = 0;
  let cashSales = 0;
  let cashPurchases = 0;
  let digitalSales = 0;
  let digitalPurchases = 0;
  const byMethod = new Map<string, ShiftDigitalMethodRow>();

  const addDigital = (
    paymentMethod: string,
    inflow: number,
    outflow: number,
  ) => {
    const method = paymentMethod || "OTHER";
    const row =
      byMethod.get(method) ??
      { paymentMethod: method, inflowUSD: 0, outflowUSD: 0, netUSD: 0, count: 0 };
    row.inflowUSD = round2(row.inflowUSD + inflow);
    row.outflowUSD = round2(row.outflowUSD + outflow);
    row.netUSD = round2(row.inflowUSD - row.outflowUSD);
    row.count += 1;
    byMethod.set(method, row);
  };

  for (const movement of input.movements ?? []) {
    const amount = round2(Number(movement.amountUSD ?? 0));
    const isCash = isCashPaymentMethod(movement.paymentMethod);
    if (movement.type === "INCOME") {
      if (isCash) cashIncome = round2(cashIncome + amount);
      else {
        digitalIncome = round2(digitalIncome + amount);
        addDigital(movement.paymentMethod ?? "OTHER", amount, 0);
      }
    } else {
      if (isCash) cashExpense = round2(cashExpense + amount);
      else {
        digitalExpense = round2(digitalExpense + amount);
        addDigital(movement.paymentMethod ?? "OTHER", 0, amount);
      }
    }
  }

  for (const payment of input.salePayments ?? []) {
    const amount = round2(Number(payment.amountUSD ?? 0));
    if (isCashPaymentMethod(payment.paymentMethod)) {
      cashSales = round2(cashSales + amount);
    } else {
      digitalSales = round2(digitalSales + amount);
      addDigital(payment.paymentMethod ?? "OTHER", amount, 0);
    }
  }

  for (const payment of input.purchasePayments ?? []) {
    const amount = round2(Number(payment.amountUSD ?? 0));
    if (isCashPaymentMethod(payment.paymentMethod)) {
      cashPurchases = round2(cashPurchases + amount);
    } else {
      digitalPurchases = round2(digitalPurchases + amount);
      addDigital(payment.paymentMethod ?? "OTHER", 0, amount);
    }
  }

  const expectedCashUSD = round2(
    opening + cashIncome - cashExpense + cashSales - cashPurchases,
  );
  const expectedDigitalUSD = round2(
    digitalIncome + digitalSales - digitalExpense - digitalPurchases,
  );

  return {
    expectedCashUSD,
    expectedDigitalUSD,
    cash: {
      openingUSD: opening,
      incomeUSD: cashIncome,
      expenseUSD: cashExpense,
      salesUSD: cashSales,
      purchasesUSD: cashPurchases,
      expectedUSD: expectedCashUSD,
    },
    digital: {
      incomeUSD: digitalIncome,
      expenseUSD: digitalExpense,
      salesUSD: digitalSales,
      purchasesUSD: digitalPurchases,
      netUSD: expectedDigitalUSD,
      byMethod: [...byMethod.values()].sort((a, b) =>
        a.paymentMethod.localeCompare(b.paymentMethod),
      ),
    },
  };
}

/**
 * Cash registers, shifts and manual movements (S7 support).
 *
 * A shift's `expectedAmountUSD` is the physical cash system view: opening
 * float plus cash movements and cash collections minus cash supplier payments.
 * Digital methods are reported separately so the blind count only compares
 * what is actually in the drawer.
 */
@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantSettings: TenantSettingsService,
    private readonly exchangeService: ExchangeService,
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Shift control is a tenant choice (S2): an entrepreneur keeps the cash
   * register always active and never opens or closes turns. Opening while the
   * check is off is refused with an actionable message; closing an existing
   * shift stays allowed so a tenant can turn the check off and still close the
   * turn that was left open.
   */
  private async assertShiftControlEnabled(
    organizationId: string | null,
  ): Promise<void> {
    const settings = await this.tenantSettings.get(organizationId);
    if (settings.cash.shiftControl) return;

    throw new ConflictException(
      "El control de apertura/cierre de caja está desactivado: la caja está siempre activa. Habilítalo en Configuración.",
    );
  }

  /**
   * Cash flow of a single day WITHOUT shift machinery (S2).
   *
   * `date` is a `YYYY-MM-DD` interpreted as a UTC day; `from`/`to` are full
   * timestamps for callers that know the business timezone (the frontend
   * computes the local day). Sales and purchases are filtered by the tenant,
   * movements by their tenant (with or without a shift).
   */
  async getDailySummary(
    scope: CashScope,
    query: { date?: string; from?: string; to?: string },
  ) {
    const { start, end } = resolveDayRange(query);

    const saleWhere = {
      paidAt: { gte: start, lt: end },
      sale: { organizationId: scope.organizationId, deletedAt: null },
    };
    const purchaseWhere = {
      paidAt: { gte: start, lt: end },
      purchase: { organizationId: scope.organizationId, deletedAt: null },
    };
    const movementWhere: Prisma.CashMovementWhereInput = {
      createdAt: { gte: start, lt: end },
      OR: [
        { organizationId: scope.organizationId },
        { cashShift: { cashRegister: { organizationId: scope.organizationId } } },
      ],
    };

    const [salePayments, purchasePayments, income, expense] =
      await Promise.all([
        this.prisma.salePayment.findMany({
          where: saleWhere,
          select: { paymentMethod: true, currency: true, amountUSD: true },
        }),
        this.prisma.purchasePayment.findMany({
          where: purchaseWhere,
          select: { paymentMethod: true, amountUSD: true },
        }),
        this.prisma.cashMovement.aggregate({
          where: { ...movementWhere, type: "INCOME" },
          _sum: { amountUSD: true },
        }),
        this.prisma.cashMovement.aggregate({
          where: { ...movementWhere, type: "EXPENSE" },
          _sum: { amountUSD: true },
        }),
      ]);

    const byMethod = new Map<string, { count: number; amountUSD: number }>();
    let collectedUSD = 0;
    let collectedCashUSD = 0;
    let collectedDigitalUSD = 0;

    for (const payment of salePayments) {
      const amount = round2(Number(payment.amountUSD ?? 0));
      collectedUSD = round2(collectedUSD + amount);
      if (isCashPaymentMethod(payment.paymentMethod)) {
        collectedCashUSD = round2(collectedCashUSD + amount);
      } else {
        collectedDigitalUSD = round2(collectedDigitalUSD + amount);
      }

      const bucket = byMethod.get(payment.paymentMethod) ?? {
        count: 0,
        amountUSD: 0,
      };
      bucket.count += 1;
      bucket.amountUSD = round2(bucket.amountUSD + amount);
      byMethod.set(payment.paymentMethod, bucket);
    }

    let paidToSuppliersUSD = 0;
    let paidToSuppliersCashUSD = 0;
    let paidToSuppliersDigitalUSD = 0;
    for (const payment of purchasePayments) {
      const amount = round2(Number(payment.amountUSD ?? 0));
      paidToSuppliersUSD = round2(paidToSuppliersUSD + amount);
      if (isCashPaymentMethod(payment.paymentMethod)) {
        paidToSuppliersCashUSD = round2(paidToSuppliersCashUSD + amount);
      } else {
        paidToSuppliersDigitalUSD = round2(paidToSuppliersDigitalUSD + amount);
      }
    }

    const incomeUSD = round2(Number(income._sum.amountUSD ?? 0));
    const expenseUSD = round2(Number(expense._sum.amountUSD ?? 0));

    return {
      from: start.toISOString(),
      to: end.toISOString(),
      shiftControl: (await this.tenantSettings.get(scope.organizationId)).cash
        .shiftControl,
      collectedUSD,
      collectedCashUSD,
      collectedDigitalUSD,
      collectedByMethod: [...byMethod.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([paymentMethod, value]) => ({
          paymentMethod,
          ...value,
        })),
      paidToSuppliersUSD,
      paidToSuppliersCashUSD,
      paidToSuppliersDigitalUSD,
      movementsIncomeUSD: incomeUSD,
      movementsExpenseUSD: expenseUSD,
      // What entered the business that day, whatever the source.
      netUSD: round2(
        collectedUSD + incomeUSD - expenseUSD - paidToSuppliersUSD,
      ),
    };
  }

  /** Manual movements of the tenant in a date window (shift or always-open). */
  async listOrganizationMovements(
    scope: CashScope,
    query: { date?: string; from?: string; to?: string },
  ) {
    if (!scope.organizationId) return [];
    const { start, end } = resolveDayRange(query);

    return this.prisma.cashMovement.findMany({
      where: {
        createdAt: { gte: start, lt: end },
        OR: [
          { organizationId: scope.organizationId },
          { cashShift: { cashRegister: { organizationId: scope.organizationId } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 500,
      include: {
        cashShift: {
          select: {
            id: true,
            cashRegister: { select: { id: true, name: true } },
          },
        },
      },
    });
  }

  private registerWhere(
    organizationId: string | null,
  ): Prisma.CashRegisterWhereInput {
    return { organizationId };
  }

  // ------------------------------------------------------------------
  // Registers
  // ------------------------------------------------------------------

  async listRegisters(scope: CashScope) {
    return this.prisma.cashRegister.findMany({
      where: this.registerWhere(scope.organizationId),
      orderBy: { name: "asc" },
      include: { _count: { select: { shifts: { where: { status: "OPEN" } } } } },
    });
  }

  async createRegister(scope: CashScope, data: CreateCashRegisterDto) {
    if (!scope.organizationId) {
      throw new ForbiddenException(
        "Crea una organización para abrir cajas.",
      );
    }

    return this.prisma.cashRegister.create({
      data: {
        name: data.name.trim(),
        organizationId: scope.organizationId,
      },
    });
  }

  async updateRegister(
    scope: CashScope,
    id: string,
    data: UpdateCashRegisterDto,
  ) {
    await this.getRegister(scope, id);

    return this.prisma.cashRegister.update({
      where: { id },
      data: data.name !== undefined ? { name: data.name.trim() } : {},
    });
  }

  async removeRegister(scope: CashScope, id: string) {
    await this.getRegister(scope, id);

    const shifts = await this.prisma.cashShift.count({
      where: { cashRegisterId: id },
    });
    if (shifts > 0) {
      throw new ConflictException(
        "La caja tiene turnos registrados y no puede eliminarse.",
      );
    }

    await this.prisma.cashRegister.delete({ where: { id } });
    return { id, deleted: true };
  }

  private async getRegister(scope: CashScope, id: string) {
    const register = await this.prisma.cashRegister.findFirst({
      where: { id, ...this.registerWhere(scope.organizationId) },
    });

    if (!register) throw new NotFoundException("Caja no encontrada.");
    return register;
  }

  // ------------------------------------------------------------------
  // Shifts
  // ------------------------------------------------------------------

  async listShifts(scope: CashScope, query: ListShiftsQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);

    const where: Prisma.CashShiftWhereInput = {
      cashRegister: { organizationId: scope.organizationId },
      ...(query.status ? { status: query.status } : {}),
      ...(query.cashRegisterId ? { cashRegisterId: query.cashRegisterId } : {}),
    };

    const [list, total] = await Promise.all([
      this.prisma.cashShift.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { openedAt: "desc" },
        include: {
          cashRegister: { select: { id: true, name: true } },
          openedBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.cashShift.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      list,
      total,
      totalPages,
      currentPage: page,
      limit,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    };
  }

  /** The caller's open shift — the POS needs it before ringing up a sale. */
  async getCurrentShift(scope: CashScope) {
    const shift = await this.prisma.cashShift.findFirst({
      where: {
        status: "OPEN",
        openedById: scope.userId ?? "",
        cashRegister: { organizationId: scope.organizationId },
      },
      orderBy: { openedAt: "desc" },
      include: { cashRegister: true },
    });

    return shift;
  }

  async openShift(scope: CashScope, registerId: string, data: OpenShiftDto) {
    await this.assertShiftControlEnabled(scope.organizationId);
    await this.getRegister(scope, registerId);

    const open = await this.prisma.cashShift.findFirst({
      where: { cashRegisterId: registerId, status: "OPEN" },
      select: { id: true },
    });
    if (open) {
      throw new ConflictException(
        "Esta caja ya tiene un turno abierto. Ciérralo antes de abrir otro.",
      );
    }

    const shift = await this.prisma.cashShift.create({
      data: {
        cashRegisterId: registerId,
        openedById: scope.userId ?? "",
        initialAmountUSD: data.initialAmountUSD,
        initialAmountVES: data.initialAmountVES ?? 0,
        expectedAmountUSD: data.initialAmountUSD,
        notes: data.notes?.trim() || null,
      },
      include: { cashRegister: true },
    });

    this.emitBusinessEvent(
      "erp.cash.shift_opened",
      scope.userId,
      scope.organizationId,
      {
        shiftId: shift.id,
        cashRegisterId: registerId,
        totalUSD: Number(data.initialAmountUSD ?? 0),
      },
    );

    return shift;
  }

  async getShift(scope: CashScope, id: string) {
    const shift = await this.prisma.cashShift.findFirst({
      where: {
        id,
        cashRegister: { organizationId: scope.organizationId },
      },
      include: {
        cashRegister: true,
        openedBy: { select: { id: true, fullName: true, email: true } },
        closedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!shift) throw new NotFoundException("Turno no encontrado.");

    const [movements, salePayments, purchasePayments] = await Promise.all([
      this.prisma.cashMovement.findMany({
        where: { cashShiftId: id },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.salePayment.findMany({
        where: { cashShiftId: id },
        orderBy: { paidAt: "desc" },
        include: { sale: { select: { id: true, saleNumber: true, clientId: true } } },
      }),
      this.prisma.purchasePayment.findMany({
        where: { cashShiftId: id },
        orderBy: { paidAt: "desc" },
        include: {
          purchase: { select: { id: true, purchaseNumber: true, supplierId: true } },
        },
      }),
    ]);

    const totals = computeShiftTotals({
      initialAmountUSD: shift.initialAmountUSD,
      movements: movements as unknown as ShiftMovementRow[],
      salePayments: salePayments as unknown as ShiftPaymentRow[],
      purchasePayments: purchasePayments as unknown as ShiftPaymentRow[],
    });

    return {
      ...shift,
      movements,
      salePayments,
      purchasePayments,
      expectedAmountUSD: totals.expectedCashUSD,
      expectedDigitalUSD: totals.expectedDigitalUSD,
      cashBreakdown: totals.cash,
      digitalBreakdown: totals.digital,
    };
  }

  async listMovements(scope: CashScope, shiftId: string) {
    await this.getShift(scope, shiftId);

    return this.prisma.cashMovement.findMany({
      where: { cashShiftId: shiftId },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Creates a movement inside an open shift (legacy shift route). The
   * always-active/tenant route is `recordMovement`.
   */
  async addMovement(
    scope: CashScope,
    shiftId: string,
    data: CreateCashMovementDto,
  ) {
    const shift = await this.getShift(scope, shiftId);

    if (shift.status !== "OPEN") {
      throw new ConflictException(
        "Solo se pueden registrar movimientos en un turno abierto.",
      );
    }

    const prepared = await this.prepareMovement(scope, data);

    const movement = await this.prisma.$transaction(async (tx) => {
      const created = await tx.cashMovement.create({
        data: {
          cashShiftId: shiftId,
          organizationId: scope.organizationId,
          ...prepared,
        },
      });

      const totals = await this.computeExpected(shift, tx);
      await tx.cashShift.update({
        where: { id: shiftId },
        data: {
          expectedAmountUSD: totals.expectedCashUSD,
          expectedDigitalUSD: totals.expectedDigitalUSD,
        },
      });

      this.emitMovementEvent(scope, shiftId, created);

      return created;
    });

    return movement;
  }

  /**
   * Records a manual income/expense/withdrawal for the tenant.
   *
   * With `cash.shiftControl = true` the movement attaches to the caller's open
   * shift (or the explicit `cashShiftId`). With shift control off there is no
   * shift: the movement is stored with `organizationId` and null shift, so the
   * daily ledger and the always-active drawer see it.
   */
  async recordMovement(scope: CashScope, data: CreateCashMovementDto) {
    if (!scope.organizationId) {
      throw new ForbiddenException(
        "Crea una organización para registrar movimientos de caja.",
      );
    }

    const settings = await this.tenantSettings.get(scope.organizationId);
    const shiftControl = settings.cash.shiftControl;

    if (!shiftControl && data.cashShiftId) {
      throw new ConflictException(
        "El control de caja está desactivado: registra el movimiento sin turno o habilita el control en Configuración.",
      );
    }

    const prepared = await this.prepareMovement(scope, data);

    return this.prisma.$transaction(async (tx) => {
      let shiftId: string | null = null;
      let shiftForTotals: {
        id: string;
        initialAmountUSD: Prisma.Decimal | number;
      } | null = null;

      if (shiftControl) {
        const where: Prisma.CashShiftWhereInput = data.cashShiftId
          ? {
              id: data.cashShiftId,
              cashRegister: { organizationId: scope.organizationId },
            }
          : {
              status: "OPEN",
              openedById: scope.userId ?? "",
              cashRegister: { organizationId: scope.organizationId },
            };

        const shift = await tx.cashShift.findFirst({ where });
        if (!shift) {
          throw data.cashShiftId
            ? new NotFoundException("Turno no encontrado.")
            : new ConflictException(
                "Abre un turno de caja antes de registrar movimientos.",
              );
        }
        if (shift.status !== "OPEN") {
          throw new ConflictException(
            "Solo se pueden registrar movimientos en un turno abierto.",
          );
        }
        shiftId = shift.id;
        shiftForTotals = shift;
      }

      const created = await tx.cashMovement.create({
        data: {
          cashShiftId: shiftId,
          organizationId: scope.organizationId,
          ...prepared,
        },
      });

      if (shiftId && shiftForTotals) {
        const totals = await this.computeExpected(shiftForTotals, tx);
        await tx.cashShift.update({
          where: { id: shiftId },
          data: {
            expectedAmountUSD: totals.expectedCashUSD,
            expectedDigitalUSD: totals.expectedDigitalUSD,
          },
        });
      }

      this.emitMovementEvent(scope, shiftId, created);

      return created;
    });
  }

  /**
   * Resolves method/currency and normalizes the amount with the rate of the
   * movement day. Payment method owns currency (CASH_VES is VES, etc.); a
   * custom method falls back to the explicit currency or USD.
   */
  private async prepareMovement(
    scope: CashScope,
    data: CreateCashMovementDto,
  ) {
    const currency: CurrencyCode = isSupportedCurrency(data.currency ?? "")
      ? (data.currency as CurrencyCode)
      : "USD";
    const methodCode =
      data.paymentMethod?.trim() || defaultCashMethodForCurrency(currency);
    const methodCurrency = currencyForPaymentMethod(methodCode);
    const effectiveCurrency: CurrencyCode = methodCurrency ?? currency;

    const now = new Date();
    const rates: RateSnapshot = await this.exchangeService.resolveRatesAt(
      scope.organizationId,
      now,
    );
    const amounts = buildPaymentAmounts(
      Number(data.amount),
      effectiveCurrency,
      rates,
    );

    return {
      type: data.type,
      amount: amounts.amountOriginal,
      currency: effectiveCurrency,
      paymentMethod: methodCode,
      amountUSD: amounts.amountUSD,
      amountVES: amounts.amountVES,
      amountUSDT: amounts.amountUSDT,
      rateBcv: rates.rateBcv,
      rateUsdt: rates.rateUsdt,
      reason: data.reason.trim(),
      reference: data.reference?.trim() || null,
      createdById: scope.userId ?? null,
      createdAt: now,
    };
  }

  private emitMovementEvent(
    scope: CashScope,
    shiftId: string | null,
    movement: {
      type: string;
      amountUSD: unknown;
      currency: string;
      paymentMethod: string;
      amount: unknown;
    },
  ): void {
    this.emitBusinessEvent(
      "erp.cash.movement_recorded",
      scope.userId,
      scope.organizationId,
      {
        shiftId,
        type: movement.type,
        amount: Number(movement.amount ?? 0),
        amountUSD: Number(movement.amountUSD ?? 0),
        currency: movement.currency,
        paymentMethod: movement.paymentMethod,
      },
    );
  }

  /**
   * Closes the shift with the blind count. The difference (sobrante/faltante)
   * compares the physical count against the cash-only expectation and is
   * stored, never corrected automatically.
   */
  async closeShift(scope: CashScope, shiftId: string, data: CloseShiftDto) {
    return this.prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.findFirst({
        where: {
          id: shiftId,
          cashRegister: { organizationId: scope.organizationId },
        },
      });

      if (!shift) throw new NotFoundException("Turno no encontrado.");
      if (shift.status !== "OPEN") {
        throw new ConflictException("El turno ya está cerrado.");
      }

      const totals = await this.computeExpected(shift, tx);
      const expectedAmountUSD = totals.expectedCashUSD;

      const closed = await tx.cashShift.update({
        where: { id: shiftId },
        data: {
          status: "CLOSED",
          closedAt: new Date(),
          closedById: scope.userId ?? null,
          expectedAmountUSD,
          expectedDigitalUSD: totals.expectedDigitalUSD,
          actualAmountUSD: data.actualAmountUSD,
          differenceUSD: data.actualAmountUSD - expectedAmountUSD,
          notes: data.notes?.trim() || shift.notes,
        },
        include: { cashRegister: true },
      });

      this.emitBusinessEvent(
        "erp.cash.shift_closed",
        scope.userId,
        scope.organizationId,
        {
          shiftId,
          expectedAmountUSD,
          actualAmountUSD: data.actualAmountUSD,
          differenceUSD: closed.differenceUSD,
        },
      );

      return closed;
    });
  }

  /**
   * System view of the drawer:
   *   cash float + cash movements + cash collections − cash supplier payments.
   * Digital methods are summed separately (never part of the physical count).
   */
  private async computeExpected(
    shift: {
      id: string;
      initialAmountUSD: Prisma.Decimal | number;
    },
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<ShiftTotals> {
    const [movements, salePayments, purchasePayments] = await Promise.all([
      tx.cashMovement.findMany({
        where: { cashShiftId: shift.id },
        select: { type: true, amountUSD: true, paymentMethod: true },
      }),
      tx.salePayment.findMany({
        where: { cashShiftId: shift.id },
        select: { amountUSD: true, paymentMethod: true },
      }),
      tx.purchasePayment.findMany({
        where: { cashShiftId: shift.id },
        select: { amountUSD: true, paymentMethod: true },
      }),
    ]);

    return computeShiftTotals({
      initialAmountUSD: shift.initialAmountUSD,
      movements: (movements ?? []) as unknown as ShiftMovementRow[],
      salePayments: (salePayments ?? []) as unknown as ShiftPaymentRow[],
      purchasePayments: (purchasePayments ?? []) as unknown as ShiftPaymentRow[],
    });
  }

  /** Fire-and-forget business telemetry (S11). */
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

/** Resolves the day window for `GET /api/cash/daily`. */
function resolveDayRange(query: {
  date?: string;
  from?: string;
  to?: string;
}): { start: Date; end: Date } {
  const parse = (value: string, label: string): Date => {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`${label} no es una fecha válida.`);
    }
    return parsed;
  };

  if (query.date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
      throw new BadRequestException("date debe tener el formato YYYY-MM-DD.");
    }
    const start = new Date(`${query.date}T00:00:00.000Z`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { start, end };
  }

  const start = query.from
    ? parse(query.from, "from")
    : new Date(new Date().toISOString().slice(0, 10));
  const end = query.to
    ? parse(query.to, "to")
    : new Date(start.getTime() + 24 * 60 * 60 * 1000);

  if (end.getTime() <= start.getTime()) {
    throw new BadRequestException("to debe ser posterior a from.");
  }

  return { start, end };
}
