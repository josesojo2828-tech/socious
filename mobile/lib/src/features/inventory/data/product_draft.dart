/// One BOM row sent to `POST/PATCH /api/products`.
class ProductDraftComponent {
  const ProductDraftComponent({
    required this.componentId,
    required this.quantity,
  });

  final String componentId;
  final double quantity;

  Map<String, dynamic> toJson() => {
    'componentId': componentId,
    'quantity': quantity,
  };
}

/// Payload for `POST /api/products` (create) and `PATCH /api/products/:id`.
///
/// Pure so the create/edit differences are unit-tested:
///  - `stock` is only sent on create; on edit the Kardex owns the stock.
///  - nullable text/relations clear with `null` on edit so the merchant can
///    remove a barcode, color, category or supplier.
///  - `components` (the recipe/BOM) is only sent when the caller loaded the
///    section: absent leaves the BOM untouched, an empty list clears it.
class ProductDraft {
  const ProductDraft({
    required this.name,
    required this.sku,
    required this.barcode,
    required this.color,
    required this.description,
    required this.unit,
    required this.status,
    required this.salePriceUSD,
    required this.costPriceUSD,
    required this.taxRate,
    required this.minStock,
    required this.stock,
    required this.wholesalePriceUSD,
    required this.wholesaleMinQuantity,
    required this.isService,
    required this.isPublic,
    required this.madeToOrder,
    required this.isRawMaterial,
    required this.durationMinutes,
    required this.categoryId,
    required this.supplierId,
    this.components,
  });

  final String name;
  final String sku;
  final String barcode;
  final String color;
  final String description;
  final String unit;
  final String status;
  final double salePriceUSD;
  final double costPriceUSD;
  final double taxRate;
  final double minStock;
  final double? stock;
  final double? wholesalePriceUSD;
  final double? wholesaleMinQuantity;
  final bool isService;
  final bool isPublic;
  final bool madeToOrder;
  final bool isRawMaterial;

  /// Null on create when untouched/default (keeps compatibility with older
  /// backends); sent on edit when the stored duration was non-default.
  final int? durationMinutes;
  final String? categoryId;
  final String? supplierId;
  final List<ProductDraftComponent>? components;

  static String _clean(String value) => value.trim();

  static String? _nullable(String value) {
    final clean = value.trim();
    return clean.isEmpty ? null : clean;
  }

  Map<String, dynamic> toJson({required bool editing}) {
    return <String, dynamic>{
      'name': _clean(name),
      'sku': _clean(sku),
      'barcode': _nullable(barcode),
      'color': _nullable(color),
      'description': _nullable(description),
      'salePriceUSD': salePriceUSD,
      'costPriceUSD': costPriceUSD,
      'minStock': minStock,
      'taxRate': taxRate,
      'unit': _clean(unit).isEmpty ? 'UND' : _clean(unit),
      'status': status,
      'isService': isService,
      'isPublic': isPublic,
      'madeToOrder': isService ? false : madeToOrder,
      'isRawMaterial': isRawMaterial,
      'wholesalePriceUSD': wholesalePriceUSD,
      'wholesaleMinQuantity': wholesaleMinQuantity,
      'categoryId': categoryId,
      'supplierId': supplierId,
      if (durationMinutes != null) 'durationMinutes': durationMinutes,
      if (!editing && !isService) 'stock': stock ?? 0,
      if (components != null)
        'components': [for (final row in components!) row.toJson()],
    };
  }
}
