import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/api_providers.dart';
import '../../orders/data/orders_api.dart';
import '../../settings/data/settings_api.dart';
import '../dashboard_metrics.dart';

double _toDouble(dynamic value) {
  if (value is num) return value.toDouble();
  return double.tryParse('${value ?? ''}') ?? 0;
}

int _toInt(dynamic value) {
  if (value is num) return value.toInt();
  return int.tryParse('${value ?? ''}') ?? 0;
}

DateTime? _toDate(dynamic value) {
  if (value == null) return null;
  return DateTime.tryParse('$value');
}

class ReportAging {
  const ReportAging({
    this.current = 0,
    this.days1to30 = 0,
    this.days31to60 = 0,
    this.over60 = 0,
  });

  final double current;
  final double days1to30;
  final double days31to60;
  final double over60;

  double get total => current + days1to30 + days31to60 + over60;

  factory ReportAging.fromJson(dynamic json) {
    if (json is! Map) return const ReportAging();
    return ReportAging(
      current: _toDouble(json['current']),
      days1to30: _toDouble(json['days1_30']),
      days31to60: _toDouble(json['days31_60']),
      over60: _toDouble(json['over60']),
    );
  }
}

class ReceivableItem {
  const ReceivableItem({
    required this.id,
    required this.saleNumber,
    required this.totalUSD,
    required this.daysOverdue,
    this.issueDate,
    this.clientName,
  });

  final String id;
  final String saleNumber;
  final double totalUSD;
  final int daysOverdue;
  final DateTime? issueDate;
  final String? clientName;

  factory ReceivableItem.fromJson(Map<String, dynamic> json) {
    final client = json['client'];
    return ReceivableItem(
      id: '${json['id']}',
      saleNumber: '${json['saleNumber'] ?? ''}',
      totalUSD: _toDouble(json['totalUSD']),
      daysOverdue: _toInt(json['daysOverdue']),
      issueDate: _toDate(json['issueDate']),
      clientName: client is Map ? client['name'] as String? : null,
    );
  }
}

class PayableItem {
  const PayableItem({
    required this.id,
    required this.purchaseNumber,
    required this.totalUSD,
    required this.daysOverdue,
    this.issueDate,
    this.supplierName,
  });

  final String id;
  final String purchaseNumber;
  final double totalUSD;
  final int daysOverdue;
  final DateTime? issueDate;
  final String? supplierName;

  factory PayableItem.fromJson(Map<String, dynamic> json) {
    final supplier = json['supplier'];
    return PayableItem(
      id: '${json['id']}',
      purchaseNumber: '${json['purchaseNumber'] ?? ''}',
      totalUSD: _toDouble(json['totalUSD']),
      daysOverdue: _toInt(json['daysOverdue']),
      issueDate: _toDate(json['issueDate']),
      supplierName: supplier is Map ? supplier['name'] as String? : null,
    );
  }
}

class SalesReport {
  const SalesReport({
    this.issuedCount = 0,
    this.issuedTotalUSD = 0,
    this.aging = const ReportAging(),
    this.openItems = const [],
  });

  final int issuedCount;
  final double issuedTotalUSD;
  final ReportAging aging;
  final List<ReceivableItem> openItems;

  static const SalesReport empty = SalesReport();

  factory SalesReport.fromJson(Map<String, dynamic> json) {
    final issued = json['issued'];
    final rawItems = json['openItems'];
    return SalesReport(
      issuedCount: issued is Map ? _toInt(issued['count']) : 0,
      issuedTotalUSD: issued is Map ? _toDouble(issued['totalUSD']) : 0,
      aging: ReportAging.fromJson(json['aging']),
      openItems: rawItems is List
          ? rawItems
                .whereType<Map<String, dynamic>>()
                .map(ReceivableItem.fromJson)
                .toList(growable: false)
          : const [],
    );
  }
}

class PurchasesReport {
  const PurchasesReport({
    this.aging = const ReportAging(),
    this.openItems = const [],
  });

  final ReportAging aging;
  final List<PayableItem> openItems;

  static const PurchasesReport empty = PurchasesReport();

  factory PurchasesReport.fromJson(Map<String, dynamic> json) {
    final rawItems = json['openItems'];
    return PurchasesReport(
      aging: ReportAging.fromJson(json['aging']),
      openItems: rawItems is List
          ? rawItems
                .whereType<Map<String, dynamic>>()
                .map(PayableItem.fromJson)
                .toList(growable: false)
          : const [],
    );
  }
}

class SaleDateRow {
  const SaleDateRow({required this.id, this.issueDate});

  final String id;
  final DateTime? issueDate;

  factory SaleDateRow.fromJson(Map<String, dynamic> json) => SaleDateRow(
    id: '${json['id']}',
    issueDate: _toDate(json['issueDate']),
  );
}

/// Everything the home dashboard shows, loaded in parallel.
class DashboardData {
  const DashboardData({
    required this.todayCount,
    required this.todayUSD,
    required this.yesterdayUSD,
    required this.receivableTotal,
    required this.receivables,
    required this.payableTotal,
    required this.payables,
    required this.pendingOrders,
    required this.recentOrders,
    required this.heat,
    required this.hasOrders,
  });

