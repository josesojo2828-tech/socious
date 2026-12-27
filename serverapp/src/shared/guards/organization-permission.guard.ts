import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaService } from "nestjs-prisma";
import { ORGANIZATION_PERMISSION_KEY } from "src/shared/decorators/require-organization-permission.decorator";
import { IS_PUBLIC_KEY } from "src/shared/decorators/public.decorator";
import {
  GLOBAL_ROLE_NAMES,
  normalizeOrganizationId,
} from "src/shared/services/organization-scope.service";
import {
  permissionsForRole,
  type OrganizationPermission,
} from "src/shared/constants/organization-permissions";
import type { RequestWithUser } from "src/shared/types/server.type";

/**
 * Server-side counterpart of the webapp's `workspace-permissions.ts`.
 *
 * Tenant ERP controllers must not rely on the UI to hide forbidden actions:
 * this guard resolves the requested organization from `x-workspace-id`,
 * loads the caller's ACTIVE membership and checks the role's coarse
 * permissions. Platform ADMIN/SUPERADMIN keep global access.
 */
@Injectable()
export class OrganizationPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<OrganizationPermission[]>(
      ORGANIZATION_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const request = context
      .switchToHttp()
      .getRequest<RequestWithUser & { headers: Record<string, unknown> }>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("No autorizado");

    const permitName = user.permits?.name;
    if (
      permitName &&
      (GLOBAL_ROLE_NAMES as readonly string[]).includes(permitName)
    ) {
      return true;
    }

    const header = request.headers?.["x-workspace-id"];
    const rawWorkspace = Array.isArray(header) ? header[0] : header;
    const organizationId = normalizeOrganizationId(
      typeof rawWorkspace === "string" ? rawWorkspace : null,
    );
    if (!organizationId) {
      throw new ForbiddenException(
        "Selecciona una organización para realizar esta acción.",
      );
    }

    const membership = await this.prisma.organizationMember.findFirst({
      where: {
        userId: user.id,
        organizationId,
        status: "ACTIVE",
      },
      select: { role: true },
    });
    if (!membership) {
      throw new ForbiddenException("No perteneces a esta organización.");
    }

    const granted = permissionsForRole(membership.role);
    const allowed = required.some((permission) =>
      granted.includes(permission),
    );
    if (!allowed) {
      throw new ForbiddenException(
        "Tu rol no tiene permiso para realizar esta acción.",
      );
    }

    return true;
  }
}
