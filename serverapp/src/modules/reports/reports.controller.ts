import {
  Controller,
  Get,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { PrismaService } from "nestjs-prisma";
import { ReportsService } from "./reports.service";
import { SessionAuthGuard } from "../auth/guards/authenticated.guard";
import { WorkspaceContextService } from "src/shared/services/workspace-context.service";
import { OrganizationScopeService } from "src/shared/services/organization-scope.service";
import { OrganizationPermissionGuard } from "src/shared/guards/organization-permission.guard";
import { RequireOrganizationPermission } from "src/shared/decorators/require-organization-permission.decorator";
import type { RequestWithUser } from "src/shared/types/server.type";

@Controller("api/reports")
@UseGuards(SessionAuthGuard, OrganizationPermissionGuard)
@RequireOrganizationPermission("reports.view", "finance.manage")
export class ReportsController {
  private readonly organizationScope: OrganizationScopeService;

  constructor(
    private readonly reportsService: ReportsService,
    private readonly workspaceContext: WorkspaceContextService,
    private readonly prisma: PrismaService,
  ) {
    this.organizationScope = new OrganizationScopeService(this.prisma);
  }

  @Get("finance")
  async finance(
    @Req() request: RequestWithUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    if (!request.user) throw new UnauthorizedException("No autorizado");
    const resolved = await this.organizationScope.resolveOrganizationScope({
      user: request.user as any,
      requestedOrganizationId: this.workspaceContext.getWorkspaceId(),
      unauthorizedFallback: "personal",
      missingFallback: "personal",
    });
    return this.reportsService.getFinanceReport(resolved.organizationId, {
      from,
      to,
    });
  }
}
