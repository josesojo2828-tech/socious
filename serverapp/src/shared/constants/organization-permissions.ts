/**
 * Coarse organization permissions for the first staff-permissions pass.
 * Roles are stored on `OrganizationMember.role`; this map is the single
 * source of truth for what each role can see in the dashboard shell.
 */
export const ORGANIZATION_PERMISSIONS = [
  "dashboard.view",
  "pos.use",
  "purchases.manage",
  "sales.view",
  "clients.manage",
  "suppliers.manage",
  "finance.manage",
  "inventory.manage",
  "reports.view",
  "team.manage",
  "settings.manage",
] as const;

export type OrganizationPermission = (typeof ORGANIZATION_PERMISSIONS)[number];

const ALL: OrganizationPermission[] = [...ORGANIZATION_PERMISSIONS];

const OPERATIONS: OrganizationPermission[] = [
  "dashboard.view",
  "pos.use",
  "purchases.manage",
  "sales.view",
  "clients.manage",
  "suppliers.manage",
  "finance.manage",
  "inventory.manage",
  "reports.view",
];

export const ROLE_PERMISSIONS: Record<string, OrganizationPermission[]> = {
  OWNER: ALL,
  ADMIN: ALL,
  CLINIC_ADMIN: ALL,
  MANAGER: OPERATIONS,
  CLINIC_MANAGER: OPERATIONS,
  CASHIER: [
    "dashboard.view",
    "pos.use",
    "sales.view",
    "clients.manage",
    "finance.manage",
  ],
  SELLER: ["dashboard.view", "pos.use", "sales.view", "clients.manage"],
  WAREHOUSE: [
    "dashboard.view",
    "purchases.manage",
    "suppliers.manage",
    "inventory.manage",
  ],
  NUTRITIONIST: ["dashboard.view", "sales.view", "clients.manage"],
  RECEPTIONIST: [
    "dashboard.view",
    "pos.use",
    "sales.view",
    "clients.manage",
    "finance.manage",
  ],
};

/** Roles that can be assigned to newly created staff from the team screen. */
export const CREATABLE_STAFF_ROLES = [
  "ADMIN",
  "MANAGER",
  "CASHIER",
  "SELLER",
  "WAREHOUSE",
] as const;

export function permissionsForRole(
  role: string | null | undefined,
): OrganizationPermission[] {
  return [...(ROLE_PERMISSIONS[role ?? ""] ?? [])];
}
