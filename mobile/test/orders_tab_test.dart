import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/inventory/data/inventory_api.dart';
import 'package:socius_mobile/src/features/inventory/data/product_models.dart';
import 'package:socius_mobile/src/features/inventory/inventory_page.dart';
import 'package:socius_mobile/src/features/orders/data/orders_api.dart';
import 'package:socius_mobile/src/features/settings/data/settings_api.dart';

OrderSummary _order({
  String status = 'PENDING',
  String? saleId,
  String? saleNumber,
  DateTime? shippedAt,
  String? trackingNumber,
}) => OrderSummary(
  id: 'o1',
  orderNumber: 'P-00007',
  customerName: 'Luis Gómez',
  totalUSD: 45,
  status: status,
  fulfillmentType: 'DELIVERY',
  coordination: 'WHATSAPP',
  createdAt: DateTime(2026, 12, 30),
  customerPhone: '0414-1234567',
  customerEmail: 'luis@example.com',
  customerAddress: 'Av. Principal 123',
  saleId: saleId,
  saleNumber: saleNumber,
  shippedAt: shippedAt,
  trackingNumber: trackingNumber,
  items: const [
    OrderItem(
      id: 'i1',
      productName: 'Café 1kg',
      quantity: 2,
      priceUSD: 22.5,
      totalUSD: 45,
    ),
  ],
);

class _FakeOrdersApi implements OrdersApi {
  _FakeOrdersApi(this.detail);

  OrderSummary detail;
  final List<Map<String, Object?>> listCalls = [];
  final List<String> statusCalls = [];
  final List<String> convertCalls = [];
  final List<Map<String, Object?>> shipCalls = [];

  @override
  Future<OrderPage> list({
    int page = 1,
    int limit = 20,
    String? status,
    String? q,
  }) async {
    listCalls.add({'page': page, 'limit': limit, 'status': status, 'q': q});
    final matches = status == null || status == detail.status;
    final items = matches ? [detail] : <OrderSummary>[];
    return OrderPage(items: items, total: items.length, page: 1, totalPages: 1);
  }

  @override
  Future<OrderSummary> byId(String id) async => detail;

  @override
  Future<void> updateStatus(String id, String status) async {
    statusCalls.add('$id:$status');
    detail = _copy(status: status);
  }

  @override
  Future<void> ship(
    String id, {
    String? trackingNumber,
    DateTime? shippedAt,
  }) async {
    shipCalls.add({
      'id': id,
      'trackingNumber': trackingNumber,
      'shippedAt': shippedAt?.toIso8601String(),
    });
    detail = _copy(
      shippedAt: shippedAt ?? DateTime(2026, 12, 30),
      trackingNumber: trackingNumber,
      keepTracking: trackingNumber != null,
    );
  }

  @override
  Future<String?> convert(String id) async {
    convertCalls.add(id);
    detail = _copy(saleId: 's1', saleNumber: 'V-00099');
    return 'V-00099';
  }

  OrderSummary _copy({
    String? status,
    String? saleId,
    String? saleNumber,
    DateTime? shippedAt,
    String? trackingNumber,
    bool keepTracking = false,
  }) => OrderSummary(
    id: detail.id,
    orderNumber: detail.orderNumber,
    customerName: detail.customerName,
    totalUSD: detail.totalUSD,
    status: status ?? detail.status,
    fulfillmentType: detail.fulfillmentType,
    coordination: detail.coordination,
    createdAt: detail.createdAt,
    customerPhone: detail.customerPhone,
    customerEmail: detail.customerEmail,
    customerAddress: detail.customerAddress,
    saleId: saleId ?? detail.saleId,
    saleNumber: saleNumber ?? detail.saleNumber,
    shippedAt: shippedAt ?? detail.shippedAt,
    trackingNumber: keepTracking
        ? trackingNumber
        : (trackingNumber ?? detail.trackingNumber),
    items: detail.items,
  );
}

void main() {
  testWidgets('inventory exposes the Pedidos tab when the plan has ORDERS', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final fake = _FakeOrdersApi(_order());

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(planModules: ['ORDERS']),
          ),
          productsProvider.overrideWith(
            (ref, query) async => const ProductPage(
              items: [],
              total: 0,
              page: 1,
              totalPages: 1,
            ),
          ),
          ordersApiProvider.overrideWithValue(fake),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: InventoryPage()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Productos'), findsOneWidget);
    expect(find.text('Pedidos'), findsOneWidget);
    expect(find.byKey(const Key('inventory-search')), findsOneWidget);

    await tester.ensureVisible(find.text('Pedidos'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pedidos'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('orders-search')), findsOneWidget);
    expect(find.text('P-00007'), findsOneWidget);
    expect(find.text('Luis Gómez'), findsOneWidget);
    expect(find.text('Pendiente'), findsWidgets);
    expect(fake.listCalls.last['status'], isNull);
    expect(fake.listCalls.last['page'], 1);

    await tester.tap(find.byKey(const Key('orders-status-PENDING')));
    await tester.pumpAndSettle();
    expect(fake.listCalls.last['status'], 'PENDING');
    expect(find.text('P-00007'), findsOneWidget);

    await tester.tap(find.byKey(const Key('orders-status-all')));
    await tester.pumpAndSettle();
    expect(fake.listCalls.last['status'], isNull);
    expect(find.text('P-00007'), findsOneWidget);

    // Open the detail page.
    await tester.tap(find.text('P-00007'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('CONTACTO'), findsOneWidget);
    expect(find.text('ARTÍCULOS'), findsOneWidget);
    expect(find.textContaining('Café 1kg'), findsOneWidget);
    expect(find.byKey(const Key('order-convert')), findsOneWidget);
    expect(find.byKey(const Key('order-status-CONFIRMED')), findsOneWidget);
    expect(find.byKey(const Key('order-status-CANCELLED')), findsOneWidget);
    expect(
      find.text('Confirmá el pedido antes de despacharlo.'),
      findsOneWidget,
    );

    // Advance the state machine.
    await tester.ensureVisible(
      find.byKey(const Key('order-status-CONFIRMED')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('order-status-CONFIRMED')));
    await tester.pumpAndSettle();
    expect(fake.statusCalls, ['o1:CONFIRMED']);
    expect(fake.detail.status, 'CONFIRMED');
    expect(find.byKey(const Key('order-ship')), findsOneWidget);

    // Convert into a sale.
    await tester.ensureVisible(find.byKey(const Key('order-convert')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('order-convert')));
    await tester.pumpAndSettle();
    expect(fake.convertCalls, ['o1']);
    expect(find.text('Venta generada'), findsOneWidget);
    expect(find.text('V-00099'), findsOneWidget);
    expect(find.byKey(const Key('order-convert')), findsNothing);

    // Dispatch with tracking number.
    await tester.ensureVisible(find.byKey(const Key('order-tracking')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('order-tracking')), 'TRK-1');
    await tester.ensureVisible(find.byKey(const Key('order-ship')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('order-ship')));
    await tester.pumpAndSettle();
    expect(fake.shipCalls.single['trackingNumber'], 'TRK-1');
    expect(find.textContaining('Despachado el'), findsOneWidget);
    expect(find.textContaining('TRK-1'), findsOneWidget);
  });

  testWidgets('inventory keeps only Productos without the ORDERS module', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 608);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(),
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
    expect(find.text('Pedidos'), findsNothing);
    expect(find.byKey(const Key('inventory-search')), findsOneWidget);
  });
}
