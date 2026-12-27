import { SetMetadata } from "@nestjs/common";
import type { OrganizationPermission } from "src/shared/constants/organization-permissions";

export const ORGANIZATION_PERMISSION_KEY = "organizationPermissions";

/**
 * Requires the caller to hold at least one of the given coarse organization
 * permissions (resolved from `OrganizationMember.role`). Platform admins
 * (ADMIN/SUPERADMIN) bypass the check, same as `OrganizationScopeService`.
 */
export const RequireOrganizationPermission = (
  ...permissions: OrganizationPermission[]
) => SetMetadata(ORGANIZATION_PERMISSION_KEY, permissions);
