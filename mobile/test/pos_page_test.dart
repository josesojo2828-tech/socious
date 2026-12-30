import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/api/paged.dart';
import 'package:socius_mobile/src/core/exchange/rates.dart';
import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/clients/data/clients_api.dart';
import 'package:socius_mobile/src/features/inventory/data/inventory_api.dart';
import 'package:socius_mobile/src/features/inventory/data/product_models.dart';
import 'package:socius_mobile/src/features/pos/data/pos_api.dart';
import 'package:socius_mobile/src/features/pos/pos_page.dart';

ProductSummary _product(
  String id,
  String name, {
  double stock = 10,
  bool isService = false,
  bool madeToOrder = false,
}) => ProductSummary(
  id: id,
  name: name,
  sku: 'SKU-$id',
  unit: 'UND',
  salePriceUSD: 12.5,
  stock: stock,
  taxRate: 0,
  minStock: 1,
  status: 'ACTIVE',
  isService: isService,
  madeToOrder: madeToOrder,
);

Widget _app({int products = 8, List<ProductSummary>? catalog}) => ProviderScope(
  overrides: [
    paymentOptionsProvider.overrideWith(
      (ref) async => const [
        PaymentOption(
          code: 'cash_usd',
          label: 'Efectivo en dólares',
          currency: 'USD',
        ),
        PaymentOption(
          code: 'transfer_ves',
          label: 'Transferencia bancaria',
          currency: 'VES',
        ),
      ],
    ),
    ratesProvider.overrideWith(
      (ref) async => const RatesSnapshot(rateBcv: 36.5, rateUsdt: 36.4),
    ),
    clientsProvider.overrideWith(
      (ref, query) async => const Paged<ClientSummary>(
        items: [],
        total: 0,
        page: 1,
        totalPages: 1,
      ),
    ),
    posProductsProvider.overrideWith((ref, filter) async {
      final items =
          catalog ?? [for (var i = 0; i < products; i++) _product('$i', 'Producto $i')];
      return ProductPage(
        items: items,
        total: items.length,
        page: 1,
        totalPages: 1,
      );
    }),
  ],
  child: MaterialApp(
    theme: AppTheme.light(),
    home: const Scaffold(body: PosPage()),
  ),
);

Future<void> _smallPhone(WidgetTester tester) async {
  tester.view.physicalSize = const Size(360, 608);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('POS fits a 360x608 body with an empty cart', (tester) async {
    await _smallPhone(tester);

    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('pos-search')), findsOneWidget);
    expect(find.text('Producto 0'), findsOneWidget);
    expect(find.byKey(const Key('pos-view-cart')), findsNothing);
  });

  testWidgets('adding a product shows the total bar and Ver opens the cart', (
    tester,
  ) async {
    await _smallPhone(tester);

    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Producto 0'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('pos-view-cart')), findsOneWidget);
    expect(find.textContaining('BCV'), findsOneWidget);
    expect(find.text('Ver'), findsOneWidget);

    await tester.tap(find.byKey(const Key('pos-view-cart')));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    final sheet = find.byType(BottomSheet);
    expect(sheet, findsOneWidget);
    expect(
      find.descendant(of: sheet, matching: find.text('Carrito')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: sheet, matching: find.text('Producto 0')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: sheet, matching: find.text('Cliente (opcional)')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: sheet, matching: find.byKey(const Key('pos-submit'))),
      findsOneWidget,
    );
    final amount = tester.widget<TextField>(
      find.byKey(const Key('pos-amount')),
    );
    expect(amount.controller?.text, '12.50');

    // Increasing the quantity inside the sheet updates the total and amount.
    await tester.tap(
      find.descendant(
        of: sheet,
        matching: find.byIcon(Icons.add_circle_outline),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(amount.controller?.text, '25.00');
  });

  testWidgets('POS caps the quantity at the product stock', (tester) async {
    await _smallPhone(tester);

    await tester.pumpWidget(
      _app(catalog: [_product('0', 'Producto 0', stock: 2)]),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Producto 0'));
    await tester.pump();
    await tester.tap(find.text('Producto 0'));
    await tester.pumpAndSettle();
    expect(find.textContaining('25,00'), findsOneWidget);

    // A third tap is blocked: only 2 units exist.
    await tester.tap(find.text('Producto 0'));
    await tester.pump();
    expect(find.textContaining('Solo hay 2 UND de Producto 0.'), findsOneWidget);
    // Let the snackbar finish entering, expire, and leave so it does not
    // cover the total bar.
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.textContaining('25,00'), findsOneWidget);

    await tester.tap(find.byKey(const Key('pos-view-cart')));
    await tester.pumpAndSettle();
    final sheet = find.byType(BottomSheet);
    expect(find.textContaining('stock 2'), findsOneWidget);

    // At the limit the + button is disabled; removing one enables it again.
    final increase = find.descendant(
      of: sheet,
      matching: find.byKey(const Key('pos-line-increase')),
    );
    expect(tester.widget<IconButton>(increase).onPressed, isNull);

    await tester.tap(
      find.descendant(
        of: sheet,
        matching: find.byIcon(Icons.remove_circle_outline),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.widget<IconButton>(increase).onPressed, isNotNull);
  });

  testWidgets('Vaciar clears the whole cart after confirmation', (
    tester,
  ) async {
    await _smallPhone(tester);

    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Producto 0'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('pos-view-cart')), findsOneWidget);

    await tester.tap(find.byKey(const Key('pos-view-cart')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('pos-clear-cart')));
    await tester.pumpAndSettle();
    expect(find.text('¿Vaciar el carrito?'), findsOneWidget);

    // Cancelling keeps the cart untouched.
    await tester.tap(find.byKey(const Key('pos-clear-cancel')));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);

    await tester.tap(find.byKey(const Key('pos-clear-cart')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('pos-clear-confirm')));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.byKey(const Key('pos-view-cart')), findsNothing);
  });

  testWidgets('services and made-to-order items are not stock limited', (
    tester,
  ) async {
    await _smallPhone(tester);

    await tester.pumpWidget(
      _app(catalog: [_product('0', 'Servicio', stock: 0, isService: true)]),
    );
    await tester.pumpAndSettle();

    for (var i = 0; i < 3; i += 1) {
      await tester.tap(find.text('Servicio'));
      await tester.pump();
    }
    await tester.pumpAndSettle();
    expect(find.textContaining('37,50'), findsOneWidget);
  });
}
