import { ConflictException, NotFoundException } from "@nestjs/common";
import { CashService } from "./cash.service";

const ORG_A = "org-a";
const SHIFT = {
  id: "sh-1",
  cashRegisterId: "cr-1",
  status: "OPEN",
  initialAmountUSD: "100.00",
  organizationId: ORG_A,
};

const sum = (value: number) => ({ _sum: { amount: value } });
const sumUSD = (value: number) => ({ _sum: { amountUSD: value } });

const makeTx = () => ({
  cashRegister: {
    findFirst: jest.fn().mockResolvedValue({ id: "cr-1", name: "Caja" }),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn((args: any) => Promise.resolve({ id: "cr-1", ...args.data })),
    update: jest.fn(),
    delete: jest.fn(),
  },
  cashShift: {
    findFirst: jest.fn().mockResolvedValue(SHIFT),
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((args: any) => Promise.resolve({ id: "sh-1", ...args.data })),
    update: jest.fn((args: any) =>
      Promise.resolve({ id: args.where.id, ...args.data }),
    ),
  },
  cashMovement: {
    aggregate: jest.fn().mockResolvedValue(sum(0)),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn((args: any) => Promise.resolve({ id: "mv-1", ...args.data })),
  },
  salePayment: {
    aggregate: jest.fn().mockResolvedValue(sumUSD(0)),
    findMany: jest.fn().mockResolvedValue([]),
  },
  purchasePayment: {
    aggregate: jest.fn().mockResolvedValue(sumUSD(0)),
    findMany: jest.fn().mockResolvedValue([]),
  },
});

const makeService = (settings: any = { cash: { shiftControl: true } }) => {
  const tx = makeTx();
  const prisma = { ...tx, $transaction: jest.fn(async (fn: any) => fn(tx)) };
  const tenantSettings = { get: jest.fn().mockResolvedValue(settings) };
  const exchangeService = {
    resolveRatesAt: jest.fn().mockResolvedValue({ rateBcv: 800, rateUsdt: 900 }),
  };
  return {
    service: new CashService(
      prisma as any,
      tenantSettings as any,
      exchangeService as any,
    ),
    prisma,
    tx,
    tenantSettings,
    exchangeService,
  };
};

/** Sets the rows `computeShiftTotals` reads for a shift. */
const queueShiftRows = (
  tx: ReturnType<typeof makeTx>,
  rows: {
    income?: number;
    expense?: number;
    salePayments?: Array<{ amountUSD: number; paymentMethod?: string }>;
    purchasePayments?: Array<{ amountUSD: number; paymentMethod?: string }>;
  },
) => {
  const movements: any[] = [];
  if (rows.income !== undefined) {
    movements.push({
      type: "INCOME",
      amountUSD: rows.income,
      paymentMethod: "CASH_USD",
    });
  }
  if (rows.expense !== undefined) {
    movements.push({
      type: "EXPENSE",
      amountUSD: rows.expense,
      paymentMethod: "CASH_USD",
    });
  }
  tx.cashMovement.findMany.mockResolvedValue(movements);
  tx.salePayment.findMany.mockResolvedValue(
    (rows.salePayments ?? []).map((row) => ({
      paymentMethod: "CASH_USD",
      ...row,
    })),
  );
  tx.purchasePayment.findMany.mockResolvedValue(
    (rows.purchasePayments ?? []).map((row) => ({
      paymentMethod: "CASH_USD",
      ...row,
    })),
  );
};

