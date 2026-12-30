import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/dashboard/dashboard_metrics.dart';
import 'package:socius_mobile/src/features/dashboard/dashboard_page.dart';
import 'package:socius_mobile/src/features/dashboard/data/dashboard_api.dart';
import 'package:socius_mobile/src/features/orders/data/orders_api.dart';

DashboardData _data({bool hasOrders = true}) {
  final now = DateTime(2026, 12, 30, 10);
  return DashboardData(
    todayCount: 3,
    todayUSD: 150.5,
    yesterdayUSD: 100,
    receivableTotal: 245,
    receivables: [
      ReceivableItem(
        id: 'r1',
        saleNumber: 'V-00012',
        totalUSD: 120.5,
        daysOverdue: 5,
        issueDate: now,
        clientName: 'Ana Pérez',
      ),
    ],
    payableTotal: 80,
    payables: [
      PayableItem(
        id: 'p1',
        purchaseNumber: 'C-00002',
        totalUSD: 80,
        daysOverdue: 0,
        issueDate: now,
        supplierName: 'Distribuidora X',
      ),
    ],
    pendingOrders: 4,
    recentOrders: const [
      OrderSummary(
        id: 'o1',
        orderNumber: 'P-00007',
        customerName: 'Luis Gómez',
        totalUSD: 45,
        status: 'PENDING',
        fulfillmentType: 'DELIVERY',
        coordination: 'WHATSAPP',
      ),
    ],
    heat: buildWeekHeat([now], now: now),
    hasOrders: hasOrders,
  );
}

Widget _app(DashboardData data) => ProviderScope(
  overrides: [dashboardProvider.overrideWith((ref) async => data)],
  child: MaterialApp(
    theme: AppTheme.light(),
    home: const Scaffold(body: DashboardPage()),
  ),
);

void main() {
  testWidgets('home shows the four KPIs, the sales chart and the tables', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(_data()));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('VENTAS HOY'), findsOneWidget);
    expect(find.text('CUENTAS POR COBRAR'), findsOneWidget);
    expect(find.text('CUENTAS POR PAGAR'), findsOneWidget);
    expect(find.text('PEDIDOS PENDIENTES'), findsOneWidget);
    expect(find.textContaining('150,50'), findsOneWidget);
    expect(find.textContaining('245,00'), findsOneWidget);
    expect(find.textContaining('80,00'), findsWidgets);
    expect(find.text('4'), findsWidgets);

    // Tables.
    expect(find.text('Cuentas por cobrar'), findsOneWidget);
    expect(find.text('V-00012'), findsOneWidget);
    expect(find.text('Ana Pérez'), findsOneWidget);
    expect(find.text('5d'), findsOneWidget);
    expect(find.text('Cuentas por pagar'), findsOneWidget);
    expect(find.text('C-00002'), findsOneWidget);
    expect(find.text('Distribuidora X'), findsOneWidget);
    expect(find.text('al día'), findsOneWidget);
    expect(find.text('Pedidos'), findsOneWidget);
    expect(find.text('P-00007'), findsOneWidget);
    expect(find.text('Luis Gómez'), findsOneWidget);

    // Chart defaults to the heat grid and switches to the line chart.
    expect(find.byKey(const Key('sales-heat-grid')), findsOneWidget);
    expect(find.byKey(const Key('sales-line-chart')), findsNothing);
    expect(find.text('Lun'), findsOneWidget);

    await tester.tap(find.byKey(const Key('sales-view-line')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('sales-line-chart')), findsOneWidget);
    expect(find.byKey(const Key('sales-heat-grid')), findsNothing);

    await tester.tap(find.byKey(const Key('sales-view-grid')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('sales-heat-grid')), findsOneWidget);
  });

  testWidgets('home hides orders widgets when the plan has no ORDERS', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(_data(hasOrders: false)));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('PEDIDOS PENDIENTES'), findsNothing);
    expect(find.text('Pedidos'), findsNothing);
    expect(find.text('CUENTAS POR COBRAR'), findsOneWidget);
  });
}
