import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/auth_controller.dart';
import '../dashboard/dashboard_page.dart';
import '../inventory/inventory_page.dart';
import '../pos/pos_page.dart';
import '../purchases/purchases_page.dart';
import 'more_page.dart';
import 'shell_tabs.dart';

/// Static presentation for one bottom-bar tab.
class _ShellTabSpec {
  const _ShellTabSpec(this.title, this.icon);

  final String title;
  final IconData icon;
}

const _tabSpecs = <ShellTabId, _ShellTabSpec>{
  ShellTabId.home: _ShellTabSpec('Inicio', Icons.dashboard_outlined),
  ShellTabId.inventory:
      _ShellTabSpec('Inventario', Icons.inventory_2_outlined),
  ShellTabId.pos: _ShellTabSpec('Ventas', Icons.point_of_sale_outlined),
  ShellTabId.purchases: _ShellTabSpec('Compras', Icons.shopping_cart_outlined),
  ShellTabId.more: _ShellTabSpec('Más', Icons.menu),
};

Widget _pageFor(ShellTabId id) {
  switch (id) {
    case ShellTabId.home:
      return const DashboardPage();
    case ShellTabId.inventory:
      return const InventoryPage();
    case ShellTabId.pos:
      return const PosPage();
    case ShellTabId.purchases:
      return const PurchasesPage();
    case ShellTabId.more:
      return const MorePage();
  }
}

/// The authenticated shell: one route with a bottom bar. Nested routes arrive
/// when a deep link needs them; today the tabs are state, not URLs.
///
/// Tabs are role-aware: the active workspace's `permissions` (resolved by the
/// backend per role) decide which modules appear, matching the webapp.
class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({super.key});

  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  ShellTabId _selected = ShellTabId.home;

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    final visible = visibleShellTabs(auth.activeWorkspace?.permissions);
    // A workspace switch can drop the previously selected tab; fall back to
    // Inicio instead of pointing at a module the role cannot use.
    final selected =
        visible.contains(_selected) ? _selected : ShellTabId.home;
    final specs = [for (final id in visible) _tabSpecs[id]!];
    final selectedIndex = visible.indexOf(selected);

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(_tabSpecs[selected]!.title),
            Text(
              auth.activeWorkspace?.name ?? 'Sin espacio',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
          ],
        ),
      ),
      body: IndexedStack(
        index: selectedIndex,
        children: [for (final id in visible) _pageFor(id)],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: selectedIndex,
        onDestinationSelected: (index) =>
            setState(() => _selected = visible[index]),
        destinations: [
          for (final spec in specs)
            NavigationDestination(icon: Icon(spec.icon), label: spec.title),
        ],
      ),
    );
  }
}
