import { ConflictException, NotFoundException } from "@nestjs/common";
import { ClientService } from "./client.service";

const ORG_A = "org-a";
const ORG_B = "org-b";

const makePrisma = () => ({
  client: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((args: any) => Promise.resolve({ id: "c1", ...args.data })),
    update: jest.fn((args: any) => Promise.resolve({ id: args.where.id, ...args.data })),
  },
  sale: {
    count: jest.fn().mockResolvedValue(0),
    findMany: jest.fn().mockResolvedValue([]),
  },
});

const makeService = () => {
  const prisma = makePrisma();
  return { service: new ClientService(prisma as any), prisma };
};

describe("ClientService", () => {
  describe("tenant isolation", () => {
    it("filters the listing by the effective organization", async () => {
      const { service, prisma } = makeService();

      await service.list({ organizationId: ORG_A }, { page: 1, limit: 10 });

      const where = prisma.client.findMany.mock.calls[0][0].where;
      expect(where.AND[0]).toEqual({
        organizationId: ORG_A,
        deletedAt: null,
      });
    });

    it("uses a null organization for the personal context", async () => {
      const { service, prisma } = makeService();

      await service.list({ organizationId: null }, { page: 1, limit: 10 });

      const where = prisma.client.findMany.mock.calls[0][0].where;
      expect(where.AND[0]).toEqual({
        organizationId: null,
        deletedAt: null,
      });
    });

    it("raises NotFound when the client belongs to another tenant", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(null);

      await expect(service.getOne({ organizationId: ORG_A }, "c-1")).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.client.findFirst.mock.calls[0][0].where).toMatchObject({
        id: "c-1",
        organizationId: ORG_A,
      });
    });
  });

  describe("search", () => {
    it("searches name, document, email and phone", async () => {
      const { service, prisma } = makeService();

      await service.list({ organizationId: ORG_A }, { q: "  Acme  " });

      const filters = prisma.client.findMany.mock.calls[0][0].where.AND;
      expect(filters).toContainEqual({
        OR: [
          { name: { contains: "Acme", mode: "insensitive" } },
          { taxId: { contains: "Acme", mode: "insensitive" } },
          { email: { contains: "Acme", mode: "insensitive" } },
          { phone: { contains: "Acme", mode: "insensitive" } },
        ],
      });
    });
  });

  describe("document uniqueness", () => {
    it("rejects a document already used inside the same tenant", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue({ id: "existing" });

      await expect(
        service.create({ organizationId: ORG_A }, { name: "Acme", taxId: "J-123" }),
      ).rejects.toThrow(ConflictException);
    });

    it("lets another tenant use the same document", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(null);

      await expect(
        service.create({ organizationId: ORG_B }, { name: "Acme", taxId: "J-123" }),
      ).resolves.toMatchObject({ organizationId: ORG_B });

      expect(prisma.client.findFirst.mock.calls[0][0].where).toMatchObject({
        taxId: "J-123",
        organizationId: ORG_B,
      });
    });
  });

  describe("removal", () => {
    it("refuses to delete a client that has sales", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue({ id: "c-1", taxId: null });
      prisma.sale.count.mockResolvedValue(3);

      await expect(service.remove({ organizationId: ORG_A }, "c-1")).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.client.update).not.toHaveBeenCalled();
    });

    it("archives a client with no sales", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue({ id: "c-1", taxId: null });
      prisma.sale.count.mockResolvedValue(0);

      await expect(service.remove({ organizationId: ORG_A }, "c-1")).resolves.toEqual({
        id: "c-1",
        deleted: true,
      });

      const updateArgs = prisma.client.update.mock.calls[0][0];
      expect(updateArgs.where).toEqual({ id: "c-1" });
      expect(updateArgs.data.deletedAt).toBeInstanceOf(Date);
    });
  });

  describe("list balance decoration", () => {
    it("returns the canonical balance on each client row within the workspace", async () => {
      const { service, prisma } = makeService();
      prisma.client.findMany.mockResolvedValue([
        {
          id: "c-1",
          name: "Dorka Torres",
          creditLimitUSD: "0",
          currentBalanceUSD: "999.00", // stale cache must be overridden
        },
      ]);
      prisma.client.count.mockResolvedValue(1);
      prisma.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "17.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [{ amountUSD: "5.98", paymentMethod: "PAGO_MOVIL" }],
          returns: [{ totalUSD: "5.00" }],
        },
      ]);

      const page = await service.list(
        { organizationId: ORG_A },
        { page: 1, limit: 10 },
      );

      expect(page.list[0]).toMatchObject({
        id: "c-1",
        totalOriginalUSD: 17,
        returnedUSD: 5,
        totalUSD: 12,
        paidUSD: 5.98,
        currentBalanceUSD: 6.02,
        outstandingUSD: 6.02,
      });
      expect(prisma.sale.findMany.mock.calls[0][0].where).toMatchObject({
        organizationId: ORG_A,
        status: "COMPLETED",
        deletedAt: null,
      });
    });
  });

  describe("balance", () => {
    const clientRow = (creditLimitUSD = "100.00") => ({
      id: "c-1",
      taxId: null,
      creditLimitUSD,
      currentBalanceUSD: "999.00", // stale stored value must never be trusted
    });

    it("sums completed sales with client payments and returns", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(clientRow());
      prisma.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "80.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [{ amountUSD: "30.00", paymentMethod: "PAGO_MOVIL" }],
          returns: [],
        },
      ]);

      const balance = await service.getBalance({ organizationId: ORG_A }, "c-1");

      expect(balance).toMatchObject({
        totalUSD: 80,
        paidUSD: 30,
        currentBalanceUSD: 50,
        creditLimitUSD: 100,
        availableCreditUSD: 50,
      });
      expect(prisma.sale.findMany.mock.calls[0][0].where).toEqual({
        organizationId: ORG_A,
        clientId: { in: ["c-1"] },
        deletedAt: null,
        status: "COMPLETED",
      });
    });

    it("never reports a negative balance or available credit", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(clientRow("40.00"));
      prisma.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "20.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [{ amountUSD: "90.00", paymentMethod: "PAGO_MOVIL" }],
          returns: [],
        },
      ]);

      const balance = await service.getBalance({ organizationId: ORG_A }, "c-1");

      expect(balance.currentBalanceUSD).toBe(0);
      expect(balance.availableCreditUSD).toBe(40);
    });

    it("does not charge the client for the part Cashea finances", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(clientRow());
      prisma.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "100.00",
          waivedUSD: "0",
          casheaFinancedUSD: "60.00",
          payments: [
            { amountUSD: "40.00", paymentMethod: "PAGO_MOVIL" },
            { amountUSD: "60.00", paymentMethod: "CASHEA" },
          ],
          returns: [],
        },
      ]);

      const balance = await service.getBalance({ organizationId: ORG_A }, "c-1");

      expect(balance.casheaFinancedUSD).toBe(60);
      expect(balance.currentBalanceUSD).toBe(0);
      expect(balance.availableCreditUSD).toBe(100);
    });

    it("subtracts returns and ignores CASHEA settlements in the client paid amount", async () => {
      const { service, prisma } = makeService();
      prisma.client.findFirst.mockResolvedValue(clientRow());
      prisma.sale.findMany.mockResolvedValue([
        {
          clientId: "c-1",
          totalUSD: "17.00",
          waivedUSD: "0",
          casheaFinancedUSD: null,
          payments: [
            { amountUSD: "5.98", paymentMethod: "PAGO_MOVIL" },
            { amountUSD: "50.00", paymentMethod: "CASHEA" },
          ],
          returns: [{ totalUSD: "5.00" }],
        },
      ]);

      const balance = await service.getBalance({ organizationId: ORG_A }, "c-1");

      expect(balance.currentBalanceUSD).toBe(6.02);
      expect(balance.returnedUSD).toBe(5);
      expect(balance.paidUSD).toBe(5.98);
    });
  });
});
