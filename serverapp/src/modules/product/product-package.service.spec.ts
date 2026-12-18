import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ProductPackageService } from "./product-package.service";

const makeService = () => {
  const packages = [
    {
      id: "pkg-1",
      productId: "prod-1",
      organizationId: "org-1",
      name: "Docena",
      unit: "UND",
      unitsPerPackage: 12,
      salePriceUSD: null,
      stock: 2,
      openUnits: 0,
      active: true,
      product: { organizationId: "org-1", deletedAt: null },
    },
  ] as any[];

  const prisma = {
    product: {
      findFirst: jest.fn(async ({ where }: any) =>
        where.id === "prod-1" && where.organizationId === "org-1"
          ? { id: "prod-1", unit: "UND" }
          : null,
      ),
    },
    productPackage: {
      findMany: jest.fn(async () => packages),
      findFirst: jest.fn(async ({ where }: any) => {
        const row = packages.find((p) => p.id === where.id);
        return row ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `pkg-${packages.length + 1}`, ...data };
        packages.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = packages.find((p) => p.id === where.id)!;
        if (data.stock?.decrement !== undefined) {
          row.stock -= Number(data.stock.decrement);
        } else if (data.stock !== undefined) {
          row.stock = Number(data.stock);
        }
        if (data.openUnits?.increment !== undefined) {
          row.openUnits += Number(data.openUnits.increment);
        }
        const { stock, openUnits, ...rest } = data;
        Object.assign(row, rest);
        return row;
      }),
      delete: jest.fn(async ({ where }: any) => ({ id: where.id })),
    },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
  };

  return {
    service: new ProductPackageService(prisma as any),
    packages,
    prisma,
  };
};

describe("ProductPackageService", () => {
  it("lists packages only for the owned product", async () => {
    const { service } = makeService();
    const rows = await service.list("org-1", "prod-1");
    expect(rows).toHaveLength(1);
    await expect(service.list("org-2", "prod-1")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("creates a package scoped to the organization with product unit", async () => {
    const { service, packages } = makeService();
    const created = await service.create("org-1", "prod-1", {
      name: "Bolsa 250 g",
      unitsPerPackage: 250,
      stock: 4,
      salePriceUSD: 3.5,
    });
    expect(created.organizationId).toBe("org-1");
    expect(created.unit).toBe("UND");
    expect(created.unitsPerPackage).toBe(250);
    expect(packages).toHaveLength(2);
  });

  it("distributes packages into grouped open units", async () => {
    const { service, packages } = makeService();
    const updated = await service.distribute("org-1", "pkg-1", {
      quantity: 1,
    });
    expect(packages[0].stock).toBe(1);
    expect(packages[0].openUnits).toBe(12);
    expect(updated.openUnits).toBe(12);
  });

  it("refuses to distribute more packages than available", async () => {
    const { service } = makeService();
    await expect(
      service.distribute("org-1", "pkg-1", { quantity: 3 }),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a package from another tenant", async () => {
    const { service } = makeService();
    await expect(
      service.update("org-2", "pkg-1", { name: "Otra" }),
    ).rejects.toThrow(NotFoundException);
  });
});
