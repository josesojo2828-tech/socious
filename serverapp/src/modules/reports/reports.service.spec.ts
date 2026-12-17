import { ReportsService } from "./reports.service";

const ORG = "11111111-1111-4111-8111-111111111111";

const makePrisma = () => ({
  sale: { findMany: jest.fn().mockResolvedValue([]) },
  product: { findMany: jest.fn().mockResolvedValue([]) },
  purchase: { findMany: jest.fn().mockResolvedValue([]) },
});

const makeService = () => {
  const prisma = makePrisma();
  return { service: new ReportsService(prisma as any), prisma };
};

describe("ReportsService — finance report", () => {
  it("separates net sales, supplier cost of sold goods, profit and inventory", async () => {
    const { service, prisma } = makeService();
    prisma.sale.findMany.mockResolvedValue([
      {
        totalUSD: "16.00",
        returns: [
          {
            totalUSD: "6.00",
            items: [{ saleItemId: "i1", quantity: "1.00" }],
          },
        ],
        items: [
          {
            id: "i1",
            productId: "p1",
            productName: "Collar",
            quantity: "1.00",
            unitCostUSD: "6.00",
            totalUSD: "6.00",
          },
          {
            id: "i2",
            productId: "p2",
            productName: "Dijes",
            quantity: "1.00",
            unitCostUSD: "4.00",
            totalUSD: "4.00",
          },
        ],
      },
    ]);
    prisma.product.findMany.mockResolvedValue([
      {
        stock: "5.00",
        costPriceUSD: "2.00",
        presentations: [{ stock: "2.00", costPriceUSD: null }],
      },
    ]);
    prisma.purchase.findMany.mockResolvedValue([
      {
        totalUSD: "250.00",
        payments: [{ amountUSD: "100.00" }],
      },
    ]);

    const report = await service.getFinanceReport(ORG, {});

    expect(report).toMatchObject({
      salesCount: 1,
      netSalesUSD: 10,
      cogsUSD: 4,
      grossProfitUSD: 6,
      grossMarginPct: 60,
      inventoryCostUSD: 14,
      suppliersPayableUSD: 150,
      soldProducts: [
        {
          productId: "p2",
          productName: "Dijes",
          quantitySold: 1,
          returnedQuantity: 0,
          revenueUSD: 4,
          costUSD: 4,
          profitUSD: 0,
          marginPct: 0,
        },
      ],
    });
    expect(prisma.sale.findMany.mock.calls[0][0].where).toMatchObject({
      organizationId: ORG,
      deletedAt: null,
      status: "COMPLETED",
    });
    expect(prisma.product.findMany.mock.calls[0][0].where).toMatchObject({
      organizationId: ORG,
      deletedAt: null,
      isService: false,
    });
  });

  it("rejects an invalid date filter", async () => {
    const { service } = makeService();
    await expect(
      service.getFinanceReport(ORG, { from: "no-es-fecha" }),
    ).rejects.toThrow(/Fecha inválida/);
  });
});
