import { ConflictException, NotFoundException } from "@nestjs/common";
import { PurchaseStatus } from "@prisma/client";
import { PurchaseService } from "./purchase.service";

const ORG_A = "org-a";
const RATES = { rateBcv: 795, rateUsdt: 938 };

const makeTx = () => ({
  purchase: {
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue({ id: "pu-1" }),
    count: jest.fn().mockResolvedValue(0),
    aggregate: jest.fn().mockResolvedValue({
      _sum: { totalUSD: 0, totalVES: 0, totalUSDT: 0 },
      _count: { id: 0 },
    }),
    create: jest.fn((args: any) =>
      Promise.resolve({
        id: "pu-1",
        purchaseNumber: "COM-00001",
        ...args.data,
      }),
    ),
    update: jest.fn((args: any) =>
      Promise.resolve({ id: args.where.id, ...args.data }),
    ),
  },
  purchaseItem: {
    create: jest.fn((args: any) => Promise.resolve({ id: "pi-1", ...args.data })),
  },
  purchasePayment: {
    create: jest.fn((args: any) =>
      Promise.resolve({ id: "pp-1", ...args.data }),
    ),
    findMany: jest.fn().mockResolvedValue([]),
    aggregate: jest.fn().mockResolvedValue({ _sum: { amountUSD: 0 } }),
    groupBy: jest.fn().mockResolvedValue([]),
  },
  purchaseReturn: {
    create: jest.fn((args: any) =>
      Promise.resolve({ id: "pr-1", ...args.data }),
    ),
    aggregate: jest.fn().mockResolvedValue({ _sum: { totalUSD: 0 } }),
    findUnique: jest.fn().mockResolvedValue({ id: "pr-1", items: [] }),
  },
  purchaseReturnItem: {
    create: jest.fn((args: any) =>
      Promise.resolve({ id: "pri-1", ...args.data }),
    ),
    findMany: jest.fn().mockResolvedValue([]),
  },
  product: {
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
  },
  productLot: {
    findMany: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
  },
  stockMovement: {
    create: jest.fn((args: any) => Promise.resolve({ id: "m-1", ...args.data })),
  },
  supplier: { update: jest.fn() },
  sale: { findFirst: jest.fn().mockResolvedValue(null) },
});

const makeService = () => {
  const tx = makeTx();
  const prisma = { ...tx, $transaction: jest.fn(async (fn: any) => fn(tx)) };
  const tenantSettings = {
    get: jest.fn().mockResolvedValue({ payments: { disabledCodes: [] } }),
  };
  const storage = {
    getSignedUrl: jest
      .fn()
      .mockResolvedValue("https://minio.local/signed/invoice.pdf"),
  };
  const exchangeService = {
    resolveRates: jest.fn().mockResolvedValue(RATES),
    resolveRatesAt: jest.fn().mockResolvedValue(RATES),
  };
  const service = new PurchaseService(
    prisma as any,
    exchangeService as any,
    { nextFormatted: jest.fn().mockResolvedValue("COM-00001") } as any,
    tenantSettings as any,
  );
  return { service, prisma, tx, tenantSettings, storage, exchangeService };
};

const PURCHASE = {
  id: "pu-1",
  purchaseNumber: "COM-00001",
  status: PurchaseStatus.PENDING,
  totalUSD: "100.00",
  rateBcv: "795.0000",
  rateUsdt: "938.0000",
  supplierId: "sup-1",
  organizationId: ORG_A,
  items: [
    { productId: "prod-1", productName: "Arroz", quantity: "10.00", unitCostUSD: "1.00" },
  ],
};

describe("assertPaymentMethod — disabled codes (B round)", () => {
  it("rejects a builtin method the tenant disabled", async () => {
    const { service, tenantSettings } = makeService();
    tenantSettings.get.mockResolvedValueOnce({
      payments: { disabledCodes: ["ZELLE"] },
    });

    await expect(
      (service as any).assertPaymentMethod("org-1", "ZELLE"),
    ).rejects.toThrow(/deshabilitado/);
  });

  it("accepts a builtin method that is still enabled", async () => {
    const { service } = makeService();
    await expect(
      (service as any).assertPaymentMethod("org-1", "CASH_USD"),
    ).resolves.toBeUndefined();
  });
});

