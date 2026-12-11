import { ForbiddenException } from "@nestjs/common";

import { DashboardController } from "./dashboard.controller";

/**
 * S6 (legal-compliance): the `x-workspace-id` header must NEVER let a tenant
 * read another organization's data.
 *
 * The rule (shared with the entitlement service and the activity controller):
 *  - ADMIN / SUPERADMIN (global role): the header is honored as-is.
 *  - Any other caller: the requested organization is honored ONLY when the
 *    caller has an ACTIVE `OrganizationMember` row there. A foreign
 *    organization id degrades to the caller's OWN ACTIVE membership
 *    organization (or the personal context) and never reaches a query.
 *
 * Probed through the sidebar endpoint (the old stats probe was replaced by
 * /platform-stats, a global-role-only read with no org scope — covered at the
 * end of this file by its own describe).
 */
type Member = { organizationId: string; userId: string; status: string };

const makeController = (members: Member[]) => {
  const dashboardService = {
    getSidebarSections: jest.fn(),
    getTabs: jest.fn(),
    getUserTabs: jest.fn(),
  };
  const userDetailService = { getUserDetail: jest.fn() };
  const entitlementService = {
    resolve: jest.fn().mockResolvedValue({ permissions: [], modules: [] }),
  };
  const queries: any[] = [];
  const prisma = {
    organizationMember: {
      findFirst: jest.fn(async ({ where }: any) => {
        queries.push(where);
        const rows = members.filter(
          (m) =>
            (!where.organizationId ||
              m.organizationId === where.organizationId) &&
            (!where.userId || m.userId === where.userId) &&
            (!where.status || m.status === where.status),
        );
        return rows[0] ?? null;
      }),
      groupBy: jest.fn(async () => [
        { role: "SELLER", _count: { _all: 6 } },
        { role: "CLINIC_ADMIN", _count: { _all: 2 } },
      ]),
    },
    organization: {
      count: jest.fn(async ({ where }: any = {}) =>
        where?.createdAt ? 3 : 7,
      ),
      findMany: jest.fn(async () => [
        { createdAt: new Date(Date.now() - 86_400_000) },
      ]),
    },
    user: {
      // Two counters share `createdAt`: "today" is under a day old, the 30-day
      // window is much older — that is what tells them apart.
      count: jest.fn(async ({ where }: any = {}) => {
        const gte = where?.createdAt?.gte as Date | undefined;
        if (!gte) return 42;
        return Date.now() - gte.getTime() > 2 * 86_400_000 ? 12 : 42;
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        if (where?.createdAt) {
          // A signup yesterday: inside the 30-day window whatever day it runs.
          return [{ createdAt: new Date(Date.now() - 86_400_000) }];
        }
        return [
          {
            id: "u-9",
            firstName: "Ana",
            lastName: "Pérez",
            fullName: null,
            email: "ana@x.dev",
            status: "ACTIVE",
            createdAt: new Date("2026-11-05T10:00:00.000Z"),
            permits: { name: "USER" },
          },
        ];
      }),
    },
    userSession: {
      findMany: jest.fn(async () => [{ userId: "u-1" }, { userId: "u-2" }]),
    },
    subscription: {
      findMany: jest.fn(async ({ where }: any = {}) =>
        where?.status === "GRACE_PERIOD"
          ? [{ plan: { price: 9.99 } }]
          : [
              {
                plan: { id: "BASICO", name: "Básico", price: 9.99 },
              },
            ],
      ),
      groupBy: jest.fn(async () => [
        { status: "ACTIVE", _count: { _all: 3 } },
        { status: "GRACE_PERIOD", _count: { _all: 1 } },
        { status: "DECLINED", _count: { _all: 2 } },
      ]),
      count: jest.fn(async () => 1),
    },
    sale: {
      count: jest.fn(async () => 8),
      aggregate: jest.fn(async () => ({ _sum: { totalUSD: 1234.56 } })),
      findMany: jest.fn(async () => [
        { organizationId: "org-1" },
        { organizationId: "org-2" },
      ]),
    },
    order: {
      findMany: jest.fn(async () => [
        { totalUSD: "100.00" },
        { totalUSD: "50.50" },
      ]),
    },
    entitlement: {
      findMany: jest.fn(async () => [
        { addOn: { id: "a1", name: "Carnes" } },
        { addOn: { id: "a1", name: "Carnes" } },
        { addOn: { id: "a2", name: "Delivery" } },
      ]),
    },
    moduleGrant: {
      count: jest.fn(async () => 5),
      findMany: jest.fn(async () => [
        { organizationId: "org-1" },
        { organizationId: "org-2" },
      ]),
    },
  };

  const controller = new DashboardController(
    dashboardService as any,
    userDetailService as any,
    prisma as any,
    entitlementService as any,
  );

  return { controller, prisma, queries, dashboardService };
};

