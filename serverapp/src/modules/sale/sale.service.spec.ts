import { BadRequestException, ConflictException } from "@nestjs/common";
import { SaleService } from "./sale.service";

const ORG_A = "org-a";
const ORG_UUID = "11111111-1111-4111-8111-111111111111";
const ACTOR_UUID = "22222222-2222-4222-8222-222222222222";

const RATES = { rateBcv: 795, rateUsdt: 938 };

const makeTx = () => ({
  sale: {
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue({ id: "s-1" }),
    count: jest.fn().mockResolvedValue(0),
    aggregate: jest.fn().mockResolvedValue({
      _sum: { totalUSD: 0, totalVES: 0, totalUSDT: 0 },
      _count: { id: 0 },
    }),
    create: jest.fn((args: any) =>
      Promise.resolve({ id: "s-1", saleNumber: "VTA-00001", ...args.data }),
    ),
    update: jest.fn((args: any) =>
      Promise.resolve({ id: args.where.id, ...args.data }),
    ),
  },
  saleItem: {
    create: jest.fn((args: any) => Promise.resolve({ id: "i-1", ...args.data })),
  },
  salePayment: {
    create: jest.fn((args: any) => Promise.resolve({ id: "p-1", ...args.data })),
    findMany: jest.fn().mockResolvedValue([]),
    aggregate: jest.fn().mockResolvedValue({ _sum: { amountUSD: 0 } }),
    groupBy: jest.fn().mockResolvedValue([]),
  },
  product: {
    findFirst: jest.fn().mockResolvedValue(null),
    update: jest.fn(),
  },
  productPresentation: {
    findFirst: jest.fn().mockResolvedValue(null),
    update: jest.fn(),
  },
  organization: {
    findFirst: jest.fn().mockResolvedValue(null),
  },
  productLot: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((args: any) => Promise.resolve({ id: "lot-1", ...args.data })),
    update: jest.fn((args: any) =>
      Promise.resolve({ id: args.where.id, ...args.data }),
    ),
  },
  stockMovement: {
    create: jest.fn((args: any) => Promise.resolve({ id: "m-1", ...args.data })),
  },
  productComponent: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  client: {
    update: jest.fn(),
    findFirst: jest
      .fn()
      .mockResolvedValue({ id: "c-1", creditLimitUSD: "0" }),
  },
  saleReturn: {
    updateMany: jest.fn(),
    aggregate: jest.fn().mockResolvedValue({ _sum: { totalUSD: 0 } }),
  },
  order: { updateMany: jest.fn() },
});

