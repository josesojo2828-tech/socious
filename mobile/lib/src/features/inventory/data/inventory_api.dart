import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/api_providers.dart';
import 'product_models.dart';

/// POS catalog filter key (kind + availability + search). Equality lets
/// Riverpod cache/family keys behave predictably.
class CatalogFilter {
  const CatalogFilter({
    this.query = '',
    this.kind = 'todos',
    this.stock = 'todos',
  });

  final String query;
  final String kind;
  final String stock;

  @override
  bool operator ==(Object other) =>
      other is CatalogFilter &&
      other.query == query &&
      other.kind == kind &&
      other.stock == stock;

  @override
  int get hashCode => Object.hash(query, kind, stock);
}

class InventoryApi {
  InventoryApi(this._client);

  final ApiClient _client;

  /// `q` matches name, SKU and barcode on the server, so the scanner only has
  /// to feed the same search the keyboard uses.
  Future<ProductPage> search({
    String? q,
    String? kind,
    String? stockStatus,
    bool? excludeRawMaterials,
    bool? isService,
    bool? isRawMaterial,
    int page = 1,
    int limit = 30,
  }) async {
    final query = <String, dynamic>{
      if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
      'page': page,
      'limit': limit,
      'excludeRawMaterials': ?excludeRawMaterials,
      'isService': ?isService,
      'isRawMaterial': ?isRawMaterial,
    };
    switch (kind) {
      case 'producto':
        query['excludeRawMaterials'] = true;
        query['isService'] = false;
        break;
      case 'material':
        query['isRawMaterial'] = true;
        break;
      case 'servicio':
        query['isService'] = true;
        break;
    }
    if (stockStatus != null &&
        stockStatus.isNotEmpty &&
        stockStatus != 'todos') {
      query['stockStatus'] = stockStatus;
    }
    final data = await _client.get<Map<String, dynamic>>(
      '/api/products',
      query: query,
    );
    return ProductPage.fromJson(data);
  }

  /// Raw materials (Materiales tab): flagged `isRawMaterial` plus anything
  /// already used as a BOM component.
  Future<List<ProductSummary>> rawMaterials() async {
    final data = await _client.get<Map<String, dynamic>>(
      '/api/products/raw-materials',
    );
    final list = data['list'];
    if (list is! List) return const [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(ProductSummary.fromJson)
        .toList(growable: false);
  }

  /// Composite products ("recetas"): the server list has no `isComposite`
  /// filter, so catalog pages are scanned and filtered client-side.
  Future<List<ProductSummary>> recipes() async {
    const limit = 100;
    final first = await _client.get<Map<String, dynamic>>(
      '/api/products',
      query: {'page': 1, 'limit': limit},
    );
    final recipes = <ProductSummary>[];
    void collect(Map<String, dynamic> page) {
      final list = page['list'];
      if (list is! List) return;
      recipes.addAll(
        list
            .whereType<Map<String, dynamic>>()
            .map(ProductSummary.fromJson)
            .where((product) => product.isComposite),
      );
    }

    collect(first);
    final totalPages = (first['totalPages'] as num?)?.toInt() ?? 1;
    final extraPages = (totalPages - 1).clamp(0, 4);
    if (extraPages > 0) {
      final pages = await Future.wait([
        for (var page = 2; page <= extraPages + 1; page += 1)
          _client.get<Map<String, dynamic>>(
            '/api/products',
            query: {'page': page, 'limit': limit},
          ),
      ]);
      for (final page in pages) {
        collect(page);
      }
    }
    return recipes;
  }

  Future<ProductSummary> create(Map<String, dynamic> body) async {
    final data = await _client.post<Map<String, dynamic>>(
      '/api/products',
      body: body,
    );
    final payload = data['data'];
    return ProductSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  Future<ProductSummary> update(String id, Map<String, dynamic> body) async {
    final data = await _client.patch<Map<String, dynamic>>(
      '/api/products/$id',
      body: body,
    );
    final payload = data['data'];
    return ProductSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  Future<ProductSummary> byId(String id) async {
    final data = await _client.get<Map<String, dynamic>>('/api/products/$id');
    final payload = data['data'];
    return ProductSummary.fromJson(
      payload is Map<String, dynamic> ? payload : data,
    );
  }

  /// Active units of measure visible to the workspace (system + own).
  Future<List<String>> units() async {
    final data = await _client.get<List<dynamic>>('/api/units');
    final seen = <String>{};
    final result = <String>[];
    for (final row in data) {
      if (row is! Map) continue;
      if (row['active'] == false) continue;
      final abbreviation = '${row['abbreviation'] ?? ''}'.trim();
      if (abbreviation.isEmpty || !seen.add(abbreviation)) continue;
      result.add(abbreviation);
    }
    return result;
  }
}

/// Fallback when `/api/units` is unavailable.
const kDefaultProductUnits = [
  'UND',
  'kg',
  'g',
  'lb',
  'oz',
  'L',
  'mL',
  'm',
  'cm',
];

final unitOptionsProvider = FutureProvider.autoDispose<List<String>>((
  ref,
) async {
  final units = await ref.watch(inventoryApiProvider).units();
  return units.isEmpty ? kDefaultProductUnits : units;
});

final inventoryApiProvider = Provider<InventoryApi>((ref) {
  return InventoryApi(ref.watch(apiClientProvider));
});

/// Catalog tab: plain products only (services and raw materials have their
/// own tabs, matching the webapp `ProductsCatalog` filters).
final productsProvider = FutureProvider.autoDispose.family<ProductPage, String>(
  (ref, query) {
    return ref
        .watch(inventoryApiProvider)
        .search(q: query, excludeRawMaterials: true, isService: false);
  },
);

/// Services tab: products flagged `isService` (the web loads up to 200).
final servicesProvider = FutureProvider.autoDispose.family<ProductPage, String>(
  (ref, query) {
    return ref
        .watch(inventoryApiProvider)
        .search(q: query, isService: true, limit: 200);
  },
);

/// Materials tab (and the recipe editor picker).
final rawMaterialsProvider = FutureProvider.autoDispose<List<ProductSummary>>((
  ref,
) {
  return ref.watch(inventoryApiProvider).rawMaterials();
});

/// Recipes tab: composite products (BOM with components).
final recipesProvider = FutureProvider.autoDispose<List<ProductSummary>>((ref) {
  return ref.watch(inventoryApiProvider).recipes();
});

/// POS catalog: always browsable (empty query shows the catalog) and filtered
/// server-side by kind and availability.
final posProductsProvider = FutureProvider.autoDispose
    .family<ProductPage, CatalogFilter>((ref, filter) {
      return ref
          .watch(inventoryApiProvider)
          .search(
            q: filter.query,
            kind: filter.kind,
            stockStatus: filter.stock,
          );
    });

final productProvider = FutureProvider.autoDispose
    .family<ProductSummary, String>((ref, id) {
      return ref.watch(inventoryApiProvider).byId(id);
    });