const request = (permitName: string, headers: Record<string, string> = {}) =>
  ({
    user: {
      id: "u1",
      email: "u@x.dev",
      permits: { name: permitName },
    },
    headers,
  }) as any;

/** The sidebar endpoint funnels every request through getOrganizationId. */
const probeSidebar = async (controller: DashboardController, req: any) =>
  await (controller as unknown as { sidebar: (r: any) => Promise<unknown> })
    .sidebar(req);

const sidebarCall = (dashboardService: { getSidebarSections: jest.Mock }) =>
  dashboardService.getSidebarSections.mock.calls[0]?.[0] as
    | { organizationId?: string | null }
    | undefined;

describe("DashboardController — x-workspace-id tenant isolation (S6)", () => {
  it("resolves the OWN membership org when the header points to a foreign org", async () => {
    const { controller, dashboardService, queries } = makeController([
      { organizationId: "org-MINE", userId: "u1", status: "ACTIVE" },
    ]);

    await probeSidebar(
      controller,
      request("USER", { "x-workspace-id": "org-OTHER" }),
    );

    expect(sidebarCall(dashboardService)?.organizationId).toBe("org-MINE");
    expect(sidebarCall(dashboardService)?.organizationId).not.toBe(
      "org-OTHER",
    );
    expect(queries.every((q) => q.userId === "u1")).toBe(true);
  });

  it("degrades a foreign header to the personal context when the caller has no membership", async () => {
    const { controller, dashboardService, queries } = makeController([]);

    await probeSidebar(
      controller,
      request("USER", { "x-workspace-id": "org-OTHER" }),
    );

    // Never the foreign org: unresolved → personal (null) context.
    expect(sidebarCall(dashboardService)?.organizationId).toBeNull();
    expect(queries.every((q) => q.userId === "u1")).toBe(true);
  });

  it("keeps the requested org when the caller IS an ACTIVE member of it", async () => {
    const { controller, dashboardService } = makeController([
      { organizationId: "org-MINE", userId: "u1", status: "ACTIVE" },
    ]);

    await probeSidebar(
      controller,
      request("USER", { "x-workspace-id": "org-MINE" }),
    );

    expect(sidebarCall(dashboardService)?.organizationId).toBe("org-MINE");
  });

  it("does not honor an org whose only membership is INACTIVE", async () => {
    const { controller, dashboardService, queries } = makeController([
      { organizationId: "org-MINE", userId: "u1", status: "INACTIVE" },
    ]);

    await probeSidebar(
      controller,
      request("USER", { "x-workspace-id": "org-MINE" }),
    );

    expect(sidebarCall(dashboardService)?.organizationId).toBeNull();
    expect(queries.every((q) => q.userId === "u1")).toBe(true);
  });

  it("keeps the platform-global behavior for ADMIN / SUPERADMIN", async () => {
    const { controller, dashboardService, queries } = makeController([]);

    await probeSidebar(
      controller,
      request("ADMIN", { "x-workspace-id": "org-OTHER" }),
    );

    // A global role needs no membership row and the header is honored as-is.
    expect(sidebarCall(dashboardService)?.organizationId).toBe("org-OTHER");
    expect(queries).toHaveLength(0);
  });

  it("falls back to the own membership org when no header is present", async () => {
    const { controller, dashboardService } = makeController([
      { organizationId: "org-MINE", userId: "u1", status: "ACTIVE" },
    ]);

    await probeSidebar(controller, request("CLINIC_ADMIN"));

    expect(sidebarCall(dashboardService)?.organizationId).toBe("org-MINE");
  });
});