const makeService = () => {
  const tx = makeTx();
  const prisma = {
    ...tx,
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const exchangeService = {
    resolveRates: jest.fn().mockResolvedValue(RATES),
    // Collections use the rate of the day the abono happened.
    resolveRatesAt: jest.fn().mockResolvedValue(RATES),
  };
  const sequenceService = {
    nextFormatted: jest.fn().mockResolvedValue("VTA-00001"),
  };
  const emitter = { emit: jest.fn() };
  const tenantSettings = {
    get: jest.fn().mockResolvedValue({ cash: { shiftControl: true } }),
  };
  const service = new SaleService(
    prisma as any,
    exchangeService as any,
    sequenceService as any,
    tenantSettings as any,
    emitter as any,
  );
  return {
    service,
    prisma,
    tx,
    exchangeService,
    sequenceService,
    emitter,
    tenantSettings,
  };
};

const productOnShelf = (stock: number, overrides: any = {}) => ({
  id: "prod-1",
  name: "Arroz 1kg",
  isService: false,
  salePriceUSD: "2.00",
  stock: String(stock),
  status: "ACTIVE",
  ...overrides,
});

describe("SaleService", () => {
  describe("create", () => {
    it("freezes the BCV/USDT snapshot on the document", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      const sale = await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 2,
              unitPriceUSD: 2,
            },
          ],
          payments: [],
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        rateBcv: 795,
        rateUsdt: 938,
      });
      expect(sale).toBeTruthy();
    });

    it("converts the totals into the three currencies", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 10,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      // 10 x 2 USD = 20 USD → 20 x 795 = 15900 VES → 15900 / 938 USDT
      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 20,
        totalUSD: 20,
        totalVES: 15900,
        totalUSDT: 16.95,
      });
    });

    it("deducts stock and records the kardex row", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 3,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        type: "SALE",
        quantity: 3,
        previousStock: 50,
        newStock: 47,
        reference: "VTA-00001",
      });
      expect(tx.product.update.mock.calls[0][0].data.stock).toBe(47);
    });

    it("acepta una cantidad fraccionaria aunque el producto no controle rollos", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(10));

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Cable 2x14",
              quantity: 1.5,
              unitPriceUSD: 4,
            },
          ],
        },
      );

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        quantity: 1.5,
        previousStock: 10,
        newStock: 8.5,
      });
      expect(tx.saleItem.create.mock.calls[0][0].data).toMatchObject({
        quantity: 1.5,
        lotId: null,
      });
    });

    it("aplica el precio de mayoreo cuando la cantidad llega al mínimo", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: true });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "3.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 12,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      // 12 × 3.00 (mayoreo), no 12 × 2.00 (el precio que mandó el cliente).
      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 36,
        totalUSD: 36,
      });
    });

    it("cobra al detal por debajo del mínimo de mayoreo", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: true });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "3.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 11,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 22,
      });
    });

    it("ignora el mayoreo si el cliente no está marcado como mayorista", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: false });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "3.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 12,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 24,
      });
    });

    it("no repricea la importación histórica aunque el cliente sea mayorista", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: true });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "3.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 12,
              unitPriceUSD: 2,
            },
          ],
        },
        { skipStock: true },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 24,
      });
    });

    it("no repricea una venta que llega con el precio cerrado (pedido online)", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: true });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "3.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 12,
              unitPriceUSD: 2,
            },
          ],
        },
        { skipWholesale: true },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 24,
      });
    });

    it("un precio de mayoreo en cero no deja la venta en cero", async () => {
      const { service, tx } = makeService();
      tx.organization.findFirst.mockResolvedValue({ isWholesaler: true });
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(100, {
          name: "Arroz 1kg",
          wholesalePriceUSD: "0.00",
          wholesaleMinQuantity: "12.00",
        }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 12,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 24,
      });
    });

    it("vende 1.5 m de tela y descuenta el rollo elegido", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(10, { name: "Tela lino", tracksLots: true }),
      );

      let remaining = 10;
      tx.productLot.count.mockResolvedValue(1);
      tx.productLot.findMany.mockImplementation(async () => [
        { id: "lot-1", remainingQuantity: String(remaining) },
      ]);
      tx.productLot.findFirst.mockImplementation(async () => ({
        id: "lot-1",
        remainingQuantity: String(remaining),
      }));
      tx.productLot.update.mockImplementation(async ({ where, data }: any) => {
        remaining = Number(data.remainingQuantity);
        return { id: where.id, ...data };
      });

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Tela lino",
              quantity: 1.5,
              unitPriceUSD: 4,
              lotId: "lot-1",
            },
          ],
        },
      );

      expect(tx.saleItem.create.mock.calls[0][0].data).toMatchObject({
        quantity: 1.5,
        lotId: "lot-1",
      });
      expect(tx.productLot.update.mock.calls[0][0]).toMatchObject({
        where: { id: "lot-1" },
        data: { remainingQuantity: 8.5 },
      });
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        lotId: "lot-1",
        quantity: 1.5,
        previousStock: 10,
        newStock: 8.5,
      });
      expect(tx.product.update.mock.calls[0][0].data.stock).toBe(8.5);
    });

    it("books the presentation stock in the kardex with its own row", async () => {
      const { service, tx } = makeService();
      tx.productPresentation.findFirst.mockResolvedValue({
        id: "pres-1",
        productId: "prod-1",
        name: "Bolsa 100 g",
        stock: "10.00",
        salePriceUSD: null,
      });

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              presentationId: "pres-1",
              productName: "Bolsa 100 g",
              quantity: 2,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.stockMovement.create).toHaveBeenCalledTimes(1);
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        productId: "prod-1",
        presentationId: "pres-1",
        type: "SALE",
        quantity: 2,
        previousStock: 10,
        newStock: 8,
        reference: "VTA-00001",
        notes: "Venta de presentación Bolsa 100 g",
      });
      expect(tx.productPresentation.update.mock.calls[0][0].data.stock).toBe(8);
      // The product bulk never moves on a presentation sale.
      expect(tx.product.update).not.toHaveBeenCalled();
    });

    it("forces the presentation price when it has its own", async () => {
      const { service, tx } = makeService();
      tx.productPresentation.findFirst.mockResolvedValue({
        id: "pres-1",
        productId: "prod-1",
        name: "Bolsa 100 g",
        stock: "10.00",
        salePriceUSD: "3.50",
      });

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              presentationId: "pres-1",
              productName: "Bolsa 100 g",
              quantity: 2,
              // The client lies: the backend authority overrides it.
              unitPriceUSD: 99,
            },
          ],
        },
      );

      expect(tx.saleItem.create.mock.calls[0][0].data.unitPriceUSD).toBe(3.5);
      expect(tx.sale.create.mock.calls[0][0].data.subtotalUSD).toBe(7);
    });

    it("keeps the client price when the presentation inherits it", async () => {
      const { service, tx } = makeService();
      tx.productPresentation.findFirst.mockResolvedValue({
        id: "pres-1",
        productId: "prod-1",
        name: "Bolsa 100 g",
        stock: "10.00",
        salePriceUSD: null,
      });

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              presentationId: "pres-1",
              productName: "Bolsa 100 g",
              quantity: 1,
              unitPriceUSD: 2.25,
            },
          ],
        },
      );

      expect(tx.saleItem.create.mock.calls[0][0].data.unitPriceUSD).toBe(2.25);
    });

    it("refuses to sell more than the available stock", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(2));

      await expect(
        service.create(
          { organizationId: ORG_A },
          {
            items: [
              {
                productId: "prod-1",
                productName: "Arroz 1kg",
                quantity: 5,
                unitPriceUSD: 2,
              },
            ],
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("never checks stock for services", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(0, { isService: true, name: "Consulta" }),
      );

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Consulta",
              quantity: 1,
              unitPriceUSD: 20,
            },
          ],
        },
      );

      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it("marks the sale as PAID when the payment covers the total", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 5,
              unitPriceUSD: 2,
            },
          ],
          payments: [{ amountOriginal: 10, currency: "USD", paymentMethod: "CASH_USD" }],
        },
      );

      expect(tx.salePayment.create.mock.calls[0][0].data).toMatchObject({
        amountUSD: 10,
        amountVES: 7950,
        amountOriginal: 10,
        currency: "USD",
        paymentMethod: "CASH_USD",
      });
      expect(tx.sale.update.mock.calls[0][0].data.paymentStatus).toBe("PAID");
    });

    it("leaves the sale UNPAID when nothing was collected", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 5,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.sale.update.mock.calls[0][0].data.paymentStatus).toBe("UNPAID");
    });

    it("numbers the sale per tenant", async () => {
      const { service, sequenceService, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 1,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(sequenceService.nextFormatted).toHaveBeenCalledWith(
        "SALE",
        ORG_A,
        "VTA",
        5,
        expect.anything(),
      );
    });

    it("stores an explicit saleNumber verbatim and skips the sequence", async () => {
      const { service, sequenceService, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A },
        {
          saleNumber: "V-2024-001",
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 1,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.saleNumber).toBe(
        "V-2024-001",
      );
      expect(sequenceService.nextFormatted).not.toHaveBeenCalled();
    });

    it("keeps the generated VTA number when saleNumber is omitted", async () => {
      const { service, sequenceService, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 1,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(sequenceService.nextFormatted).toHaveBeenCalledWith(
        "SALE",
        ORG_A,
        "VTA",
        5,
        expect.anything(),
      );
      expect(tx.sale.create.mock.calls[0][0].data.saleNumber).toBe("VTA-00001");
    });
  });

  describe("credit due date (S3)", () => {
    const item = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 1,
        unitPriceUSD: 2,
      },
    ];

    it("computes a QUINCENAL due date from the sale's issueDate, not from today", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      // Local noon so the round-trip through ISO keeps the same local date.
      const issueDate = new Date(2026, 0, 10, 12, 0, 0); // 10 ene 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: issueDate.toISOString(),
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toEqual(
        new Date(2026, 0, 25, 12, 0, 0), // issueDate + 15 días
      );
    });

    it("computes an EVERY_N_DAYS due date from the issueDate", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      const issueDate = new Date(2026, 0, 10, 12, 0, 0); // 10 ene 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: issueDate.toISOString(),
          clientId: "c-1",
          creditCadence: "EVERY_N_DAYS",
          creditEveryNDays: 30,
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toEqual(
        new Date(2026, 1, 9, 12, 0, 0), // issueDate + 30 días
      );
    });

    it("keeps an explicit dueDate even when a cadence is present", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      const explicit = new Date(2026, 4, 1, 9, 0, 0); // 1 may 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: new Date(2026, 0, 10, 12, 0, 0).toISOString(),
          dueDate: explicit.toISOString(),
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      const data = tx.sale.create.mock.calls[0][0].data;
      expect(data.dueDate).toEqual(explicit);
      expect(data.creditTerms).toContain('"cadence":"QUINCENAL"');
    });

    it("leaves FREE sales without a due date", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: new Date(2026, 0, 10, 12, 0, 0).toISOString(),
          clientId: "c-1",
          creditCadence: "FREE",
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toBeNull();
    });

    it("falls back to today when the issueDate cannot be parsed", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: "not-a-date",
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      const dueDate = tx.sale.create.mock.calls[0][0].data.dueDate as Date;
      expect(Number.isNaN(dueDate.getTime())).toBe(false);
      const daysAhead =
        (dueDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
      expect(daysAhead).toBeGreaterThan(14);
      expect(daysAhead).toBeLessThan(16);
    });
  });

  describe("credit due date (S3)", () => {
    const item = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 1,
        unitPriceUSD: 2,
      },
    ];

    it("computes a QUINCENAL due date from the sale's issueDate, not from today", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      // Local noon so the round-trip through ISO keeps the same local date.
      const issueDate = new Date(2026, 0, 10, 12, 0, 0); // 10 ene 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: issueDate.toISOString(),
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toEqual(
        new Date(2026, 0, 25, 12, 0, 0), // issueDate + 15 días
      );
    });

    it("computes an EVERY_N_DAYS due date from the issueDate", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      const issueDate = new Date(2026, 0, 10, 12, 0, 0); // 10 ene 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: issueDate.toISOString(),
          clientId: "c-1",
          creditCadence: "EVERY_N_DAYS",
          creditEveryNDays: 30,
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toEqual(
        new Date(2026, 1, 9, 12, 0, 0), // issueDate + 30 días
      );
    });

    it("keeps an explicit dueDate even when a cadence is present", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      const explicit = new Date(2026, 4, 1, 9, 0, 0); // 1 may 2026

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: new Date(2026, 0, 10, 12, 0, 0).toISOString(),
          dueDate: explicit.toISOString(),
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      const data = tx.sale.create.mock.calls[0][0].data;
      expect(data.dueDate).toEqual(explicit);
      expect(data.creditTerms).toContain('"cadence":"QUINCENAL"');
    });

    it("leaves FREE sales without a due date", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: new Date(2026, 0, 10, 12, 0, 0).toISOString(),
          clientId: "c-1",
          creditCadence: "FREE",
          items: item,
        },
      );

      expect(tx.sale.create.mock.calls[0][0].data.dueDate).toBeNull();
    });

    it("falls back to today when the issueDate cannot be parsed", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          issueDate: "not-a-date",
          clientId: "c-1",
          creditCadence: "QUINCENAL",
          items: item,
        },
      );

      const dueDate = tx.sale.create.mock.calls[0][0].data.dueDate as Date;
      expect(Number.isNaN(dueDate.getTime())).toBe(false);
      const daysAhead =
        (dueDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
      expect(daysAhead).toBeGreaterThan(14);
      expect(daysAhead).toBeLessThan(16);
    });
  });

  describe("cash shift gate (S2)", () => {
    const item = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 1,
        unitPriceUSD: 2,
      },
    ];

    it("refuses a sale tied to a shift when the tenant disabled shift control", async () => {
      const { service, tenantSettings } = makeService();
      tenantSettings.get.mockResolvedValue({ cash: { shiftControl: false } });

      await expect(
        service.create(
          { organizationId: ORG_A },
          { cashShiftId: "shift-1", items: item },
        ),
      ).rejects.toThrow(/control de caja está desactivado/);
    });

    it("accepts the same sale when shift control is on", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      const sale = await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          cashShiftId: "shift-1",
          items: item,
          payments: [
            { amountOriginal: 2, currency: "USD", paymentMethod: "CASH_USD" },
          ],
        },
      );

      expect(sale).toBeTruthy();
      // The shift association lives on the collection, not on the document
      // (Sale has no cashShiftId column).
      expect(tx.salePayment.create.mock.calls[0][0].data.cashShiftId).toBe(
        "shift-1",
      );
    });

    it("does not consult the setting at all when no shift is sent", async () => {
      const { service, tx, tenantSettings } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create({ organizationId: ORG_A }, { items: item });

      expect(tenantSettings.get).not.toHaveBeenCalled();
    });
  });

  describe("activity telemetry (S11)", () => {
    it("emits erp.sale.created for the admin history", async () => {
      const { service, tx, emitter } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      // The telemetry envelope validates UUID-shaped ids, so the fixture uses
      // real ones: `actorId` and `orgId` are stored as foreign keys.
      await service.create(
        {
          organizationId: ORG_UUID,
          createdById: ACTOR_UUID,
        },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 2,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(emitter.emit).toHaveBeenCalledWith(
        "erp.sale.created",
        expect.objectContaining({
          eventName: "erp.sale.created",
          actorId: ACTOR_UUID,
          orgId: ORG_UUID,
          source: "api",
          payload: expect.objectContaining({
            saleNumber: "VTA-00001",
            totalUSD: 4,
          }),
        }),
      );
    });

    it("stays silent when the caller has no actor (public submission)", async () => {
      const { service, tx, emitter } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await service.create(
        { organizationId: ORG_UUID },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Arroz 1kg",
              quantity: 1,
              unitPriceUSD: 2,
            },
          ],
        },
      );

      expect(emitter.emit).not.toHaveBeenCalled();
    });
  });

  describe("accrual report (S7)", () => {
    it("counts a January sale as January even when it was collected in May", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([
          { issueDate: new Date("2026-01-15T12:00:00Z"), totalUSD: "100.00", paymentStatus: "PAID" },
        ])
        .mockResolvedValueOnce([
          {
            id: "s-1",
            saleNumber: "VTA-00001",
            issueDate: new Date("2026-01-15T12:00:00Z"),
            dueDate: null,
            totalUSD: "100.00",
            client: null,
          },
        ]);
      prisma.salePayment.findMany.mockResolvedValue([
        {
          paidAt: new Date("2026-05-10T12:00:00Z"),
          amountUSD: "100.00",
          saleId: "s-1",
        },
      ]);
      prisma.sale.aggregate.mockResolvedValue({
        _sum: { totalUSD: "100.00", totalVES: "79500.00", totalUSDT: "106.61" },
        _count: { id: 1 },
      });

      const report = await service.getReport(
        { organizationId: ORG_A },
        { from: "2026-01-01", to: "2026-12-31" },
      );

      expect(report.accrualByMonth).toEqual([
        { month: "2026-01", totalUSD: 100, count: 1 },
      ]);
      expect(report.collectionsByMonth).toEqual([
        { month: "2026-05", totalUSD: 100, count: 1 },
      ]);
      expect(report.issued).toMatchObject({
        count: 1,
        totalUSD: 100,
        totalVES: 79500,
        totalUSDT: 106.61,
      });
    });

    it("buckets overdue invoices into the AR aging", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([]) // accrued
        .mockResolvedValueOnce([
          {
            id: "old",
            saleNumber: "VTA-00009",
            issueDate: new Date("2025-01-01T00:00:00Z"),
            dueDate: new Date("2025-02-01T00:00:00Z"),
            totalUSD: "80.00",
            client: { id: "c-1", name: "Acme" },
          },
        ]);

      const report = await service.getReport({ organizationId: ORG_A }, {});

      expect(report.aging.over60).toBe(80);
      expect(report.openItems[0]).toMatchObject({
        saleNumber: "VTA-00009",
        daysOverdue: expect.any(Number),
      });
    });

    it("contributes only the remaining balance of a partially paid sale", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([]) // accrued
        .mockResolvedValueOnce([
          {
            id: "partial",
            saleNumber: "VTA-00010",
            issueDate: new Date("2025-01-01T00:00:00Z"),
            dueDate: new Date("2020-01-01T00:00:00Z"),
            totalUSD: "100.00",
            client: { id: "c-1", name: "Acme" },
          },
        ]);
      prisma.sale.count.mockResolvedValue(1);
      prisma.salePayment.groupBy.mockResolvedValue([
        { saleId: "partial", _sum: { amountUSD: "30.00" } },
      ]);

      const report = await service.getReport({ organizationId: ORG_A }, {});

      // $100 invoiced − $30 collected = $70 still owed.
      expect(report.aging.over60).toBe(70);
      expect(report.openItems[0]).toMatchObject({
        totalUSD: 100,
        balanceUSD: 70,
        isOpen: false,
      });
    });

    it("books a sale without a due date as an open account, never overdue", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([]) // accrued
        .mockResolvedValueOnce([
          {
            id: "no-due",
            saleNumber: "VTA-00011",
            issueDate: new Date("2020-01-01T00:00:00Z"),
            dueDate: null,
            totalUSD: "50.00",
            client: null,
          },
        ]);
      prisma.sale.count.mockResolvedValue(1);

      const report = await service.getReport({ organizationId: ORG_A }, {});

      expect(report.aging.open).toBe(50);
      expect(report.aging.current).toBe(0);
      expect(report.aging.days1_30).toBe(0);
      expect(report.aging.days31_60).toBe(0);
      expect(report.aging.over60).toBe(0);
      expect(report.openItems[0]).toMatchObject({
        balanceUSD: 50,
        daysOverdue: 0,
        isOpen: true,
      });
    });

    it("reports truncated=true only when the open count exceeds the cap", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([]) // accrued
        .mockResolvedValueOnce([
          {
            id: "only-one-returned",
            saleNumber: "VTA-00012",
            issueDate: new Date("2025-01-01T00:00:00Z"),
            dueDate: new Date("2020-01-01T00:00:00Z"),
            totalUSD: "10.00",
            client: null,
          },
        ]);
      prisma.sale.count.mockResolvedValue(1001);

      const report = await service.getReport({ organizationId: ORG_A }, {});

      // The list query is capped at the documented constant.
      expect(prisma.sale.findMany.mock.calls[1][0].take).toBe(1000);
      expect(report.openItemsTotal).toBe(1001);
      expect(report.truncated).toBe(true);
    });

    it("reports truncated=false when every open sale fits under the cap", async () => {
      const { service, prisma } = makeService();

      prisma.sale.findMany
        .mockResolvedValueOnce([]) // accrued
        .mockResolvedValueOnce([
          {
            id: "fits",
            saleNumber: "VTA-00013",
            issueDate: new Date("2025-01-01T00:00:00Z"),
            dueDate: new Date("2020-01-01T00:00:00Z"),
            totalUSD: "10.00",
            client: null,
          },
        ]);
      prisma.sale.count.mockResolvedValue(1);

      const report = await service.getReport({ organizationId: ORG_A }, {});

      expect(report.openItemsTotal).toBe(1);
      expect(report.truncated).toBe(false);
    });
  });

  describe("credit limit (server-side)", () => {
    const item = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 10,
        unitPriceUSD: 2,
      },
    ];

    it("refuses a credit sale that exceeds the client's limit", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      tx.client.findFirst.mockResolvedValue({ id: "c-1", creditLimitUSD: "50" });
      tx.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "40.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [],
          returns: [],
        },
      ]);

      await expect(
        service.create(
          { organizationId: ORG_A, createdById: "u-1" },
          { clientId: "c-1", creditCadence: "QUINCENAL", items: item },
        ),
      ).rejects.toThrow(/límite/);

      expect(tx.sale.create).not.toHaveBeenCalled();
    });

    it("allows a credit sale within the available limit", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      tx.client.findFirst.mockResolvedValue({ id: "c-1", creditLimitUSD: "50" });
      tx.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "20.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [],
          returns: [],
        },
      ]);

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        { clientId: "c-1", creditCadence: "QUINCENAL", items: item },
      );

      expect(tx.sale.create).toHaveBeenCalled();
    });

    it("does not validate a credit sale when the limit is 0 (not configured)", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      tx.client.findFirst.mockResolvedValue({ id: "c-1", creditLimitUSD: "0" });

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        { clientId: "c-1", creditCadence: "QUINCENAL", items: item },
      );

      expect(tx.sale.create).toHaveBeenCalled();
    });
  });

  describe("applyClientPayment (atomic FIFO)", () => {
    const openSale = (overrides: any = {}) => ({
      id: "s-1",
      saleNumber: "VTA-00001",
      totalUSD: "50.00",
      waivedUSD: "0",
      casheaFinancedUSD: null,
      issueDate: new Date("2026-01-01T12:00:00Z"),
      payments: [],
      returns: [],
      ...overrides,
    });

    it("distributes one deposit FIFO across open sales and updates the client balance once", async () => {
      const { service, tx } = makeService();
      tx.client.findFirst.mockResolvedValue({ id: "c-1", name: "Acme" });
      tx.sale.findMany.mockResolvedValue([
        openSale({
          id: "s-1",
          saleNumber: "VTA-00001",
          payments: [{ amountUSD: "20.00", paymentMethod: "CASH_USD" }],
        }),
        openSale({
          id: "s-2",
          saleNumber: "VTA-00002",
          totalUSD: "40.00",
          issueDate: new Date("2026-01-02T12:00:00Z"),
        }),
      ]);
      tx.salePayment.create.mockImplementation(async (args: any) =>
        Promise.resolve({ id: `p-${args.data.saleId}`, ...args.data }),
      );

      const result = await service.applyClientPayment(
        { organizationId: ORG_A, createdById: "u-1" },
        "c-1",
        {
          amountOriginal: 40,
          currency: "USD",
          paymentMethod: "CASH_USD",
          paidAt: "2026-02-01T12:00:00.000Z",
        },
      );

      expect(tx.salePayment.create.mock.calls.map((c) => c[0].data)).toEqual([
        expect.objectContaining({
          saleId: "s-1",
          amountUSD: 30,
          paymentMethod: "CASH_USD",
        }),
        expect.objectContaining({
          saleId: "s-2",
          amountUSD: 10,
          paymentMethod: "CASH_USD",
        }),
      ]);
      expect(tx.sale.update.mock.calls.map((c) => c[0])).toEqual([
        { where: { id: "s-1" }, data: { paymentStatus: "PAID" } },
        { where: { id: "s-2" }, data: { paymentStatus: "PARTIAL" } },
      ]);
      expect(tx.client.update).toHaveBeenCalledWith({
        where: { id: "c-1" },
        data: { currentBalanceUSD: { increment: -40 } },
      });
      expect(result.appliedUSD).toBe(40);
      expect(result.remainingOpenUSD).toBe(30);
      expect(result.payments).toHaveLength(2);
    });

    it("rejects a deposit larger than the client's total open balance before writing anything", async () => {
      const { service, tx } = makeService();
      tx.client.findFirst.mockResolvedValue({ id: "c-1", name: "Acme" });
      tx.sale.findMany.mockResolvedValue([openSale()]);

      await expect(
        service.applyClientPayment(
          { organizationId: ORG_A, createdById: "u-1" },
          "c-1",
          { amountOriginal: 80, currency: "USD", paymentMethod: "CASH_USD" },
        ),
      ).rejects.toThrow(/supera el saldo total/);

      expect(tx.salePayment.create).not.toHaveBeenCalled();
      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("converts the deposit with the rate of the payment day", async () => {
      const { service, tx, exchangeService } = makeService();
      exchangeService.resolveRatesAt.mockResolvedValue({
        rateBcv: 900,
        rateUsdt: 1000,
      });
      tx.client.findFirst.mockResolvedValue({ id: "c-1", name: "Acme" });
      tx.sale.findMany.mockResolvedValue([openSale()]);

      const result = await service.applyClientPayment(
        { organizationId: ORG_A, createdById: "u-1" },
        "c-1",
        {
          amountOriginal: 9000,
          currency: "VES",
          paymentMethod: "PAGO_MOVIL",
          paidAt: "2026-02-01T12:00:00.000Z",
        },
      );

      expect(exchangeService.resolveRatesAt).toHaveBeenCalledWith(
        ORG_A,
        new Date("2026-02-01T12:00:00.000Z"),
      );
      expect(tx.salePayment.create.mock.calls[0][0].data).toMatchObject({
        amountUSD: 10,
        amountVES: 9000,
        amountOriginal: 9000,
        currency: "VES",
        rateBcv: 900,
      });
      expect(result.appliedUSD).toBe(10);
    });
  });

  describe("addPayment", () => {
    it("recomputes the payment status when a balance is settled", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "100.00",
        rateBcv: "795.0000",
        rateUsdt: "938.0000",
        clientId: "c-1",
        organizationId: ORG_A,
      });
      // Pre-check reads the existing payments; the post-insert read includes
      // the one just created.
      tx.salePayment.findMany
        .mockResolvedValueOnce([{ amountUSD: "40.00" }])
        .mockResolvedValueOnce([
          { amountUSD: "40.00" },
          { amountUSD: "60.00" },
        ]);

      const result = await service.addPayment(
        { organizationId: ORG_A, createdById: "u-1" },
        "s-1",
        { amountOriginal: 60, currency: "USD", paymentMethod: "PAGO_MOVIL" },
      );

      expect(result.paymentStatus).toBe("PAID");
      expect(tx.sale.update.mock.calls[0][0].data.paymentStatus).toBe("PAID");
    });

    it("marks the sale PAID when the payment covers the net total after returns", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00020",
        status: "COMPLETED",
        totalUSD: "16.00",
        waivedUSD: "0",
        rateBcv: "930.0000",
        rateUsdt: "1089.4200",
        clientId: "c-1",
        organizationId: ORG_A,
      });
      tx.saleReturn.aggregate.mockResolvedValue({ _sum: { totalUSD: "6.00" } });
      tx.salePayment.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ amountUSD: "10.00" }]);
      tx.salePayment.create.mockResolvedValue({
        id: "p-1",
        amountUSD: "10.00",
        amountVES: "9300.00",
      });

      const result = await service.addPayment(
        { organizationId: ORG_A, createdById: "u-1" },
        "s-1",
        { amountOriginal: 10, currency: "USD", paymentMethod: "CASH_USD" },
      );

      expect(result.paymentStatus).toBe("PAID");
      expect(tx.sale.update.mock.calls[0][0].data.paymentStatus).toBe("PAID");
    });

    it("reduces the client outstanding balance by what was collected", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "100.00",
        rateBcv: "795.0000",
        rateUsdt: "938.0000",
        clientId: "c-1",
        organizationId: ORG_A,
      });
      tx.salePayment.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ amountUSD: "60.00" }]);
      tx.salePayment.create.mockResolvedValue({
        id: "p-1",
        amountUSD: "60.00",
        amountVES: "47700.00",
      });

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 60,
        currency: "USD",
        paymentMethod: "CASH_USD",
      });

      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: -60 },
      });
    });

    it("uses the method's currency, not the client-sent field", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "1000.00",
        rateBcv: "800.0000",
        rateUsdt: "1000.0000",
        clientId: null,
        organizationId: ORG_A,
      });
      tx.salePayment.findMany.mockResolvedValue([]);
      tx.salePayment.create.mockResolvedValue({ id: "p-1" });

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 795,
        currency: "USD",
        paymentMethod: "PAGO_MOVIL",
      });

      const data = tx.salePayment.create.mock.calls[0][0].data;
      // Pago Móvil is VES: 795 Bs / 795 (rate on the collection day) = $1,
      // regardless of the "USD" the client sent.
      expect(data.currency).toBe("VES");
      expect(data.amountUSD).toBe(1);
    });

    it("rejects an abono larger than what the sale still owes", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "80.00",
        rateBcv: "894.8900",
        rateUsdt: "1016.9700",
        clientId: null,
        organizationId: ORG_A,
      });
      tx.salePayment.findMany.mockResolvedValue([{ amountUSD: "70.00" }]);

      await expect(
        service.addPayment({ organizationId: ORG_A }, "s-1", {
          amountOriginal: 20,
          currency: "USD",
          paymentMethod: "CASH_USD",
        }),
      ).rejects.toThrow(/supera lo que resta/);

      expect(tx.salePayment.create).not.toHaveBeenCalled();
    });
  });

  describe("addItems", () => {
    const saleWithItems = (overrides: any = {}) => ({
      id: "s-1",
      saleNumber: "VTA-00001",
      status: "COMPLETED",
      totalUSD: "10.00",
      subtotalUSD: "10.00",
      discountUSD: "0.00",
      rateBcv: "795.0000",
      rateUsdt: "938.0000",
      clientId: null,
      casheaInitialUSD: null,
      casheaFinancedUSD: null,
      items: [
        {
          productName: "Arroz 1kg",
          quantity: "2.00",
          unitPriceUSD: "5.00",
          discountUSD: "0.00",
          taxRate: "0.00",
        },
      ],
      ...overrides,
    });

    const newItem = {
      productId: "prod-1",
      productName: "Arroz 1kg",
      quantity: 2,
      unitPriceUSD: 5,
    };

    it("appends the line, books SALE stock and recomputes total/status", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(saleWithItems());
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      tx.salePayment.findMany.mockResolvedValue([
        { amountUSD: "10.00", paymentMethod: "CASH_USD" },
      ]);

      await service.addItems({ organizationId: ORG_A }, "s-1", {
        items: [newItem],
      });

      expect(tx.saleItem.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ saleId: "s-1", quantity: 2 }),
        }),
      );
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        type: "SALE",
        quantity: 2,
        previousStock: 50,
        newStock: 48,
        reference: "VTA-00001",
      });
      // $10 existing + $10 appended = $20; the $10 already collected is only
      // a partial payment of the new total.
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({
        subtotalUSD: 20,
        totalUSD: 20,
        totalVES: 15900,
        totalUSDT: 16.95,
        paymentStatus: "PARTIAL",
      });
    });

    it("rejects adding items to a cancelled sale", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(
        saleWithItems({ status: "CANCELLED" }),
      );

      await expect(
        service.addItems({ organizationId: ORG_A }, "s-1", {
          items: [newItem],
        }),
      ).rejects.toThrow(
        new ConflictException(
          "Solo se pueden agregar productos a ventas activas.",
        ),
      );

      expect(tx.saleItem.create).not.toHaveBeenCalled();
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it("rejects a line that exceeds the available stock", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(saleWithItems());
      tx.product.findFirst.mockResolvedValue(productOnShelf(2));

      await expect(
        service.addItems({ organizationId: ORG_A }, "s-1", {
          items: [{ ...newItem, quantity: 5 }],
        }),
      ).rejects.toThrow(/Stock insuficiente/);

      expect(tx.saleItem.create).not.toHaveBeenCalled();
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it("accepts a made-to-order product at zero stock", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(
        saleWithItems({ totalUSD: "0.00", subtotalUSD: "0.00", items: [] }),
      );
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(0, { name: "Torta a pedido", madeToOrder: true }),
      );

      await service.addItems({ organizationId: ORG_A }, "s-1", {
        items: [
          {
            productId: "prod-1",
            productName: "Torta a pedido",
            quantity: 1,
            unitPriceUSD: 20,
          },
        ],
      });

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        type: "SALE",
        quantity: 1,
        previousStock: 0,
        newStock: -1,
      });
    });

    it("charges the client only the delta in the outstanding amount", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(
        saleWithItems({ clientId: "c-1" }),
      );
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));
      tx.salePayment.findMany.mockResolvedValue([
        { amountUSD: "4.00", paymentMethod: "CASH_USD" },
      ]);

      await service.addItems({ organizationId: ORG_A }, "s-1", {
        items: [newItem],
      });

      // Before: $10 − $4 = $6 owed. After: $20 − $4 = $16 owed. Delta = $10.
      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: 10 },
      });
    });
  });

  describe("cancel", () => {
    it("returns the stock and keeps the collections", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "20.00",
        clientId: null,
        organizationId: ORG_A,
        items: [
          {
            productId: "prod-1",
            productName: "Arroz 1kg",
            quantity: "3.00",
          },
        ],
      });
      tx.salePayment.aggregate.mockResolvedValue({ _sum: { amountUSD: "5.00" } });
      tx.product.findFirst.mockResolvedValue(productOnShelf(47));

      await service.cancel({ organizationId: ORG_A, createdById: "u-1" }, "s-1", "motivo de prueba");

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        type: "RETURN",
        quantity: 3,
        previousStock: 47,
        newStock: 50,
        reference: "VTA-00001",
      });
      expect(tx.sale.update.mock.calls[0][0].data.status).toBe("CANCELLED");
    });

    it("restores the presentation stock through the kardex", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        totalUSD: "7.00",
        clientId: null,
        organizationId: ORG_A,
        items: [
          {
            productId: "prod-1",
            presentationId: "pres-1",
            productName: "Bolsa 100 g",
            quantity: "2.00",
          },
        ],
      });
      tx.salePayment.aggregate.mockResolvedValue({ _sum: { amountUSD: "0" } });
      tx.productPresentation.findFirst.mockResolvedValue({
        id: "pres-1",
        name: "Bolsa 100 g",
        stock: "8.00",
      });

      await service.cancel({ organizationId: ORG_A, createdById: "u-1" }, "s-1", "motivo de prueba");

      expect(tx.stockMovement.create).toHaveBeenCalledTimes(1);
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        productId: "prod-1",
        presentationId: "pres-1",
        type: "RETURN",
        quantity: 2,
        previousStock: 8,
        newStock: 10,
        reference: "VTA-00001",
        notes: "Anulación de venta (presentación Bolsa 100 g)",
      });
      expect(tx.productPresentation.update.mock.calls[0][0].data.stock).toBe(10);
      expect(tx.product.update).not.toHaveBeenCalled();
    });
  });

  describe("cashea plan", () => {
    const bigItem = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 1,
        unitPriceUSD: 100,
      },
    ];
    const plan = {
      initialUSD: 40,
      installmentCount: 3,
      installmentUSD: 20,
      firstDueDate: new Date(2026, 0, 20, 12, 0, 0).toISOString(),
    };

    const priceyProduct = () => productOnShelf(50, { salePriceUSD: "100.00" });

    it("freezes the plan and finances what the initial does not cover", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        { items: bigItem, cashea: plan },
      );

      const data = tx.sale.create.mock.calls[0][0].data;
      expect(data.casheaInitialUSD).toBe(40);
      expect(data.casheaFinancedUSD).toBe(60);
      expect(data.casheaInstallmentCount).toBe(3);
      expect(data.casheaInstallmentUSD).toBe(20);
      expect(data.casheaFirstDueDate).toEqual(new Date(2026, 0, 20, 12, 0, 0));
    });

    it("never turns the financed part into client debt when the initial was paid", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: bigItem,
          clientId: "c-1",
          cashea: plan,
          payments: [
            { amountOriginal: 40, currency: "USD", paymentMethod: "CASH_USD" },
          ],
        },
      );

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("charges the client only for the part of the initial not collected", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: bigItem,
          clientId: "c-1",
          cashea: plan,
          payments: [
            { amountOriginal: 10, currency: "USD", paymentMethod: "CASH_USD" },
          ],
        },
      );

      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: 30 },
      });
    });

    it("rejects a plan whose initial plus installments do not match the total", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await expect(
        service.create(
          { organizationId: ORG_A, createdById: "u-1" },
          {
            items: bigItem,
            cashea: { ...plan, installmentUSD: 10 },
          },
        ),
      ).rejects.toThrow(
        "Las cuotas de Cashea no cuadran: inicial + cuotas debe dar el total de la venta.",
      );
    });

    it("keeps a CASHEA settlement out of the client balance", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        totalUSD: "100.00",
        status: "COMPLETED",
        clientId: "c-1",
        casheaInitialUSD: "40.00",
        casheaFinancedUSD: "60.00",
      });
      tx.salePayment.findMany.mockResolvedValue([
        { amountUSD: "40.00", paymentMethod: "CASH_USD" },
      ]);

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 20,
        currency: "USD",
        paymentMethod: "CASHEA",
      });

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("caps a client abono at the initial it still owes", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        totalUSD: "100.00",
        status: "COMPLETED",
        clientId: "c-1",
        casheaInitialUSD: "40.00",
        casheaFinancedUSD: "60.00",
      });
      // The initial was already collected in full.
      tx.salePayment.findMany.mockResolvedValue([
        { amountUSD: "40.00", paymentMethod: "CASH_USD" },
      ]);

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 20,
        currency: "USD",
        paymentMethod: "CASH_USD",
      });

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("derives the 14-day schedule and what Cashea already settled", async () => {
      const { service, prisma } = makeService();
      prisma.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        totalUSD: "100.00",
        casheaInitialUSD: "40.00",
        casheaFinancedUSD: "60.00",
        casheaInstallmentCount: 3,
        casheaInstallmentUSD: "20.00",
        casheaFirstDueDate: new Date(2026, 0, 20, 12, 0, 0),
        payments: [{ amountUSD: "20.00" }],
      });

      const result = await service.getCasheaPlan(
        { organizationId: ORG_A },
        "s-1",
      );

      expect(result.cadenceDays).toBe(14);
      expect(result.schedule).toHaveLength(3);
      expect(result.schedule[1].dueDate).toEqual(
        new Date(2026, 1, 3, 12, 0, 0),
      );
      expect(result.receivedUSD).toBe(20);
      expect(result.pendingUSD).toBe(40);
    });

    it("keeps a Cashea sale out of the client receivables report", async () => {
      const { service, prisma } = makeService();
      prisma.sale.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      prisma.salePayment.findMany.mockResolvedValue([]);
      prisma.sale.aggregate.mockResolvedValue({
        _sum: { totalUSD: 0, totalVES: 0, totalUSDT: 0 },
        _count: { id: 0 },
      });
      prisma.sale.count.mockResolvedValue(0);

      await service.getReport({ organizationId: ORG_A }, {});

      const openItemsCall = prisma.sale.findMany.mock.calls[1][0];
      expect(openItemsCall.where.casheaFinancedUSD).toBeNull();
    });

    it("keeps a CASHEA abono out of the client balance on a non-Cashea sale", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        totalUSD: "100.00",
        status: "COMPLETED",
        clientId: "c-1",
        casheaFinancedUSD: null,
      });
      tx.salePayment.findMany.mockResolvedValue([]);

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 30,
        currency: "USD",
        paymentMethod: "CASHEA",
      });

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("does not let a CASHEA payment at creation reduce the client debt", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: bigItem,
          clientId: "c-1",
          payments: [
            { amountOriginal: 30, currency: "USD", paymentMethod: "CASHEA" },
          ],
        },
      );

      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: 100 },
      });
    });

    it("does not turn the financed part into client debt when a Cashea sale is cancelled", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        clientId: "c-1",
        totalUSD: "100.00",
        casheaInitialUSD: "40.00",
        casheaFinancedUSD: "60.00",
        items: [],
      });
      tx.salePayment.aggregate.mockResolvedValue({
        _sum: { amountUSD: "40.00" },
      });

      await service.cancel({ organizationId: ORG_A }, "s-1", "motivo de prueba");

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("rejects a Cashea first due date that cannot be parsed", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(priceyProduct());

      await expect(
        service.create(
          { organizationId: ORG_A, createdById: "u-1" },
          {
            items: bigItem,
            cashea: { ...plan, firstDueDate: "not-a-date" },
          },
        ),
      ).rejects.toThrow("La fecha de la primera cuota de Cashea no es válida.");
    });

    it("still reduces a non-Cashea client debt with a CASH abono", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        totalUSD: "100.00",
        status: "COMPLETED",
        clientId: "c-1",
        casheaFinancedUSD: null,
      });
      tx.salePayment.findMany.mockResolvedValue([]);

      await service.addPayment({ organizationId: ORG_A }, "s-1", {
        amountOriginal: 30,
        currency: "USD",
        paymentMethod: "CASH_USD",
      });

      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: -30 },
      });
    });

    it("cancelling a Cashea sale only restores the unpaid initial", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        clientId: "c-1",
        totalUSD: "100.00",
        casheaInitialUSD: "40.00",
        casheaFinancedUSD: "60.00",
        items: [],
      });
      tx.salePayment.aggregate.mockResolvedValue({
        _sum: { amountUSD: "10.00" },
      });

      await service.cancel({ organizationId: ORG_A }, "s-1", "motivo de prueba");

      expect(tx.salePayment.aggregate.mock.calls[0][0].where).toMatchObject({
        paymentMethod: { not: "CASHEA" },
      });
      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: -30 },
      });
    });

    it("cancelling a normal sale removes what the client still owed", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue({
        id: "s-1",
        saleNumber: "VTA-00001",
        status: "COMPLETED",
        clientId: "c-1",
        totalUSD: "100.00",
        casheaInitialUSD: null,
        casheaFinancedUSD: null,
        items: [],
      });
      tx.salePayment.aggregate.mockResolvedValue({
        _sum: { amountUSD: "40.00" },
      });

      await service.cancel({ organizationId: ORG_A }, "s-1", "motivo de prueba");

      expect(tx.client.update.mock.calls[0][0].data).toEqual({
        currentBalanceUSD: { increment: -60 },
      });
    });
  });

  describe("credit sales require a client", () => {
    const item = [
      {
        productId: "prod-1",
        productName: "Arroz 1kg",
        quantity: 1,
        unitPriceUSD: 2,
      },
    ];

    it("rejects a credit sale with no client", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await expect(
        service.create(
          { organizationId: ORG_A, createdById: "u-1" },
          { creditCadence: "QUINCENAL", items: item },
        ),
      ).rejects.toThrow("Las ventas a crédito requieren un cliente.");
    });

    it("rejects an explicit due date with no client", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      await expect(
        service.create(
          { organizationId: ORG_A, createdById: "u-1" },
          {
            dueDate: new Date(2026, 0, 25, 12, 0, 0).toISOString(),
            items: item,
          },
        ),
      ).rejects.toThrow("Las ventas a crédito requieren un cliente.");
    });

    it("accepts a credit sale when a client is provided", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      const sale = await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        { clientId: "c-1", creditCadence: "QUINCENAL", items: item },
      );

      expect(sale).toBeTruthy();
      expect(tx.sale.create.mock.calls[0][0].data.clientId).toBe("c-1");
    });

    it("still accepts a cash sale without a client", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(productOnShelf(50));

      const sale = await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: item,
          payments: [
            { amountOriginal: 2, currency: "USD", paymentMethod: "CASH_USD" },
          ],
        },
      );

      expect(sale).toBeTruthy();
      expect(tx.sale.create.mock.calls[0][0].data.clientId).toBeNull();
    });
  });

  describe("made-to-order products", () => {
    it("sells a made-to-order product at stock 0 and keeps it ACTIVE", async () => {
      const { service, tx } = makeService();
      tx.product.findFirst.mockResolvedValue(
        productOnShelf(0, { name: "Torta a pedido", madeToOrder: true }),
      );

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              productName: "Torta a pedido",
              quantity: 1,
              unitPriceUSD: 20,
            },
          ],
        },
      );

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        type: "SALE",
        quantity: 1,
        previousStock: 0,
        newStock: -1,
      });
      expect(tx.product.update.mock.calls[0][0].data.stock).toBe(-1);
      // Made-to-order is never flagged OUT_OF_STOCK: it stays sellable.
      expect(tx.product.update.mock.calls[0][0].data.status).toBe("ACTIVE");
    });

    it("sells a made-to-order presentation at stock 0", async () => {
      const { service, tx } = makeService();
      tx.productPresentation.findFirst.mockResolvedValue({
        id: "pres-1",
        productId: "prod-1",
        name: "Torta 1 kg",
        stock: "0.00",
        salePriceUSD: null,
        product: { tracksLots: false, madeToOrder: true },
      });

      await service.create(
        { organizationId: ORG_A, createdById: "u-1" },
        {
          items: [
            {
              productId: "prod-1",
              presentationId: "pres-1",
              productName: "Torta 1 kg",
              quantity: 1,
              unitPriceUSD: 20,
            },
          ],
        },
      );

      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        productId: "prod-1",
        presentationId: "pres-1",
        type: "SALE",
        quantity: 1,
        previousStock: 0,
        newStock: -1,
      });
    });
  });

  describe("updateClient", () => {
    const openSale = (overrides: Record<string, unknown> = {}) => ({
      id: "s-1",
      saleNumber: "VTA-00001",
      organizationId: ORG_A,
      status: "COMPLETED",
      clientId: "client-old",
      totalUSD: "100.00",
      waivedUSD: "0",
      casheaFinancedUSD: null,
      payments: [{ paymentMethod: "CASH", amountUSD: "30.00" }],
      returns: [{ totalUSD: "10.00" }],
      ...overrides,
    });

    it("moves only the outstanding balance and relinks returns", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(openSale());
      tx.client.findFirst.mockResolvedValue({ id: "client-new" });

      const updated = await service.updateClient(
        { organizationId: ORG_A },
        "s-1",
        "client-new",
      );

      expect(updated.clientId).toBe("client-new");
      // 100 total - 30 paid - 10 returned = 60 outstanding moved.
      expect(tx.client.update).toHaveBeenCalledWith({
        where: { id: "client-old" },
        data: { currentBalanceUSD: { increment: -60 } },
      });
      expect(tx.client.update).toHaveBeenCalledWith({
        where: { id: "client-new" },
        data: { currentBalanceUSD: { increment: 60 } },
      });
      expect(tx.saleReturn.updateMany).toHaveBeenCalledWith({
        where: { saleId: "s-1" },
        data: { clientId: "client-new" },
      });
    });

    it("does not create debt when the sale is already settled", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(
        openSale({
          payments: [{ paymentMethod: "CASH", amountUSD: "100.00" }],
          returns: [],
        }),
      );
      tx.client.findFirst.mockResolvedValue({ id: "client-new" });

      await service.updateClient({ organizationId: ORG_A }, "s-1", "client-new");

      expect(tx.client.update).not.toHaveBeenCalled();
    });

    it("rejects a client from another organization", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(openSale());
      tx.client.findFirst.mockResolvedValue(null);

      await expect(
        service.updateClient({ organizationId: ORG_A }, "s-1", "client-x"),
      ).rejects.toThrow("Cliente no encontrado.");
      expect(tx.sale.update).not.toHaveBeenCalled();
    });
  });

  describe("list filters", () => {
    it("filters sales by productId and searches product names in q", async () => {
      const { service, prisma } = makeService();
      prisma.sale.findMany.mockResolvedValue([]);
      prisma.sale.count.mockResolvedValue(0);

      await service.list(
        { organizationId: ORG_A },
        { productId: "prod-1", q: "arroz", page: 1, limit: 10 },
      );

      const findArgs = prisma.sale.findMany.mock.calls[0][0] as any;
      const and = findArgs.where.AND as any[];
      expect(and).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            items: { some: { productId: "prod-1" } },
          }),
          expect.objectContaining({
            OR: expect.arrayContaining([
              { items: { some: { productName: { contains: "arroz", mode: "insensitive" } } } },
            ]),
          }),
        ]),
      );
    });
  });

  describe("list response contract", () => {
    it("decorates each sale with the canonical balance fields", async () => {
      const { service, prisma } = makeService();
      prisma.sale.findMany.mockResolvedValue([
        {
          id: "s-1",
          saleNumber: "VTA-00024",
          totalUSD: "17.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [{ amountUSD: "5.98", paymentMethod: "PAGO_MOVIL" }],
          returns: [{ totalUSD: "5.00" }],
        },
      ]);
      prisma.sale.count.mockResolvedValue(1);

      const page = await service.list(
        { organizationId: ORG_A },
        { page: 1, limit: 10 },
      );

      expect(page.list[0]).toMatchObject({
        totalOriginalUSD: 17,
        returnedUSD: 5,
        netTotalUSD: 12,
        paidUSD: 5.98,
        outstandingUSD: 6.02,
      });
      expect(
        prisma.sale.findMany.mock.calls[0][0].where.AND[0],
      ).toEqual({ organizationId: ORG_A, deletedAt: null });
    });
  });

  describe("cancel reason", () => {
    const saleForCancel = () => ({
      id: "s-1",
      saleNumber: "VTA-00001",
      status: "COMPLETED",
      totalUSD: "10.00",
      clientId: null,
      organizationId: ORG_A,
      items: [],
    });

    it("persists the trimmed reason on the cancelled sale", async () => {
      const { service, tx } = makeService();
      tx.sale.findFirst.mockResolvedValue(saleForCancel());
      tx.salePayment.aggregate.mockResolvedValue({ _sum: { amountUSD: "0" } });

      await service.cancel(
        { organizationId: ORG_A, createdById: "u-1" },
        "s-1",
        "  cliente devolvió el pedido  ",
      );

      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({
        status: "CANCELLED",
        cancelReason: "cliente devolvió el pedido",
      });
    });

    it("rejects an empty reason without touching the sale", async () => {
      const { service, tx } = makeService();

      await expect(
        service.cancel({ organizationId: ORG_A }, "s-1", "   "),
      ).rejects.toThrow("El motivo de anulación es obligatorio.");

      expect(tx.sale.findFirst).not.toHaveBeenCalled();
      expect(tx.sale.update).not.toHaveBeenCalled();
    });
  });
});

