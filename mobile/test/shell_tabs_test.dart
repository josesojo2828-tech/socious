import 'package:flutter_test/flutter_test.dart';
import 'package:socius_mobile/src/features/shell/shell_tabs.dart';

void main() {
  group('visibleShellTabs', () {
    test('legacy workspace without permissions keeps every tab', () {
      expect(visibleShellTabs(null), [
        ShellTabId.home,
        ShellTabId.inventory,
        ShellTabId.pos,
        ShellTabId.purchases,
        ShellTabId.more,
      ]);
      expect(visibleShellTabs(const []), visibleShellTabs(null));
    });

    test('OWNER/ADMIN sees the full bar', () {
      const all = [
        'dashboard.view',
        'pos.use',
        'purchases.manage',
        'sales.view',
        'clients.manage',
        'suppliers.manage',
        'finance.manage',
        'inventory.manage',
        'reports.view',
        'team.manage',
        'settings.manage',
      ];

      expect(visibleShellTabs(all), [
        ShellTabId.home,
        ShellTabId.inventory,
        ShellTabId.pos,
        ShellTabId.purchases,
        ShellTabId.more,
      ]);
    });

    test('CASHIER only gets Home, Ventas and Más', () {
      const cashier = [
        'dashboard.view',
        'pos.use',
        'sales.view',
        'clients.manage',
        'finance.manage',
      ];

      expect(visibleShellTabs(cashier), [
        ShellTabId.home,
        ShellTabId.pos,
        ShellTabId.more,
      ]);
    });

    test('SELLER only gets Home, Ventas and Más', () {
      const seller = [
        'dashboard.view',
        'pos.use',
        'sales.view',
        'clients.manage',
      ];

      expect(visibleShellTabs(seller), [
        ShellTabId.home,
        ShellTabId.pos,
        ShellTabId.more,
      ]);
    });

    test('WAREHOUSE gets Home, Inventario, Compras and Más (no Ventas)', () {
      const warehouse = [
        'dashboard.view',
        'purchases.manage',
        'suppliers.manage',
        'inventory.manage',
      ];

      expect(visibleShellTabs(warehouse), [
        ShellTabId.home,
        ShellTabId.inventory,
        ShellTabId.purchases,
        ShellTabId.more,
      ]);
    });

    test('HOME and MÁS stay visible even when the role has no module grant',
        () {
      const viewOnly = ['dashboard.view'];

      expect(visibleShellTabs(viewOnly), [ShellTabId.home, ShellTabId.more]);
    });
  });

  group('MorePage entry gates', () {
    test('legacy/empty permissions keep every entry', () {
      expect(canManageClients(null), isTrue);
      expect(canManageSuppliers(const []), isTrue);
      expect(canManageSettings(const []), isTrue);
    });

    test('each entry follows its backend permission key', () {
      expect(canManageClients(['clients.manage']), isTrue);
      expect(canManageClients(['pos.use']), isFalse);
      expect(canManageSuppliers(['suppliers.manage']), isTrue);
      expect(canManageSuppliers(['clients.manage']), isFalse);
      expect(canManageSettings(['settings.manage']), isTrue);
      expect(canManageSettings(['clients.manage']), isFalse);
    });
  });
}
