/// Shell navigation gated by the coarse organization permissions the backend
/// resolves per workspace (`GET /api/organizations/my-workspaces` →
/// `permissions`, same map the webapp uses in `workspace-permissions.ts`).
///
/// A workspace without a permission list (legacy/unknown) stays unrestricted,
/// matching `canAccessPath` on the webapp.
enum ShellTabId { home, inventory, pos, purchases, more }

const String _inventoryPermission = "inventory.manage";
const String _posPermission = "pos.use";
const String _purchasesPermission = "purchases.manage";

List<ShellTabId> visibleShellTabs(List<String>? permissions) {
  final unrestricted = permissions == null || permissions.isEmpty;
  bool allowed(String permission) =>
      unrestricted || permissions.contains(permission);

  return [
    ShellTabId.home,
    if (allowed(_inventoryPermission)) ShellTabId.inventory,
    if (allowed(_posPermission)) ShellTabId.pos,
    if (allowed(_purchasesPermission)) ShellTabId.purchases,
    ShellTabId.more,
  ];
}

/// Extra surfaces reachable from "Más".
bool canManageClients(List<String>? permissions) =>
    permissions == null ||
    permissions.isEmpty ||
    permissions.contains("clients.manage");

bool canManageSuppliers(List<String>? permissions) =>
    permissions == null ||
    permissions.isEmpty ||
    permissions.contains("suppliers.manage");

bool canManageSettings(List<String>? permissions) =>
    permissions == null ||
    permissions.isEmpty ||
    permissions.contains("settings.manage");