describe("SaleService — public invoice link & Excel key", () => {
  it("assigns an opaque publicId on create", async () => {
    const { service, tx } = makeService();
    tx.product.findFirst.mockResolvedValue(productOnShelf(50));

    await service.create(
      { organizationId: ORG_A, createdById: "u-1" },
      {
        items: [
          {
            productId: "prod-1",
            productName: "Arroz 1kg",
            quantity: 1,
            unitPriceUSD: 2,
          },
        ],
      },
    );

    const publicId = tx.sale.create.mock.calls[0][0].data.publicId;
    expect(typeof publicId).toBe("string");
    expect(publicId.length).toBeGreaterThanOrEqual(10);
    expect(publicId).not.toContain(" ");
  });

  it("lazily assigns a publicId to a legacy sale", async () => {
    const { service, tx } = makeService();
    tx.sale.findFirst.mockResolvedValue({
      id: "s-old",
      saleNumber: "VTA-00001",
      publicId: null,
      excelKey: null,
    });

    const shared = await service.ensurePublicShare(
      { organizationId: ORG_A },
      "s-old",
    );
    expect(shared.publicId).toBeTruthy();
    expect(tx.sale.update.mock.calls[0][0].data.publicId).toBe(shared.publicId);
  });

  it("returns the sanitized public invoice payload", async () => {
    const { service, tx } = makeService();
    tx.sale.findFirst.mockResolvedValue({
      publicId: "tok123abc",
      saleNumber: "VTA-00004",
      issueDate: new Date("2026-12-20T12:00:00.000Z"),
      status: "COMPLETED",
      organization: { name: "Mi Tienda", logoUrl: "identity_x.png", taxId: "J-1" },
      client: { name: "Cliente" },
      subtotalUSD: "10.00",
      discountUSD: "0.00",
      taxUSD: "0.00",
      totalUSD: "10.00",
      totalVES: "8000.00",
      totalUSDT: "9.00",
      rateBcv: "800",
      rateUsdt: "888",
      excelKey: "invoice_1.xlsx",
      items: [
        {
          productName: "Arroz",
          quantity: "2",
          unitPriceUSD: "5",
          discountUSD: "0",
          taxRate: "0",
          totalUSD: "10",
          product: { sku: "ARROZ-1", barcode: null, unit: "UND" },
        },
      ],
    });

    const invoice = await service.getPublicInvoice("tok123abc");
    expect(invoice.issuer?.name).toBe("Mi Tienda");
    expect(invoice.customerName).toBe("Cliente");
    expect(invoice.items[0]).toMatchObject({
      productName: "Arroz",
      sku: "ARROZ-1",
      unit: "UND",
      quantity: 2,
    });
    expect(invoice.hasExcel).toBe(true);
    expect((invoice as any).excelKey).toBeUndefined();
  });

  it("returns the excel key only through the public excel lookup", async () => {
    const { service, tx } = makeService();
    tx.sale.findFirst.mockResolvedValue({
      saleNumber: "VTA-00004",
      excelKey: "invoice_1.xlsx",
    });
    await expect(service.getPublicInvoiceExcel("tok123abc")).resolves.toEqual({
      saleNumber: "VTA-00004",
      excelKey: "invoice_1.xlsx",
    });
  });
});
