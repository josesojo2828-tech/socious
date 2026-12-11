/**
 * Workspace scope of an admin subscription change (user detail → "Suscripción
 * y pagos").
 *
 * `Subscription` is unique per `(userId, organizationId)`, so a plan assignment
 * always targets exactly one workspace. Sending no `organizationId` means the
 * PERSONAL workspace — which is how a superadmin renewing the plan of a user
 * who works inside an organization used to leave that organization expired.
 */

export const PERSONAL_SCOPE = "personal";

export interface ScopeOrganization {
  id: string;
  name: string;
  role?: string | null;
}

const ADMIN_ROLES = ["OWNER", "ADMIN", "CLINIC_ADMIN"];

/**
 * Pre-selected workspace: the organization the user administers, else the
 * first one, else the personal workspace.
 */
export function defaultWorkspaceScope(
  organizations: readonly ScopeOrganization[],
): string {
  const administered = organizations.find(
    (org) => org.role != null && ADMIN_ROLES.includes(org.role),
  );
  return administered?.id ?? organizations[0]?.id ?? PERSONAL_SCOPE;
}

/** Request fields selecting the workspace; empty for the personal one. */
export function workspaceScopePayload(
  scope: string,
): { organizationId?: string } {
  return scope === PERSONAL_SCOPE ? {} : { organizationId: scope };
}