/**
 * The analytics rewrite: /platform-stats replaces the nutrition-era stats
 * read with real platform counts, available to GLOBAL ROLES ONLY (there is
 * no organization scope to leak — a tenant never reaches the aggregates).
 */
describe("DashboardController — /platform-stats (ERP analytics)", () => {
  it("rejects non-global callers", async () => {
    const { controller } = makeController([
      { organizationId: "org-MINE", userId: "u1", status: "ACTIVE" },
    ]);

    await expect(
      controller.getPlatformStats(request("USER")),
    ).rejects.toThrow(ForbiddenException);
  });

  it("returns real platform counts for a global role", async () => {
    const { controller } = makeController([]);

    const stats = await controller.getPlatformStats(request("ADMIN"));

    expect(stats.organizations).toBe(7);
    expect(stats.users).toBe(42);
    expect(stats.activeUsersToday).toBe(2);
    expect(stats.newUsersToday).toBe(42);
    expect(stats.recentUsers).toEqual([
      {
        id: "u-9",
        name: "Ana Pérez",
        email: "ana@x.dev",
        status: "ACTIVE",
        createdAt: new Date("2026-11-05T10:00:00.000Z"),
        permitName: "USER",
      },
    ]);
    expect(stats.activeSubscriptions).toBe(1);
    expect(stats.mrrUSD).toBe(9.99);
    expect(stats.plans).toEqual([
      { planId: "BASICO", name: "Básico", priceUSD: 9.99, count: 1 },
    ]);
  });

  it("reports 30-day growth with one point per day, zero-filled", async () => {
    const { controller } = makeController([]);

    const stats = await controller.getPlatformStats(request("ADMIN"));

    expect(stats.growth.newUsers30d).toBe(12);
    expect(stats.growth.newOrganizations30d).toBe(3);
    expect(stats.growth.series).toHaveLength(30);
    // The signup mocked yesterday lands on the last-but-one day.
    expect(
      stats.growth.series.reduce((total, point) => total + point.users, 0),
    ).toBe(1);
    expect(
      stats.growth.series.reduce(
        (total, point) => total + point.organizations,
        0,
      ),
    ).toBe(1);
  });

  it("reports product usage without counting cancelled sales twice", async () => {
    const { controller, prisma } = makeController([]);

    const stats = await controller.getPlatformStats(request("ADMIN"));

    expect(stats.usage).toEqual({
      salesCount30d: 8,
      salesVolumeUSD30d: 1234.56,
      sellingOrganizations30d: 2,
      storefrontOrders30d: 2,
      storefrontVolumeUSD30d: 150.5,
    });
    // Cancelled sales are excluded at the query, never filtered in memory.
    expect(prisma.sale.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: { not: "CANCELLED" } }),
      }),
    );
  });

  it("reports revenue risk and module adoption", async () => {
    const { controller } = makeController([]);

    const stats = await controller.getPlatformStats(request("ADMIN"));

    expect(stats.revenueRisk).toEqual({
      active: 3,
      gracePeriod: 1,
      expired: 0,
      declined: 2,
      mrrAtRiskUSD: 9.99,
      trialsExpiringSoon: 1,
    });
    expect(stats.adoption).toEqual({
      addOns: [
        { addOnId: "a1", name: "Carnes", count: 2 },
        { addOnId: "a2", name: "Delivery", count: 1 },
      ],
      activeModuleGrants: 5,
      organizationsWithModules: 2,
      membersByRole: [
        { role: "SELLER", count: 6 },
        { role: "CLINIC_ADMIN", count: 2 },
      ],
    });
  });
});
