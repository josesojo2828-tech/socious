import 'package:flutter_test/flutter_test.dart';
import 'package:socius_mobile/src/features/inventory/data/product_draft.dart';

ProductDraft _draft({
  bool isService = false,
  int? durationMinutes,
  String? categoryId = 'cat-1',
  String? supplierId = 'sup-1',
  List<ProductDraftComponent>? components,
}) {
  return ProductDraft(
    name: '  Harina PAN ',
    sku: ' PAN-1 ',
    barcode: ' 7591001 ',
    color: ' #f4c542 ',
    description: '  Paquete 1kg ',
    unit: 'kg',
    status: 'ACTIVE',
    salePriceUSD: 1.2,
    costPriceUSD: 0.85,
    taxRate: 0,
    minStock: 5,
    stock: 40,
    wholesalePriceUSD: 1,
    wholesaleMinQuantity: 12,
    isService: isService,
    isPublic: true,
    madeToOrder: false,
    isRawMaterial: false,
    durationMinutes: durationMinutes,
    categoryId: categoryId,
    supplierId: supplierId,
    components: components,
  );
}

void main() {
  test('create sends stock and trims text fields', () {
    final body = _draft().toJson(editing: false);

    expect(body['name'], 'Harina PAN');
    expect(body['sku'], 'PAN-1');
    expect(body['barcode'], '7591001');
    expect(body['color'], '#f4c542');
    expect(body['description'], 'Paquete 1kg');
    expect(body['stock'], 40);
    expect(body['costPriceUSD'], 0.85);
    expect(body['wholesalePriceUSD'], 1);
    expect(body['wholesaleMinQuantity'], 12);
    expect(body['categoryId'], 'cat-1');
    expect(body['supplierId'], 'sup-1');
    expect(body.containsKey('durationMinutes'), isFalse);
  });

  test('edit never sends stock (Kardex owns it)', () {
    final body = _draft().toJson(editing: true);

    expect(body.containsKey('stock'), isFalse);
    expect(body['minStock'], 5);
  });

  test('clears category, supplier and optional text with null on edit', () {
    final body = _draft(
      categoryId: null,
      supplierId: null,
    ).toJson(editing: true);
    expect(body['categoryId'], isNull);
    expect(body['supplierId'], isNull);

    final empty = ProductDraft(
      name: 'Solo nombre',
      sku: '',
      barcode: '',
      color: '',
      description: '',
      unit: '',
      status: 'ACTIVE',
      salePriceUSD: 2,
      costPriceUSD: 0,
      taxRate: 0,
      minStock: 0,
      stock: null,
      wholesalePriceUSD: null,
      wholesaleMinQuantity: null,
      isService: false,
      isPublic: false,
      madeToOrder: false,
      isRawMaterial: false,
      durationMinutes: null,
      categoryId: null,
      supplierId: null,
    ).toJson(editing: false);
    expect(empty['barcode'], isNull);
    expect(empty['color'], isNull);
    expect(empty['description'], isNull);
    expect(empty['unit'], 'UND');
    expect(empty['stock'], 0);
  });

  test('services drop stock/madeToOrder and send duration when present', () {
    final service = _draft(
      isService: true,
      durationMinutes: 45,
    ).toJson(editing: false);

    expect(service.containsKey('stock'), isFalse);
    expect(service['isService'], isTrue);
    expect(service['madeToOrder'], isFalse);
    expect(service['durationMinutes'], 45);

    // Default/omitted duration is not sent, keeping compatibility.
    final plain = _draft(isService: true).toJson(editing: false);
    expect(plain.containsKey('durationMinutes'), isFalse);
  });

  test('components (recipe) is sent only when loaded; empty list clears it', () {
    expect(_draft().toJson(editing: true).containsKey('components'), isFalse);

    final withRecipe = _draft(
      components: const [
        ProductDraftComponent(componentId: 'mat-1', quantity: 2.5),
      ],
    ).toJson(editing: true);
    expect(withRecipe['components'], [
      {'componentId': 'mat-1', 'quantity': 2.5},
    ]);

    final cleared = _draft(components: const []).toJson(editing: true);
    expect(cleared['components'], isEmpty);
  });
}
