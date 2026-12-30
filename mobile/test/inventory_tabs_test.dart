import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/inventory/data/inventory_api.dart';
import 'package:socius_mobile/src/features/inventory/data/product_models.dart';
import 'package:socius_mobile/src/features/inventory/inventory_page.dart';
import 'package:socius_mobile/src/features/settings/data/settings_api.dart';

ProductSummary _product(
  String id,
  String name, {
  String sku = '',
  double stock = 10,
  bool isService = false,
  bool isComposite = false,
  int? usedIn,
  List<String> usedInNames = const [],
}) => ProductSummary(
  id: id,
  name: name,
  sku: sku,
  unit: 'UND',
  salePriceUSD: 12.5,
  stock: stock,
  taxRate: 0,
  minStock: 1,
  status: 'ACTIVE',
  isService: isService,
  isComposite: isComposite,
  usedIn: usedIn,
  usedInNames: usedInNames,
);

void main() {
  testWidgets('inventory tabs list materials, services and recipes', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(
              useRawMaterials: true,
              useServices: true,
            ),
          ),
          productsProvider.overrideWith(
            (ref, query) async => const ProductPage(
              items: [],
              total: 0,
              page: 1,
              totalPages: 1,
            ),
          ),
          rawMaterialsProvider.overrideWith(
            (ref) async => [
              _product(
                'm1',
                'Pan de hamburguesa',
                sku: 'PAN-1',
                usedIn: 1,
                usedInNames: const ['Hamburguesa'],
              ),
            ],
          ),
          servicesProvider.overrideWith(
            (ref, query) async => ProductPage(
              items: [_product('s1', 'Corte de cabello', sku: 'SRV-1', isService: true)],
              total: 1,
              page: 1,
              totalPages: 1,
            ),
          ),
          recipesProvider.overrideWith(
            (ref) async => [
              _product('r1', 'Hamburguesa clásica', sku: 'HAM-1', isComposite: true),
            ],
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: InventoryPage()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    for (final key in ['productos', 'materiales', 'servicios', 'recetas']) {
      expect(find.byKey(Key('inventory-tab-$key')), findsOneWidget);
    }
    expect(find.byKey(const Key('inventory-tab-pedidos')), findsNothing);

    await tester.ensureVisible(
      find.byKey(const Key('inventory-tab-materiales')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('inventory-tab-materiales')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('materials-search')), findsOneWidget);
    expect(find.text('Pan de hamburguesa'), findsOneWidget);
    expect(find.textContaining('Usado en 1: Hamburguesa'), findsOneWidget);

    await tester.ensureVisible(
      find.byKey(const Key('inventory-tab-servicios')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('inventory-tab-servicios')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('services-search')), findsOneWidget);
    expect(find.text('Corte de cabello'), findsOneWidget);
    expect(find.textContaining('30 min'), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('inventory-tab-recetas')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('inventory-tab-recetas')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('recipes-search')), findsOneWidget);
    expect(find.text('Hamburguesa clásica'), findsOneWidget);
    expect(find.textContaining('Producto · HAM-1'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('tabs for disabled features are hidden', (tester) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(
              useRawMaterials: false,
              useServices: false,
            ),
          ),
          productsProvider.overrideWith(
            (ref, query) async => const ProductPage(
              items: [],
              total: 0,
              page: 1,
              totalPages: 1,
            ),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: InventoryPage()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('inventory-tab-productos')), findsOneWidget);
    expect(find.byKey(const Key('inventory-tab-materiales')), findsNothing);
    expect(find.byKey(const Key('inventory-tab-servicios')), findsNothing);
    expect(find.byKey(const Key('inventory-tab-recetas')), findsNothing);
    expect(find.byKey(const Key('inventory-tab-pedidos')), findsNothing);
    expect(find.byKey(const Key('inventory-search')), findsOneWidget);
  });

  testWidgets('recetas follow useRawMaterials and servicios follows useServices', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(
              useRawMaterials: true,
              useServices: false,
            ),
          ),
          productsProvider.overrideWith(
            (ref, query) async => const ProductPage(
              items: [],
              total: 0,
              page: 1,
              totalPages: 1,
            ),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: InventoryPage()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('inventory-tab-productos')), findsOneWidget);
    expect(find.byKey(const Key('inventory-tab-materiales')), findsOneWidget);
    expect(find.byKey(const Key('inventory-tab-recetas')), findsOneWidget);
    expect(find.byKey(const Key('inventory-tab-servicios')), findsNothing);
    expect(find.byKey(const Key('inventory-tab-pedidos')), findsNothing);
  });
}