describe("PurchaseService", () => {
  it("freezes the rates and numbers the purchase per tenant", async () => {
    const { service, tx, prisma } = makeService();

    await service.create({ organizationId: ORG_A }, {
      items: [{ productName: "Arroz", quantity: 10, unitCostUSD: 1 }],
    });

    expect(tx.purchase.create.mock.calls[0][0].data).toMatchObject({
      purchaseNumber: "COM-00001",
      rateBcv: 795,
      rateUsdt: 938,
      subtotalUSD: 10,
      totalUSD: 10,
      totalVES: 7950,
    });
    void prisma;
  });

  it("books stock only when the purchase is received", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue(PURCHASE);
    tx.product.findFirst.mockResolvedValue({
      id: "prod-1",
      stock: "5.00",
      isService: false,
    });

    await service.receive({ organizationId: ORG_A, createdById: "u-1" }, "pu-1");

    expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      type: "PURCHASE",
      quantity: 10,
      previousStock: 5,
      newStock: 15,
      reference: "COM-00001",
    });
    expect(tx.product.update.mock.calls[0][0].data).toMatchObject({
      stock: 15,
      costPriceUSD: 1,
    });
    expect(tx.purchase.update.mock.calls[0][0].data.status).toBe(
      PurchaseStatus.RECEIVED,
    );
  });

  it("refuses to receive the same purchase twice", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({
      ...PURCHASE,
      status: PurchaseStatus.RECEIVED,
    });

    await expect(
      service.receive({ organizationId: ORG_A }, "pu-1"),
    ).rejects.toThrow(ConflictException);
  });

  it("keeps a supplier payment dated independently of the purchase", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue(PURCHASE);
    tx.purchasePayment.findMany.mockResolvedValue([{ amountUSD: "100.00" }]);

    const result = await service.addPayment({ organizationId: ORG_A }, "pu-1", {
      amountOriginal: 100,
      currency: "USD",
      paymentMethod: "TRANSFER",
      paidAt: "2026-05-10T12:00:00.000Z",
    });

    expect(tx.purchasePayment.create.mock.calls[0][0].data).toMatchObject({
      amountUSD: 100,
      paidAt: new Date("2026-05-10T12:00:00.000Z"),
      paymentMethod: "TRANSFER",
    });
    expect(result.paymentStatus).toBe("PAID");
    expect(tx.supplier.update.mock.calls[0][0].data).toEqual({
      currentBalanceUSD: { increment: -100 },
    });
  });

  it("values a later supplier payment with the rate of the payment day, not the purchase rate", async () => {
    const { service, tx, exchangeService } = makeService();
    tx.purchase.findFirst.mockResolvedValue(PURCHASE);
    tx.purchasePayment.findMany.mockResolvedValue([{ amountUSD: "100.00" }]);
    exchangeService.resolveRatesAt.mockResolvedValue({
      rateBcv: 900,
      rateUsdt: 1000,
    });

    await service.addPayment({ organizationId: ORG_A }, "pu-1", {
      amountOriginal: 900,
      currency: "VES",
      paymentMethod: "PAGO_MOVIL",
      paidAt: "2026-06-01T12:00:00.000Z",
    });

    expect(exchangeService.resolveRatesAt).toHaveBeenCalledWith(
      ORG_A,
      new Date("2026-06-01T12:00:00.000Z"),
    );
    expect(tx.purchasePayment.create.mock.calls[0][0].data).toMatchObject({
      amountOriginal: 900,
      currency: "VES",
      amountUSD: 1,
      amountVES: 900,
      rateBcv: 900,
      rateUsdt: 1000,
    });
  });

  it("returns products to a received supplier, reduces stock and credit", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({
      ...PURCHASE,
      status: PurchaseStatus.RECEIVED,
      payments: [],
      items: [{ ...PURCHASE.items[0], id: "pi-1" }],
    });
    tx.product.findFirst.mockResolvedValue({
      id: "prod-1",
      stock: "10.00",
      isService: false,
      tracksLots: false,
    });
    tx.purchaseReturn.aggregate.mockResolvedValue({
      _sum: { totalUSD: "3.00" },
    });

    await service.createReturn({ organizationId: ORG_A, createdById: "u-1" }, "pu-1", {
      items: [{ purchaseItemId: "pi-1", quantity: 3 }],
      reason: "Llegó defectuoso",
    });

    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: "prod-1" },
      data: { stock: 7 },
    });
    expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
      type: "PURCHASE_RETURN",
      quantity: 3,
      previousStock: 10,
      newStock: 7,
    });
    expect(tx.supplier.update).toHaveBeenCalledWith({
      where: { id: "sup-1" },
      data: { currentBalanceUSD: { increment: -3 } },
    });
  });

  it("refuses to return more units than the physical stock on hand", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({
      ...PURCHASE,
      status: PurchaseStatus.RECEIVED,
      payments: [],
      items: [{ ...PURCHASE.items[0], id: "pi-1" }],
    });
    tx.product.findFirst.mockResolvedValue({
      id: "prod-1",
      stock: "2.00",
      isService: false,
      tracksLots: false,
    });

    await expect(
      service.createReturn(
        { organizationId: ORG_A, createdById: "u-1" },
        "pu-1",
        { items: [{ purchaseItemId: "pi-1", quantity: 3 }] },
      ),
    ).rejects.toThrow(/Stock insuficiente/);
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it("refuses to cancel a purchase whose stock already moved", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({
      ...PURCHASE,
      status: PurchaseStatus.RECEIVED,
    });

    await expect(
      service.cancel({ organizationId: ORG_A }, "pu-1"),
    ).rejects.toThrow(ConflictException);
  });

  it("raises NotFound for another tenant's purchase", async () => {
    const { service } = makeService();

    await expect(service.getOne({ organizationId: ORG_A }, "x")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("separates purchases issued from payments made in the report", async () => {
    const { service, prisma } = makeService();

    prisma.purchase.findMany
      .mockResolvedValueOnce([
        { issueDate: new Date("2026-01-05T00:00:00Z"), totalUSD: "200.00" },
      ])
      .mockResolvedValueOnce([]);
    prisma.purchasePayment.findMany.mockResolvedValue([
      { paidAt: new Date("2026-04-20T00:00:00Z"), amountUSD: "200.00" },
    ]);
    prisma.purchase.aggregate.mockResolvedValue({
      _sum: { totalUSD: "200.00", totalVES: "159000.00", totalUSDT: "213.22" },
      _count: { id: 1 },
    });

    const report = await service.getReport({ organizationId: ORG_A }, {});

    expect(report.accrualByMonth).toEqual([
      { month: "2026-01", totalUSD: 200, count: 1 },
    ]);
    expect(report.paymentsByMonth).toEqual([
      { month: "2026-04", totalUSD: 200, count: 1 },
    ]);
  });

  it("contributes only the remaining balance of a partially paid purchase", async () => {
    const { service, prisma } = makeService();

    prisma.purchase.findMany
      .mockResolvedValueOnce([]) // accrued
      .mockResolvedValueOnce([
        {
          id: "partial",
          purchaseNumber: "COM-00010",
          issueDate: new Date("2025-01-01T00:00:00Z"),
          dueDate: new Date("2020-01-01T00:00:00Z"),
          totalUSD: "100.00",
          supplier: { id: "sup-1", name: "Acme" },
        },
      ]);
    prisma.purchase.count.mockResolvedValue(1);
    prisma.purchasePayment.groupBy.mockResolvedValue([
      { purchaseId: "partial", _sum: { amountUSD: "30.00" } },
    ]);

    const report = await service.getReport({ organizationId: ORG_A }, {});

    // $100 purchased − $30 paid = $70 still owed.
    expect(report.aging.over60).toBe(70);
    expect(report.openItems[0]).toMatchObject({
      totalUSD: 100,
      balanceUSD: 70,
      isOpen: false,
    });
  });

  it("books a purchase without a due date as an open account, never overdue", async () => {
    const { service, prisma } = makeService();

    prisma.purchase.findMany
      .mockResolvedValueOnce([]) // accrued
      .mockResolvedValueOnce([
        {
          id: "no-due",
          purchaseNumber: "COM-00011",
          issueDate: new Date("2020-01-01T00:00:00Z"),
          dueDate: null,
          totalUSD: "50.00",
          supplier: null,
        },
      ]);
    prisma.purchase.count.mockResolvedValue(1);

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

    prisma.purchase.findMany
      .mockResolvedValueOnce([]) // accrued
      .mockResolvedValueOnce([
        {
          id: "only-one-returned",
          purchaseNumber: "COM-00012",
          issueDate: new Date("2025-01-01T00:00:00Z"),
          dueDate: new Date("2020-01-01T00:00:00Z"),
          totalUSD: "10.00",
          supplier: null,
        },
      ]);
    prisma.purchase.count.mockResolvedValue(1001);

    const report = await service.getReport({ organizationId: ORG_A }, {});

    // The list query is capped at the documented constant.
    expect(prisma.purchase.findMany.mock.calls[1][0].take).toBe(1000);
    expect(report.openItemsTotal).toBe(1001);
    expect(report.truncated).toBe(true);
  });

  it("reports truncated=false when every open purchase fits under the cap", async () => {
    const { service, prisma } = makeService();

    prisma.purchase.findMany
      .mockResolvedValueOnce([]) // accrued
      .mockResolvedValueOnce([
        {
          id: "fits",
          purchaseNumber: "COM-00013",
          issueDate: new Date("2025-01-01T00:00:00Z"),
          dueDate: new Date("2020-01-01T00:00:00Z"),
          totalUSD: "10.00",
          supplier: null,
        },
      ]);
    prisma.purchase.count.mockResolvedValue(1);

    const report = await service.getReport({ organizationId: ORG_A }, {});

    expect(report.openItemsTotal).toBe(1);
    expect(report.truncated).toBe(false);
  });

  it("persists the optional invoiceKey on create (S14 #5)", async () => {
    const { service, tx } = makeService();

    await service.create({ organizationId: ORG_A, createdById: "u-1" }, {
      items: [{ productName: "Arroz", quantity: 1, unitCostUSD: 2 }],
      invoiceKey: "purchase_1730000000_ab12cd.pdf",
    });

    expect(tx.purchase.create.mock.calls[0][0].data.invoiceKey).toBe(
      "purchase_1730000000_ab12cd.pdf",
    );
  });

  it("stores null when the purchase carries no invoice", async () => {
    const { service, tx } = makeService();

    await service.create({ organizationId: ORG_A, createdById: "u-1" }, {
      items: [{ productName: "Arroz", quantity: 1, unitCostUSD: 2 }],
    });

    expect(tx.purchase.create.mock.calls[0][0].data.invoiceKey).toBeNull();
  });
});

/**
 * GET /api/purchases/:id/invoice (S14 #5): invoices are PRIVATE — the signed
 * URL is minted only inside the caller's organization scope, never through
 * the public asset allowlist (purchase_ keys answer 404 there).
 */
describe("PurchaseService.getInvoice — org-scoped private key", () => {
  it("answers the invoice key for a purchase of my organization", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({
      invoiceKey: "purchase_1730000000_ab12cd.pdf",
    });

    const result = await service.getInvoice({ organizationId: ORG_A }, "pu-1");

    expect(result).toEqual({ key: "purchase_1730000000_ab12cd.pdf" });
    expect(tx.purchase.findFirst.mock.calls[0][0].where).toMatchObject({
      id: "pu-1",
      organizationId: ORG_A,
      deletedAt: null,
    });
  });

  it("never answers a key for another tenant's purchase", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue(null);

    await expect(
      service.getInvoice({ organizationId: ORG_A }, "foreign"),
    ).rejects.toThrow(NotFoundException);
  });

  it("answers NotFound when the purchase has no invoice attached", async () => {
    const { service, tx } = makeService();
    tx.purchase.findFirst.mockResolvedValue({ invoiceKey: null });

    await expect(service.getInvoice({ organizationId: ORG_A }, "pu-1")).rejects.toThrow(
      /factura/,
    );
  });
});

