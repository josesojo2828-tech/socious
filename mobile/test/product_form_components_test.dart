import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/inventory/data/categories_api.dart';
import 'package:socius_mobile/src/features/inventory/data/inventory_api.dart';
import 'package:socius_mobile/src/features/inventory/data/product_models.dart';
import 'package:socius_mobile/src/features/inventory/product_form_page.dart';
import 'package:socius_mobile/src/features/settings/data/settings_api.dart';
import 'package:socius_mobile/src/features/suppliers/data/suppliers_api.dart';

const _material = ProductSummary(
  id: 'm1',
  name: 'Pan',
  sku: 'PAN-1',
  unit: 'UND',
  salePriceUSD: 0,
  stock: 5,
  taxRate: 0,
  minStock: 0,
  status: 'ACTIVE',
  isRawMaterial: true,
);

class _FakeInventoryApi implements InventoryApi {
  final List<Map<String, dynamic>> createBodies = [];
  final List<Map<String, dynamic>> updateBodies = [];

  ProductSummary _saved(Map<String, dynamic> body) => ProductSummary(
    id: 'p-new',
    name: '${body['name']}',
    sku: '${body['sku'] ?? ''}',
    unit: '${body['unit'] ?? 'UND'}',
    salePriceUSD: (body['salePriceUSD'] as num?)?.toDouble() ?? 0,
    stock: 0,
    taxRate: 0,
    minStock: 0,
    status: 'ACTIVE',
    isRawMaterial: body['isRawMaterial'] == true,
    isService: body['isService'] == true,
  );

  @override
  Future<ProductSummary> create(Map<String, dynamic> body) async {
    createBodies.add(body);
    return _saved(body);
  }

  @override
  Future<ProductSummary> update(String id, Map<String, dynamic> body) async {
    updateBodies.add(body);
    return _saved(body);
  }

  @override
  Future<ProductPage> search({
    String? q,
    String? kind,
    String? stockStatus,
    bool? excludeRawMaterials,
    bool? isService,
    bool? isRawMaterial,
    int page = 1,
    int limit = 30,
  }) async => const ProductPage(items: [], total: 0, page: 1, totalPages: 1);

  @override
  Future<ProductSummary> byId(String id) async => throw UnimplementedError();

  @override
  Future<List<String>> units() async => const ['UND'];

  @override
  Future<List<ProductSummary>> rawMaterials() async => const [_material];

  @override
  Future<List<ProductSummary>> recipes() async => const [];
}

List<Override> _overrides(_FakeInventoryApi api) => [
  tenantSettingsProvider.overrideWith(
    (ref) async => const TenantSettingsView(useRawMaterials: true),
  ),
  categoryOptionsProvider.overrideWith(
    (ref) async => const <CategoryOption>[],
  ),
  supplierOptionsProvider.overrideWith(
    (ref) async => const <SupplierSummary>[],
  ),
  unitOptionsProvider.overrideWith((ref) async => const ['UND']),
  rawMaterialsProvider.overrideWith((ref) async => const [_material]),
  inventoryApiProvider.overrideWithValue(api),
];

Future<void> _openForm(
  WidgetTester tester,
  Widget form,
  List<Override> overrides,
) async {
  tester.view.physicalSize = const Size(400, 1400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  await tester.pumpWidget(
    ProviderScope(
      overrides: overrides,
      child: MaterialApp(
        theme: AppTheme.light(),
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => form),
                ),
                child: const Text('abrir'),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('abrir'));
  await tester.pumpAndSettle();
}

Finder _quantityField() => find.byWidgetPredicate(
  (widget) =>
      widget is TextField && widget.decoration?.labelText == 'Cantidad',
);

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('product form creates a recipe with components', (tester) async {
    final api = _FakeInventoryApi();
    await _openForm(
      tester,
      const ProductFormPage(),
      _overrides(api),
    );

    await tester.enterText(
      find.byKey(const Key('product-name')),
      'Hamburguesa',
    );
    await tester.enterText(
      find.byKey(const Key('product-sale-price')),
      '5',
    );

    await _tap(tester, find.byKey(const Key('product-add-component')));
    expect(find.text('COMPONENTES (RECETA)'), findsOneWidget);
    expect(_quantityField(), findsOneWidget);
    await tester.enterText(_quantityField(), '2.5');

    await _tap(tester, find.text('Crear producto'));

    expect(api.createBodies, hasLength(1));
    expect(api.createBodies.single['name'], 'Hamburguesa');
    expect(api.createBodies.single['components'], [
      {'componentId': 'm1', 'quantity': 2.5},
    ]);
  });

  testWidgets('editing a product can clear its recipe components', (
    tester,
  ) async {
    final api = _FakeInventoryApi();
    const initial = ProductSummary(
      id: 'p1',
      name: 'Hamburguesa',
      sku: 'HAM-1',
      unit: 'UND',
      salePriceUSD: 5,
      stock: 0,
      taxRate: 0,
      minStock: 0,
      status: 'ACTIVE',
      isComposite: true,
      components: [
        ProductComponentRow(
          componentId: 'm1',
          quantity: 2,
          componentName: 'Pan',
          unit: 'UND',
        ),
      ],
    );

    await _openForm(
      tester,
      const ProductFormPage(initial: initial),
      _overrides(api),
    );

    expect(find.text('COMPONENTES (RECETA)'), findsOneWidget);
    expect(tester.widget<TextField>(_quantityField()).controller?.text, '2');

    await _tap(tester, find.byIcon(Icons.delete_outline));
    expect(_quantityField(), findsNothing);

    await _tap(tester, find.text('Guardar cambios'));

    expect(api.updateBodies, hasLength(1));
    expect(api.updateBodies.single['components'], isEmpty);
  });

  testWidgets('material preset creates a raw material without a sale price', (
    tester,
  ) async {
    final api = _FakeInventoryApi();
    await _openForm(
      tester,
      const ProductFormPage(preset: ProductPreset.material),
      _overrides(api),
    );

    expect(find.text('Nuevo material'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('product-name')), 'Pan');
    await _tap(tester, find.text('Crear material'));

    expect(api.createBodies, hasLength(1));
    expect(api.createBodies.single['name'], 'Pan');
    expect(api.createBodies.single['isRawMaterial'], isTrue);
  });
}
