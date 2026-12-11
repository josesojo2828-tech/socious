import {
  Controller,
  Get,
  Req,
  UseGuards,
  Param,
  Query,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { DashboardService } from "./dashboard.service";
import { buildSidebarSections } from "./sidebar.helper";
import { SessionAuthGuard } from "../auth/guards/authenticated.guard";
import type { RequestWithUser } from "src/shared/types/server.type";
import { UserDetailService } from "./service/user-detail.service";
import { PrismaService } from "nestjs-prisma";
import { Logger } from "@nestjs/common";
import { EntitlementService } from "../permit/service/entitlement.service";
import type { ResolvedEntitlements } from "../permit/service/entitlement-resolver";
import { OrganizationScopeService } from "src/shared/services/organization-scope.service";
import { startOfDayInZone } from "src/shared/utils/day-boundary";
import { buildGrowthSeries, roundUSD } from "./platform-analytics";
const logger = new Logger("dashboard.controller");

@Controller("api/dashboard")
export class DashboardController {
  /**
   * Shared tenant-isolation rule for the `x-workspace-id` header (S6).
   * Instantiated with the Prisma client this controller already holds (the
   * constructor arity is frozen by the existing specs).
   */
  private readonly organizationScope: OrganizationScopeService;

  constructor(
    private readonly dashboardService: DashboardService,
    private readonly userDetailService: UserDetailService,
    private readonly prisma: PrismaService,
    private readonly entitlementService: EntitlementService,
  ) {
    this.organizationScope = new OrganizationScopeService(this.prisma);
  }

  /**
   * Obtiene el organizationId del request.
   *
   * Regla compartida (S6): el header `x-workspace-id` solo tiene efecto si
   * el usuario es miembro ACTIVE de esa organización. Un header ajeno degrada
   * a la organización propia del usuario (o al contexto personal) y nunca
   * llega a una consulta.
   * Si el usuario es SUPERADMIN/ADMIN, el header se respeta (alcance global).
   */
  private async getOrganizationId(request: RequestWithUser): Promise<string | null> {
    const user = request.user;
    if (!user) {
      logger.log('[getOrganizationId] No user found');
      return null;
    }

    logger.log(`[getOrganizationId] User: ${user.email}, permit: ${user.permits?.name}`);

    const requestedOrganizationId =
      (request.headers["x-workspace-id"] as string | undefined) ?? null;
    logger.log(`[getOrganizationId] Requested workspace header: ${requestedOrganizationId}`);

    const { organizationId, isGlobalRole } =
      await this.organizationScope.resolveOrganizationScope({
        user: { id: user.id, permits: user.permits },
        requestedOrganizationId,
        unauthorizedFallback: "own-membership",
        missingFallback: "own-membership",
      });

    logger.log(
      `[getOrganizationId] Effective organization: ${organizationId} (global role: ${isGlobalRole})`,
    );

    return organizationId;
  }

  /**
   * Resolves user entitlements for the request if not already populated on request.user.
   */
  private async getOrResolveEntitlements(
    request: RequestWithUser,
  ): Promise<ResolvedEntitlements | undefined> {
    const user = request.user;
    if (!user) return undefined;
    if (user.entitlements) return user.entitlements;

    const workspaceId =
      (request.headers["x-workspace-id"] as string | undefined) ?? null;
    return this.entitlementService.resolve(user.id, workspaceId, user);
  }

  /** Global-role check: `SUPERADMIN`/`ADMIN` (not a permit). */
  private isGlobalRole(user: RequestWithUser["user"]): boolean {
    return (
      user.permits?.name === "SUPERADMIN" || user.permits?.name === "ADMIN"
    );
  }

  /**
   * Platform-wide ERP numbers for the admin panel (analytics rewrite):
   * real counts only — organizations, users (total, active today and new
   * today), the latest sign-ups, active subscriptions per plan and the MRR
   * those subscriptions add up to. Global roles only.
   */
  @Get("/platform-stats")
  @UseGuards(SessionAuthGuard)
  async getPlatformStats(@Req() request: RequestWithUser) {
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException("No autorizado");
    }
    if (!this.isGlobalRole(user)) {
      throw new ForbiddenException(
        "Las métricas de plataforma son solo para roles globales.",
      );
    }

    // "Today" is the business day, not the server's UTC day.
    const timeZone = process.env.BILLING_TIMEZONE || "America/Caracas";
    const now = new Date();
    const startOfToday = startOfDayInZone(now, timeZone);
    const startOfWindow = new Date(now.getTime() - 30 * 86_400_000);
    const trialHorizon = new Date(now.getTime() + 7 * 86_400_000);

    const [organizations, users, activeToday, newToday, recentUsers, subscriptions] =
      await Promise.all([
        this.prisma.organization.count(),
        this.prisma.user.count({ where: { deletedAt: null } }),
        this.prisma.userSession.findMany({
          where: {
            deletedAt: null,
            startedAt: { gte: startOfToday },
          },
          select: { userId: true },
          distinct: ["userId"],
        }),
        this.prisma.user.count({
          where: { deletedAt: null, createdAt: { gte: startOfToday } },
        }),
        this.prisma.user.findMany({
          where: { deletedAt: null },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            fullName: true,
            email: true,
            status: true,
            createdAt: true,
            permits: { select: { name: true } },
          },
        }),
        this.prisma.subscription.findMany({
          where: { status: "ACTIVE" },
          include: { plan: { select: { id: true, name: true, price: true } } },
        }),
      ]);

    const byPlan = new Map<
      string,
      { planId: string; name: string; priceUSD: number; count: number }
    >();
    let mrrUSD = 0;
    for (const subscription of subscriptions) {
      const price = Number(subscription.plan.price ?? 0);
      mrrUSD += price;
      const row =
        byPlan.get(subscription.plan.id) ??
        {
          planId: subscription.plan.id,
          name: subscription.plan.name,
          priceUSD: price,
          count: 0,
        };
      row.count += 1;
      byPlan.set(subscription.plan.id, row);
    }

    // --- Platform growth, product usage, revenue risk and module adoption ---
    const [
      newUsers30d,
      newOrganizations30d,
      userSignupDates,
      orgSignupDates,
      salesCount30d,
      salesAggregate,
      sellingOrganizations,
      storefrontOrders,
      subscriptionsByStatus,
      graceSubscriptions,
      trialsExpiringSoon,
      activeEntitlements,
      activeModuleGrants,
      moduleOrganizations,
      membersByRole,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { deletedAt: null, createdAt: { gte: startOfWindow } },
      }),
      this.prisma.organization.count({
        where: { createdAt: { gte: startOfWindow } },
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null, createdAt: { gte: startOfWindow } },
        select: { createdAt: true },
      }),
      this.prisma.organization.findMany({
        where: { createdAt: { gte: startOfWindow } },
        select: { createdAt: true },
      }),
      this.prisma.sale.count({
        where: {
          issueDate: { gte: startOfWindow },
          status: { not: "CANCELLED" },
        },
      }),
      this.prisma.sale.aggregate({
        _sum: { totalUSD: true },
        where: {
          issueDate: { gte: startOfWindow },
          status: { not: "CANCELLED" },
        },
      }),
      this.prisma.sale.findMany({
        where: {
          issueDate: { gte: startOfWindow },
          status: { not: "CANCELLED" },
          organizationId: { not: null },
        },
        select: { organizationId: true },
        distinct: ["organizationId"],
      }),
      this.prisma.order.findMany({
        where: {
          createdAt: { gte: startOfWindow },
          channel: "STOREFRONT",
        },
        select: { totalUSD: true },
      }),
      this.prisma.subscription.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      this.prisma.subscription.findMany({
        where: { status: "GRACE_PERIOD" },
        select: { plan: { select: { price: true } } },
      }),
      this.prisma.subscription.count({
        where: {
          status: "ACTIVE",
          endDate: { gte: now, lte: trialHorizon },
        },
      }),
      this.prisma.entitlement.findMany({
        where: { status: "ACTIVE", deletedAt: null },
        select: { addOn: { select: { id: true, name: true } } },
      }),
      this.prisma.moduleGrant.count({ where: { status: "ACTIVE" } }),
      this.prisma.moduleGrant.findMany({
        where: { status: "ACTIVE", organizationId: { not: null } },
        select: { organizationId: true },
        distinct: ["organizationId"],
      }),
      this.prisma.organizationMember.groupBy({
        by: ["role"],
        where: { status: "ACTIVE" },
        _count: { _all: true },
      }),
    ]);

    const subscriptionsCount = new Map(
      subscriptionsByStatus.map((row) => [row.status, row._count._all]),
    );
    const mrrAtRiskUSD = graceSubscriptions.reduce(
      (total, row) => total + Number(row.plan?.price ?? 0),
      0,
    );

    const addOnCounts = new Map<
      string,
      { addOnId: string; name: string; count: number }
    >();
    for (const entitlement of activeEntitlements) {
      const addOn = entitlement.addOn;
      if (!addOn) continue;
      const row = addOnCounts.get(addOn.id) ?? {
        addOnId: addOn.id,
        name: addOn.name,
        count: 0,
      };
      row.count += 1;
      addOnCounts.set(addOn.id, row);
    }

    const storefrontVolumeUSD = storefrontOrders.reduce(
      (total, order) => total + Number(order.totalUSD ?? 0),
      0,
    );

    return {
      organizations,
      users,
      activeUsersToday: activeToday.length,
      newUsersToday: newToday,
      recentUsers: recentUsers.map((row) => ({
        id: row.id,
        name:
          row.fullName?.trim() ||
          `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim() ||
          row.email,
        email: row.email,
        status: row.status,
        createdAt: row.createdAt,
        permitName: row.permits?.name ?? null,
      })),
      activeSubscriptions: subscriptions.length,
      mrrUSD: roundUSD(mrrUSD),
      plans: [...byPlan.values()].sort((a, b) =>
        a.planId.localeCompare(b.planId),
      ),
      growth: {
        newUsers30d,
        newOrganizations30d,
        series: buildGrowthSeries(
          userSignupDates.map((row) => row.createdAt),
          orgSignupDates.map((row) => row.createdAt),
          30,
          now,
          timeZone,
        ),
      },
      usage: {
        salesCount30d,
        salesVolumeUSD30d: roundUSD(Number(salesAggregate._sum.totalUSD ?? 0)),
        sellingOrganizations30d: sellingOrganizations.length,
        storefrontOrders30d: storefrontOrders.length,
        storefrontVolumeUSD30d: roundUSD(storefrontVolumeUSD),
      },
      revenueRisk: {
        active: subscriptionsCount.get("ACTIVE") ?? 0,
        gracePeriod: subscriptionsCount.get("GRACE_PERIOD") ?? 0,
        expired: subscriptionsCount.get("EXPIRED") ?? 0,
        declined: subscriptionsCount.get("DECLINED") ?? 0,
        mrrAtRiskUSD: roundUSD(mrrAtRiskUSD),
        trialsExpiringSoon,
      },
      adoption: {
        addOns: [...addOnCounts.values()].sort((a, b) => b.count - a.count),
        activeModuleGrants,
        organizationsWithModules: moduleOrganizations.length,
        membersByRole: membersByRole
          .map((row) => ({ role: row.role as string, count: row._count._all }))
          .sort((a, b) => b.count - a.count),
      },
    };
  }

  @Get("/sidebar")
  @UseGuards(SessionAuthGuard)
  private async sidebar(@Req() request: RequestWithUser) {
    const user = request.user;
    if (!user) return { sections: [] };

    const entitlements = await this.getOrResolveEntitlements(request);

    // Shared with `InjectUserInterceptor` so both sidebar build sites cannot
    // drift (task 3.4). The resolved workspace drives tenant-only entries
    // like the delivery routes (S8).
    const organizationId = await this.getOrganizationId(request);
    const sections = await buildSidebarSections(
      this.dashboardService,
      user,
      entitlements,
      organizationId,
    );
    return { sections };
  }

  @Get("/tabs")
  @UseGuards(SessionAuthGuard)
  private async tabs(@Req() request: RequestWithUser) {
    const user = request.user;
    if (!user) return { sections: [] };

    const resolved = await this.getOrResolveEntitlements(request);
    const permits = resolved?.permissions ?? user.permits?.list ?? [];
    const modules = resolved?.modules?.map((m) => m.key) ?? [];
    const hasAdminAccess =
      permits.includes("USER_LIST") || permits.includes("PERMIT_DASHBOARD");
    const isGlobalRole =
      user.permits?.name === "SUPERADMIN" || user.permits?.name === "ADMIN";
    const sections = hasAdminAccess
      ? this.dashboardService.getTabs({
          id: user.id,
          permits,
          modules,
          isGlobalRole,
        })
      : this.dashboardService.getUserTabs({
          id: user.id,
          permits,
        });
    return { sections };
  }

  @Get("/users/:id")
  @UseGuards(SessionAuthGuard)
  async getUserDetail(@Req() request: RequestWithUser, @Param("id") id: string) {
    const detail = await this.userDetailService.getUserDetail(id);
    if (!detail) {
      return { error: "Usuario no encontrado" };
    }
    return detail;
  }


}
