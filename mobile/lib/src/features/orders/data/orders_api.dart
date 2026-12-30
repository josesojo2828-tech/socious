import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/api_providers.dart';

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

class OrderItem {
  const OrderItem({
    required this.id,
    required this.productName,
    required this.quantity,
    required this.priceUSD,
    required this.totalUSD,
  });

  final String id;
  final String productName;
  final double quantity;
  final double priceUSD;
  final double totalUSD;

  factory OrderItem.fromJson(Map<String, dynamic> json) => OrderItem(
    id: '${json['id']}',
    productName: '${json['productName'] ?? 'Producto'}',
    quantity: _toDouble(json['quantity']),
    priceUSD: _toDouble(json['priceUSD']),
    totalUSD: _toDouble(json['totalUSD']),
  );
}

/// One storefront/POS order as returned by `GET /api/orders` (list rows omit
/// `sale`; the detail endpoint adds it).
class OrderSummary {
  const OrderSummary({
    required this.id,
    required this.orderNumber,
    required this.customerName,
    required this.totalUSD,
    required this.status,
    required this.fulfillmentType,
    required this.coordination,
    this.createdAt,
    this.agencyName,
    this.shippedAt,
    this.customerPhone,
    this.customerEmail,
    this.customerAddress,
    this.trackingNumber,
    this.saleId,
    this.saleNumber,
    this.notes,
    this.items = const [],
  });

  final String id;
  final String orderNumber;
  final String customerName;
  final double totalUSD;
  final String status;
  final String fulfillmentType;
  final String coordination;
  final DateTime? createdAt;
  final String? agencyName;
  final DateTime? shippedAt;
  final String? customerPhone;
  final String? customerEmail;
  final String? customerAddress;
  final String? trackingNumber;
  final String? saleId;
  final String? saleNumber;
  final String? notes;
  final List<OrderItem> items;

  factory OrderSummary.fromJson(Map<String, dynamic> json) {
    final agency = json['agency'];
    final sale = json['sale'];
    final client = json['client'];
    final rawItems = json['items'];
    final name = json['customerName'];
    return OrderSummary(
      id: '${json['id']}',
      orderNumber: '${json['orderNumber'] ?? ''}',
      customerName: name is String && name.isNotEmpty
          ? name
          : client is Map
          ? '${client['name'] ?? 'Sin cliente'}'
          : 'Sin cliente',
      totalUSD: _toDouble(json['totalUSD']),
      status: '${json['status'] ?? 'PENDING'}',
      fulfillmentType: '${json['fulfillmentType'] ?? 'PICKUP'}',
      coordination: '${json['coordination'] ?? ''}',
      createdAt: _toDate(json['createdAt']),
      agencyName: agency is Map ? agency['name'] as String? : null,
      shippedAt: _toDate(json['shippedAt']),
      customerPhone: json['customerPhone'] as String?,
      customerEmail: json['customerEmail'] as String?,
      customerAddress: json['customerAddress'] as String?,
      trackingNumber: json['trackingNumber'] as String?,
      saleId: json['saleId'] as String?,
      saleNumber: sale is Map ? sale['saleNumber'] as String? : null,
      notes: json['notes'] as String?,
      items: rawItems is List
          ? rawItems
                .whereType<Map<String, dynamic>>()
                .map(OrderItem.fromJson)
                .toList(growable: false)
          : const [],
    );
  }
}

class OrderPage {
  const OrderPage({
    required this.items,
    required this.total,
    required this.page,
    required this.totalPages,
  });

  final List<OrderSummary> items;
  final int total;
  final int page;
  final int totalPages;

  factory OrderPage.fromJson(Map<String, dynamic> json) {
    final raw = json['list'];
    return OrderPage(
      items: raw is List
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(OrderSummary.fromJson)
                .toList(growable: false)
          : const [],
      total: _toInt(json['total']),
      page: _toInt(json['currentPage'] ?? json['page'] ?? 1),
      totalPages: _toInt(json['totalPages']),
    );
  }
}

String _dateOnly(DateTime date) {
  final y = date.year.toString().padLeft(4, '0');
  final m = date.month.toString().padLeft(2, '0');
  final d = date.day.toString().padLeft(2, '0');
  return '$y-$m-$d';
}

class OrdersApi {
  OrdersApi(this._client);

  final ApiClient _client;

  Future<OrderPage> list({
    int page = 1,
    int limit = 20,
    String? status,
    String? q,
  }) async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/orders',
      query: {
        'page': page,
        'limit': limit,
        if (status != null && status.isNotEmpty) 'status': status,
        if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
      },
    );
    return OrderPage.fromJson(data);
  }

  Future<OrderSummary> byId(String id) async {
    final data = await _client.get<Map<String, dynamic>>('/api/orders/$id');
    return OrderSummary.fromJson(data);
  }

  Future<void> updateStatus(String id, String status) async {
    await _client.post<dynamic>(
      '/api/orders/$id/status',
      body: {'status': status},
    );
  }

  Future<void> ship(String id, {String? trackingNumber, DateTime? shippedAt}) {
    final tracking = trackingNumber?.trim() ?? '';
    return _client.post<dynamic>(
      '/api/orders/$id/ship',
      body: {
        if (tracking.isNotEmpty) 'trackingNumber': tracking,
        if (shippedAt != null) 'shippedAt': '${_dateOnly(shippedAt)}T12:00:00.000Z',
      },
    );
  }

  /// Converts the order into a sale and returns the new sale number.
  Future<String?> convert(String id) async {
    final data = await _client.post<Map<String, dynamic>>(
      '/api/orders/$id/convert',
    );
    return (data['data'] as Map<String, dynamic>?)?['saleNumber'] as String? ??
        data['saleNumber'] as String?;
  }
}

final ordersApiProvider = Provider<OrdersApi>((ref) {
  return OrdersApi(ref.watch(apiClientProvider));
});

class OrdersQuery {
  const OrdersQuery({this.q = '', this.status, this.page = 1});

  final String q;
  final String? status;
  final int page;

  @override
  bool operator ==(Object other) =>
      other is OrdersQuery &&
      other.q == q &&
      other.status == status &&
      other.page == page;

  @override
  int get hashCode => Object.hash(q, status, page);
}

final ordersPageProvider = FutureProvider.autoDispose
    .family<OrderPage, OrdersQuery>((ref, query) {
      return ref
          .watch(ordersApiProvider)
          .list(page: query.page, status: query.status, q: query.q);
    });

final orderDetailProvider = FutureProvider.autoDispose
    .family<OrderSummary, String>((ref, id) {
      return ref.watch(ordersApiProvider).byId(id);
    });