describe("PurchaseService.importFromInvoiceLink", () => {
  const invoice = {
    publicId: "abc123xyz",
    saleNumber: "VTA-00007",
    issueDate: new Date("2026-12-20T12:00:00.000Z"),
    status: "COMPLETED",
    organization: { name: "Proveedor Norte" },
    items: [
      {
        productName: "Arroz 1kg",
        quantity: "2.00",
        totalUSD: "10.00",
        product: { sku: "ARROZ-1", barcode: "7791", unit: "UND" },
      },
      {
        productName: "Producto nuevo",
        quantity: "1.50",
        totalUSD: "7.50",
        product: null,
      },
    ],
  };

  it("extracts the public id from /f/<id> and maps matching catalog lines", async () => {
    const { service, tx } = makeService();
    tx.sale.findFirst.mockResolvedValue(invoice);
    tx.product.findMany.mockResolvedValue([
      {
        id: "prod-buyer",
        name: "Arroz 1kg",
        sku: "ARROZ-1",
        barcode: "7791",
        unit: "UND",
      },
    ]);

    const result = await service.importFromInvoiceLink(
      { organizationId: ORG_A },
      { url: "https://dominio.com/f/abc123xyz" },
    );

    expect(tx.sale.findFirst.mock.calls[0][0].where).toMatchObject({
      publicId: "abc123xyz",
      deletedAt: null,
    });
    expect(result.issuerName).toBe("Proveedor Norte");
    expect(result.items[0]).toMatchObject({
      productId: "prod-buyer",
      productName: "Arroz 1kg",
      quantity: 2,
      unitCostUSD: 5,
      matched: true,
    });
    expect(result.items[1]).toMatchObject({
      productId: null,
      productName: "Producto nuevo",
      quantity: 1.5,
      unitCostUSD: 5,
      matched: false,
    });
    expect(result.matchedCount).toBe(1);
    expect(result.unmatchedCount).toBe(1);
  });

  it("rejects a URL that is not an invoice link", async () => {
    const { service, tx } = makeService();
    await expect(
      service.importFromInvoiceLink(
        { organizationId: ORG_A },
        { url: "https://dominio.com/productos/arroz" },
      ),
    ).rejects.toThrow(/no corresponde a una factura/);
    expect(tx.sale.findFirst).not.toHaveBeenCalled();
  });

  it("rejects a cancelled invoice", async () => {
    const { service, tx } = makeService();
    tx.sale.findFirst.mockResolvedValue({ ...invoice, status: "CANCELLED" });
    await expect(
      service.importFromInvoiceLink(
        { organizationId: ORG_A },
        { url: "abc123xyz" },
      ),
    ).rejects.toThrow(/anulada/);
  });
});