describe("CashService", () => {
  it("refuses to open a second shift on the same register", async () => {
    const { service, tx } = makeService();
    tx.cashRegister.findFirst.mockResolvedValue({ id: "cr-1" });
    tx.cashShift.findFirst.mockResolvedValue({ id: "sh-open", status: "OPEN" });

    await expect(
      service.openShift({ organizationId: ORG_A, userId: "u-1" }, "cr-1", {
        initialAmountUSD: 50,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("rejects movements on a closed shift", async () => {
    const { service, tx } = makeService();
    tx.cashShift.findFirst.mockResolvedValue({ ...SHIFT, status: "CLOSED" });

    await expect(
      service.addMovement({ organizationId: ORG_A, userId: "u-1" }, "sh-1", {
        type: "EXPENSE",
        amount: 10,
        reason: "Papelería",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("recomputes the expected drawer after a movement", async () => {
    const { service, tx } = makeService();
    tx.cashShift.findFirst.mockResolvedValue(SHIFT);
    queueShiftRows(tx, {
      income: 40,
      expense: 15,
      salePayments: [{ amountUSD: 20 }],
      purchasePayments: [{ amountUSD: 5 }],
    });

    await service.addMovement({ organizationId: ORG_A, userId: "u-1" }, "sh-1", {
      type: "INCOME",
      amount: 40,
      reason: "Retiro parcial",
    });

    // 100 + 40 - 15 + 20 - 5 = 140
    expect(tx.cashShift.update.mock.calls[0][0].data.expectedAmountUSD).toBe(140);
  });

  it("closes the shift with the expected amount and the difference", async () => {
    const { service, tx } = makeService();
    tx.cashShift.findFirst.mockResolvedValue(SHIFT);
    queueShiftRows(tx, {
      income: 30,
      expense: 10,
      salePayments: [{ amountUSD: 150 }],
      purchasePayments: [{ amountUSD: 20 }],
    });

    const closed = await service.closeShift(
      { organizationId: ORG_A, userId: "u-9" },
      "sh-1",
      { actualAmountUSD: 245 },
    );

    // 100 + 30 - 10 + 150 - 20 = 250; counted 245 → difference -5
    expect(closed.expectedAmountUSD).toBe(250);
    expect(closed.actualAmountUSD).toBe(245);
    expect(closed.differenceUSD).toBe(-5);
    expect(closed.status).toBe("CLOSED");
    expect(closed.closedById).toBe("u-9");
  });

  it("separates cash from digital methods in the shift drawer", async () => {
    const { service, prisma } = makeService();
    prisma.cashShift.findFirst.mockResolvedValue(SHIFT);
    queueShiftRows(prisma, {
      salePayments: [
        { amountUSD: 100, paymentMethod: "CASH_USD" },
        { amountUSD: 50, paymentMethod: "ZELLE" },
        { amountUSD: 25, paymentMethod: "CASH_VES" },
      ],
      purchasePayments: [{ amountUSD: 20, paymentMethod: "TRANSFER" }],
    });

    const shift = await service.getShift({ organizationId: ORG_A }, "sh-1");

    // cash: 100 opening + 100 + 25 = 225; digital: 50 Zelle − 20 transfer = 30
    expect(shift.expectedAmountUSD).toBe(225);
    expect(shift.expectedDigitalUSD).toBe(30);
    expect(shift.digitalBreakdown.byMethod).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ paymentMethod: "ZELLE", netUSD: 50 }),
        expect.objectContaining({ paymentMethod: "TRANSFER", netUSD: -20 }),
      ]),
    );
  });

  it("records a movement without a shift when shift control is off", async () => {
    const { service, prisma, tx, exchangeService } = makeService({
      cash: { shiftControl: false },
    });
    tx.cashMovement.create.mockImplementation(async (args: any) =>
      Promise.resolve({ id: "mv-1", ...args.data }),
    );

    const movement = await service.recordMovement(
      { organizationId: ORG_A, userId: "u-1" },
      {
        type: "EXPENSE",
        amount: 800,
        currency: "VES",
        paymentMethod: "CASH_VES",
        reason: "Luz",
      },
    );

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(tx.cashMovement.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        cashShiftId: null,
        organizationId: ORG_A,
        currency: "VES",
        paymentMethod: "CASH_VES",
        amountUSD: 1,
        amountVES: 800,
        rateBcv: 800,
      }),
    );
    expect(exchangeService.resolveRatesAt).toHaveBeenCalledWith(
      ORG_A,
      expect.any(Date),
    );
    expect(movement.id).toBe("mv-1");
  });

  it("refuses a movement without an open shift when shift control is on", async () => {
    const { service, tx } = makeService();
    tx.cashShift.findFirst.mockResolvedValue(null);

    await expect(
      service.recordMovement(
        { organizationId: ORG_A, userId: "u-1" },
        { type: "EXPENSE", amount: 10, reason: "Papelería" },
      ),
    ).rejects.toThrow(/Abre un turno/);
  });

  it("raises NotFound when the shift belongs to another tenant", async () => {
    const { service, tx } = makeService();
    tx.cashShift.findFirst.mockResolvedValue(null);

    await expect(
      service.getShift({ organizationId: ORG_A }, "sh-x"),
    ).rejects.toThrow(NotFoundException);
  });

  describe("getDailySummary (S2 — cuadre sin turnos)", () => {
    const makeDailyService = () => {
      const ctx = makeService();
      ctx.tx.salePayment.findMany.mockResolvedValue([
        { paymentMethod: "CASH_USD", currency: "USD", amountUSD: "10.00" },
        { paymentMethod: "CASH_USD", currency: "USD", amountUSD: "5.00" },
        { paymentMethod: "PAGO_MOVIL", currency: "VES", amountUSD: "2.50" },
      ]);
      ctx.tx.purchasePayment.findMany.mockResolvedValue([
        { amountUSD: "3.00" },
      ]);
      ctx.tx.cashMovement.aggregate
        .mockResolvedValueOnce({ _sum: { amountUSD: "7.00" } })
        .mockResolvedValueOnce({ _sum: { amountUSD: "2.00" } });
      return ctx;
    };

    it("collects, pays and nets the money of the day without shifts", async () => {
      const { service } = makeDailyService();

      const daily = await service.getDailySummary(
        { organizationId: ORG_A },
        { date: "2026-10-30" },
      );

      expect(daily.collectedUSD).toBe(17.5);
      expect(daily.paidToSuppliersUSD).toBe(3);
      expect(daily.movementsIncomeUSD).toBe(7);
      expect(daily.movementsExpenseUSD).toBe(2);
      expect(daily.netUSD).toBe(19.5); // 17.5 + 7 - 2 - 3
      expect(daily.from).toBe("2026-10-30T00:00:00.000Z");
      expect(daily.to).toBe("2026-10-31T00:00:00.000Z");
    });

    it("groups the collections by payment method", async () => {
      const { service } = makeDailyService();

      const daily = await service.getDailySummary(
        { organizationId: ORG_A },
        { date: "2026-10-30" },
      );

      expect(daily.collectedByMethod).toEqual([
        { paymentMethod: "CASH_USD", count: 2, amountUSD: 15 },
        { paymentMethod: "PAGO_MOVIL", count: 1, amountUSD: 2.5 },
      ]);
    });

    it("rejects a malformed date", async () => {
      const { service } = makeService();

      await expect(
        service.getDailySummary({ organizationId: ORG_A }, { date: "ayer" }),
      ).rejects.toThrow(/YYYY-MM-DD/);
    });

    it("rejects an inverted range", async () => {
      const { service } = makeService();

      await expect(
        service.getDailySummary(
          { organizationId: ORG_A },
          { from: "2026-10-31T00:00:00.000Z", to: "2026-10-30T00:00:00.000Z" },
        ),
      ).rejects.toThrow(/posterior/);
    });
  });

  it("scopes a register list to the organization", async () => {
    const { service, tx } = makeService();

    await service.listRegisters({ organizationId: ORG_A });

    expect(tx.cashRegister.findMany.mock.calls[0][0].where).toEqual({
      organizationId: ORG_A,
    });
  });
});
