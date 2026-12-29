/// Product rows as the API returns them (`GET /api/products`).
///
/// Prisma serializes `Decimal` as a string, so every number is parsed through
/// [_toDouble] instead of being cast.
class ProductSummary {
  const ProductSummary({
    required this.id,
    required this.name,
    required this.sku,
    required this.unit,
    required this.salePriceUSD,
    required this.stock,
    required this.taxRate,
    required this.minStock,
    required this.status,
    this.costPriceUSD = 0,
    this.barcode,
    this.imageUrl,
    this.description,
    this.color,
    this.categoryId,
    this.categoryName,
    this.supplierId,
    this.supplierName,
    this.wholesalePriceUSD,
    this.wholesaleMinQuantity,
    this.durationMinutes = 30,
    this.isService = false,
    this.isRawMaterial = false,
    this.madeToOrder = false,
    this.isPublic = false,
    this.tracksLots = false,
    this.isComposite = false,
  });

  final String id;
  final String name;
  final String sku;
  final String unit;
  final double salePriceUSD;
  final double costPriceUSD;
  final double stock;
  final double taxRate;
  final double minStock;
  final String status;
  final String? barcode;
  final String? imageUrl;
  final String? description;
  final String? color;
  final String? categoryId;
  final String? categoryName;
  final String? supplierId;
  final String? supplierName;
  final double? wholesalePriceUSD;
  final double? wholesaleMinQuantity;
  final int durationMinutes;
  final bool isService;
  final bool isRawMaterial;
  final bool madeToOrder;
  final bool isPublic;
  final bool tracksLots;
  final bool isComposite;

  bool get isActive => status == 'ACTIVE';

  bool get isLowStock => !isService && stock <= minStock;

  bool get isOutOfStock => !isService && !madeToOrder && stock <= 0;

  /// Only absolute URLs render; a MinIO key would need the file endpoint.
  bool get hasRenderableImage =>
      imageUrl != null && imageUrl!.startsWith('http');

  factory ProductSummary.fromJson(Map<String, dynamic> json) {
    final category = json['category'];
    final supplier = json['supplier'];
    return ProductSummary(
      id: '${json['id']}',
      name: '${json['name'] ?? 'Sin nombre'}',
      sku: '${json['sku'] ?? ''}',
      unit: '${json['unit'] ?? 'UND'}',
      salePriceUSD: _toDouble(json['salePriceUSD']),
      costPriceUSD: _toDouble(json['costPriceUSD']),
      stock: _toDouble(json['stock']),
      taxRate: _toDouble(json['taxRate']),
      minStock: _toDouble(json['minStock']),
      status: '${json['status'] ?? 'ACTIVE'}',
      barcode: json['barcode'] as String?,
      imageUrl: json['imageUrl'] as String?,
      description: json['description'] as String?,
      color: json['color'] as String?,
      categoryId: json['categoryId'] as String?,
      categoryName: category is Map ? category['name'] as String? : null,
      supplierId: json['supplierId'] as String?,
      supplierName: supplier is Map ? supplier['name'] as String? : null,
      wholesalePriceUSD: _toNullableDouble(json['wholesalePriceUSD']),
      wholesaleMinQuantity: _toNullableDouble(json['wholesaleMinQuantity']),
      durationMinutes: _toInt(json['durationMinutes']) ?? 30,
      isService: json['isService'] == true,
      isRawMaterial: json['isRawMaterial'] == true,
      madeToOrder: json['madeToOrder'] == true,
      isPublic: json['isPublic'] == true,
      tracksLots: json['tracksLots'] == true,
      isComposite: json['isComposite'] == true,
    );
  }
}

class ProductPage {
  const ProductPage({
    required this.items,
    required this.total,
    required this.page,
    required this.totalPages,
  });

  final List<ProductSummary> items;
  final int total;
  final int page;
  final int totalPages;

  bool get isEmpty => items.isEmpty;

  factory ProductPage.fromJson(Map<String, dynamic> json) {
    final raw = json['list'];
    final items = raw is List
        ? raw
              .whereType<Map<String, dynamic>>()
              .map(ProductSummary.fromJson)
              .toList()
        : <ProductSummary>[];

    return ProductPage(
      items: items,
      total: _toInt(json['total']) ?? items.length,
      page: _toInt(json['currentPage']) ?? 1,
      totalPages: _toInt(json['totalPages']) ?? 1,
    );
  }
}

double _toDouble(dynamic value) {
  if (value is num) return value.toDouble();
  return double.tryParse('${value ?? ''}') ?? 0;
}

double? _toNullableDouble(dynamic value) {
  if (value == null) return null;
  if (value is num) return value.toDouble();
  return double.tryParse('$value');
}

int? _toInt(dynamic value) {
  if (value is num) return value.toInt();
  return int.tryParse('${value ?? ''}');
}
