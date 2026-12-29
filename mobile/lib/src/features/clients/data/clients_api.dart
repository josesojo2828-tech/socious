import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/api_providers.dart';
import '../../../core/api/paged.dart';

class ClientSummary {
  const ClientSummary({
    required this.id,
    required this.name,
    this.taxId,
    this.phone,
    this.email,
    this.city,
    this.state,
    this.address,
    this.notes,
    this.creditLimitUSD,
    this.balanceUSD = 0,
    this.isActive = true,
  });

  final String id;
  final String name;
  final String? taxId;
  final String? phone;
  final String? email;
  final String? city;
  final String? state;
  final String? address;
  final String? notes;
  final double? creditLimitUSD;
  final double balanceUSD;
  final bool isActive;

  factory ClientSummary.fromJson(Map<String, dynamic> json) => ClientSummary(
    id: '${json['id']}',
    name: '${json['name'] ?? 'Sin nombre'}',
    taxId: json['taxId'] as String?,
    phone: json['phone'] as String?,
    email: json['email'] as String?,
    city: json['city'] as String?,
    state: json['state'] as String?,
    address: json['address'] as String?,
    notes: json['notes'] as String?,
    creditLimitUSD: json['creditLimitUSD'] == null
        ? null
        : toDouble(json['creditLimitUSD']),
    balanceUSD: toDouble(json['currentBalanceUSD']),
    isActive: json['isActive'] != false,
  );
}

class ClientDraft {
  const ClientDraft({
    required this.name,
    this.taxId,
    this.phone,
    this.email,
    this.address,
    this.city,
    this.state,
    this.notes,
    this.creditLimitUSD,
    this.isActive = true,
  });

  final String name;
  final String? taxId;
  final String? phone;
  final String? email;
  final String? address;
  final String? city;
  final String? state;
  final String? notes;
  final double? creditLimitUSD;
  final bool isActive;

  Map<String, dynamic> toJson() => {
    'name': name.trim(),
    if (_filled(taxId)) 'taxId': taxId!.trim(),
    if (_filled(phone)) 'phone': phone!.trim(),
    if (_filled(email)) 'email': email!.trim(),
    if (_filled(address)) 'address': address!.trim(),
    if (_filled(city)) 'city': city!.trim(),
    if (_filled(state)) 'state': state!.trim(),
    if (_filled(notes)) 'notes': notes!.trim(),
    if (creditLimitUSD != null) 'creditLimitUSD': creditLimitUSD,
    'isActive': isActive,
  };

  static bool _filled(String? value) =>
      value != null && value.trim().isNotEmpty;
}

class ClientsApi {
  ClientsApi(this._client);

  final ApiClient _client;

  Future<Paged<ClientSummary>> search({
    String? q,
    int page = 1,
    int limit = 30,
  }) async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/clients',
      query: {
        if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
        'page': page,
        'limit': limit,
      },
    );
    return Paged.parse(data, ClientSummary.fromJson);
  }

  Future<ClientSummary> byId(String id) async {
    final data = await _client.get<Map<String, dynamic>>('/api/clients/$id');
    final payload = data['data'];
    return ClientSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  Future<ClientSummary> update(String id, ClientDraft draft) async {
    final data = await _client.patch<Map<String, dynamic>>(
      '/api/clients/$id',
      body: draft.toJson(),
    );
    final payload = data['data'];
    return ClientSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  Future<ClientSummary> create(ClientDraft draft) async {
    final data = await _client.post<Map<String, dynamic>>(
      '/api/clients',
      body: draft.toJson(),
    );
    final payload = data['data'];
    return ClientSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  /// Outstanding balance of a client (`GET /api/clients/:id/balance`).
  Future<ClientBalance> balance(String id) async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/clients/$id/balance',
    );
    final payload = data['data'];
    return ClientBalance.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  /// Registers a payment against the client's open sales
  /// (`POST /api/clients/:id/payments`).
  Future<ClientBalance> applyPayment(
    String id, {
    required double amountUSD,
    required String methodCode,
    String currency = 'USD',
    String? reference,
  }) async {
    final data = await _client.post<Map<String, dynamic>>(
      '/api/clients/$id/payments',
      body: {
        'amountOriginal': amountUSD,
        'currency': currency,
        'paymentMethod': methodCode,
        if (reference != null && reference.trim().isNotEmpty)
          'reference': reference.trim(),
      },
    );
    final payload = data['data'];
    return ClientBalance.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }
}

/// Outstanding balance and applied payments of a client.
class ClientBalance {
  const ClientBalance({
    required this.outstandingUSD,
    this.totalPaidUSD = 0,
    this.creditLimitUSD = 0,
    this.availableCreditUSD = 0,
    this.payments = const [],
  });

  final double outstandingUSD;
  final double totalPaidUSD;
  final double creditLimitUSD;
  final double availableCreditUSD;
  final List<ClientPayment> payments;

  bool get isSettled => outstandingUSD <= 0;

  factory ClientBalance.fromJson(Map<String, dynamic> json) {
    final raw = json['payments'];
    return ClientBalance(
      outstandingUSD: toDouble(
        json['outstandingUSD'] ?? json['currentBalanceUSD'],
      ),
      totalPaidUSD: toDouble(json['paidUSD'] ?? json['totalPaidUSD']),
      creditLimitUSD: toDouble(json['creditLimitUSD']),
      availableCreditUSD: toDouble(json['availableCreditUSD']),
      payments: raw is List
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(ClientPayment.fromJson)
                .toList()
          : const [],
    );
  }
}

class ClientPayment {
  const ClientPayment({
    required this.amountUSD,
    this.methodCode,
    this.reference,
    this.paidAt,
  });

  final double amountUSD;
  final String? methodCode;
  final String? reference;
  final DateTime? paidAt;

  factory ClientPayment.fromJson(Map<String, dynamic> json) => ClientPayment(
    amountUSD: toDouble(json['amountUSD'] ?? json['amountOriginal']),
    methodCode: json['paymentMethod'] as String?,
    reference: json['reference'] as String?,
    paidAt: DateTime.tryParse('${json['paidAt'] ?? json['createdAt'] ?? ''}'),
  );
}

final clientsApiProvider = Provider<ClientsApi>((ref) {
  return ClientsApi(ref.watch(apiClientProvider));
});

final clientsProvider = FutureProvider.autoDispose
    .family<Paged<ClientSummary>, String>((ref, query) {
      return ref.watch(clientsApiProvider).search(q: query);
    });

final clientProvider = FutureProvider.autoDispose.family<ClientSummary, String>(
  (ref, id) {
    return ref.watch(clientsApiProvider).byId(id);
  },
);

final clientBalanceProvider = FutureProvider.autoDispose
    .family<ClientBalance, String>((ref, id) {
      return ref.watch(clientsApiProvider).balance(id);
    });