  final int todayCount;
  final double todayUSD;
  final double yesterdayUSD;
  final double receivableTotal;
  final List<ReceivableItem> receivables;
  final double payableTotal;
  final List<PayableItem> payables;
  final int pendingOrders;
  final List<OrderSummary> recentOrders;
  final WeekHeat heat;
  final bool hasOrders;

  double? get deltaPct => percentDelta(todayUSD, yesterdayUSD);
}

class DashboardApi {
  DashboardApi(this._client);

  final ApiClient _client;

  Future<SalesReport> salesReport({String? from, String? to}) async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/sales/report',
      query: {'from': ?from, 'to': ?to},
    );
    return SalesReport.fromJson(data);
  }

  Future<PurchasesReport> purchasesReport() async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/purchases/report',
    );
    return PurchasesReport.fromJson(data);
  }

  /// Up to 500 sales since [from] (5 pages of 100) for the 4-week heat grid.
  Future<List<SaleDateRow>> salesSince(String from) async {
    const limit = 100;
    final first = await _client.get<Map<String, dynamic>>(
      '/api/sales',
      query: {'from': from, 'limit': limit, 'page': 1},
    );
    final rows = <SaleDateRow>[];
    final firstList = first['list'];
    if (firstList is List) {
      rows.addAll(
        firstList
            .whereType<Map<String, dynamic>>()
            .map(SaleDateRow.fromJson),
      );
    }
    final extraPages = (_toInt(first['totalPages']) - 1).clamp(0, 4);
    if (extraPages > 0) {
      final pages = await Future.wait([
        for (var page = 2; page <= extraPages + 1; page += 1)
          _client.get<Map<String, dynamic>>(
            '/api/sales',
            query: {'from': from, 'limit': limit, 'page': page},
          ),
      ]);
      for (final page in pages) {
        final list = page['list'];
        if (list is List) {
          rows.addAll(
            list.whereType<Map<String, dynamic>>().map(SaleDateRow.fromJson),
          );
        }
      }
    }
    return rows;
  }
}

final dashboardApiProvider = Provider<DashboardApi>((ref) {
  return DashboardApi(ref.watch(apiClientProvider));
});

final dashboardProvider = FutureProvider.autoDispose<DashboardData>((ref) async {
  final api = ref.watch(dashboardApiProvider);
  final ordersApi = ref.watch(ordersApiProvider);

  // The plan decides which widgets exist: Básico has no ORDERS tray.
  var planModules = const <String>[];
  try {
    final settings = await ref.watch(tenantSettingsProvider.future);
    planModules = settings.planModules;
  } catch (_) {
    // Settings unavailable: render the dashboard without plan-gated widgets.
  }
  final hasOrders = planModules.contains('ORDERS');

  final now = DateTime.now();
  final todayKey = localDayKey(now);
  final yesterdayKey = isoDaysAgo(1, now);

  Future<T> safe<T>(Future<T> Function() run, T fallback) async {
    try {
      return await run();
    } catch (_) {
      return fallback;
    }
  }

  final todayFuture = safe(
    () => api.salesReport(
      from: dayStartIso(todayKey),
      to: dayEndIso(todayKey),
    ),
    SalesReport.empty,
  );
  final yesterdayFuture = safe(
    () => api.salesReport(
      from: dayStartIso(yesterdayKey),
      to: dayEndIso(yesterdayKey),
    ),
    SalesReport.empty,
  );
  final arFuture = safe(api.salesReport, SalesReport.empty);
  final apFuture = safe(api.purchasesReport, PurchasesReport.empty);
  final pendingOrdersFuture = hasOrders
      ? safe(() async => (await ordersApi.list(status: 'PENDING', limit: 1)).total, 0)
      : Future.value(0);
  final recentOrdersFuture = hasOrders
      ? safe(
          () async => (await ordersApi.list(limit: 5)).items,
          const <OrderSummary>[],
        )
      : Future.value(const <OrderSummary>[]);
  final salesSinceFuture = safe(
    () => api.salesSince(isoDaysAgo(27, now)),
    const <SaleDateRow>[],
  );

  final today = await todayFuture;
  final yesterday = await yesterdayFuture;
  final ar = await arFuture;
  final ap = await apFuture;
  final pendingOrders = await pendingOrdersFuture;
  final recentOrders = await recentOrdersFuture;
  final salesRows = await salesSinceFuture;

  final receivables = [...ar.openItems]
    ..sort(
      (a, b) => (b.issueDate ?? DateTime(0)).compareTo(
        a.issueDate ?? DateTime(0),
      ),
    );
  final payables = [...ap.openItems]
    ..sort(
      (a, b) => (b.issueDate ?? DateTime(0)).compareTo(
        a.issueDate ?? DateTime(0),
      ),
    );

  final heat = buildWeekHeat(
    [
      for (final row in salesRows)
        if (row.issueDate != null) row.issueDate!,
    ],
    now: now,
  );

  return DashboardData(
    todayCount: today.issuedCount,
    todayUSD: today.issuedTotalUSD,
    yesterdayUSD: yesterday.issuedTotalUSD,
    receivableTotal: ar.aging.total,
    receivables: receivables,
    payableTotal: ap.aging.total,
    payables: payables,
    pendingOrders: pendingOrders,
    recentOrders: recentOrders,
    heat: heat,
    hasOrders: hasOrders,
  );
});
