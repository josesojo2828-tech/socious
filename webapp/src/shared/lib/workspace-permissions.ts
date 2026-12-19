/**
 * Maps dashboard routes to the coarse organization permission required to
 * open them. Mirrors `serverapp/src/shared/constants/organization-permissions.ts`.
 */
const PATH_PERMISSIONS: { prefix: string; permission: string }[] = [
  { prefix: "/dashboard/pos", permission: "pos.use" },
  { prefix: "/dashboard/compras", permission: "purchases.manage" },
  { prefix: "/dashboard/ventas", permission: "sales.view" },
  { prefix: "/dashboard/clientes", permission: "clients.manage" },
  { prefix: "/dashboard/proveedores", permission: "suppliers.manage" },
  { prefix: "/dashboard/cobros-pagos", permission: "finance.manage" },
  { prefix: "/dashboard/cuentas-por-cobrar", permission: "finance.manage" },
  { prefix: "/dashboard/cuentas-por-pagar", permission: "finance.manage" },
  { prefix: "/dashboard/finanzas", permission: "finance.manage" },
  { prefix: "/dashboard/caja", permission: "finance.manage" },
  { prefix: "/dashboard/inventario", permission: "inventory.manage" },
  { prefix: "/dashboard/productos", permission: "inventory.manage" },
  { prefix: "/dashboard/materiales", permission: "inventory.manage" },
  { prefix: "/dashboard/reportes", permission: "reports.view" },
  { prefix: "/dashboard/pedidos", permission: "sales.view" },
  { prefix: "/dashboard/tienda", permission: "sales.view" },
  { prefix: "/dashboard/organization", permission: "team.manage" },
  { prefix: "/dashboard/configuracion", permission: "settings.manage" },
  { prefix: "/dashboard/identidad", permission: "settings.manage" },
];

export function permissionForPath(pathname: string): string | null {
  const match = PATH_PERMISSIONS.find((entry) =>
    pathname.startsWith(entry.prefix),
  );
  return match?.permission ?? null;
}

/** No permission list means a legacy workspace: keep the current behavior. */
export function canAccessPath(
  permissions: string[] | null | undefined,
  pathname: string,
): boolean {
  if (!permissions || permissions.length === 0) return true;
  const needed = permissionForPath(pathname);
  if (!needed) return true;
  return permissions.includes(needed);
}
