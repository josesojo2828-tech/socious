import 'package:flutter_test/flutter_test.dart';
import 'package:socius_mobile/src/features/inventory/data/product_models.dart';

void main() {
  group('ProductSummary', () {
    test('parses decimals serialized as strings', () {
      final product = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'barcode': '7591001',
        'salePriceUSD': '1.20',
        'stock': '8.00',
        'minStock': '5.00',
        'unit': 'UND',
        'status': 'ACTIVE',
        'category': {'id': 'c-1', 'name': 'Víveres'},
      });

      expect(product.salePriceUSD, 1.2);
      expect(product.stock, 8);
      expect(product.categoryName, 'Víveres');
      expect(product.isLowStock, isFalse);
      expect(product.isActive, isTrue);
    });

    test('parses the fields needed to edit a product', () {
      final product = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'description': 'Paquete de 1 kg',
        'color': '#f4c542',
        'categoryId': 'c-1',
        'category': {'id': 'c-1', 'name': 'Víveres'},
        'supplierId': 's-1',
        'supplier': {'id': 's-1', 'name': 'Distribuidora Norte'},
        'salePriceUSD': '1.20',
        'costPriceUSD': '0.85',
        'wholesalePriceUSD': '0.99',
        'wholesaleMinQuantity': '12.00',
        'stock': '8.00',
        'minStock': '5.00',
        'taxRate': '16.00',
        'unit': 'kg',
        'isPublic': true,
        'madeToOrder': true,
        'durationMinutes': 45,
      });

      expect(product.description, 'Paquete de 1 kg');
      expect(product.color, '#f4c542');
      expect(product.categoryId, 'c-1');
      expect(product.supplierId, 's-1');
      expect(product.supplierName, 'Distribuidora Norte');
      expect(product.costPriceUSD, 0.85);
      expect(product.wholesalePriceUSD, 0.99);
      expect(product.wholesaleMinQuantity, 12);
      expect(product.taxRate, 16);
      expect(product.unit, 'kg');
      expect(product.isPublic, isTrue);
      expect(product.madeToOrder, isTrue);
      expect(product.durationMinutes, 45);
    });

    test('flags low stock at or below the minimum', () {
      final product = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'salePriceUSD': 1.2,
        'stock': 5,
        'minStock': 5,
        'status': 'ACTIVE',
      });

      expect(product.isLowStock, isTrue);
    });

    test('never flags a service as low stock', () {
      final product = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Entrega',
        'sku': 'SRV-1',
        'stock': 0,
        'minStock': 0,
        'isService': true,
      });

      expect(product.isLowStock, isFalse);
    });

    test('flags out-of-stock products but not services or made-to-order', () {
      final empty = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'stock': 0,
      });
      final madeToOrder = ProductSummary.fromJson({
        'id': 'p-2',
        'name': 'Torta',
        'sku': 'TOR-1',
        'stock': 0,
        'madeToOrder': true,
      });
      final service = ProductSummary.fromJson({
        'id': 'p-3',
        'name': 'Delivery',
        'sku': 'SRV-1',
        'stock': 0,
        'isService': true,
      });

      expect(empty.isOutOfStock, isTrue);
      expect(madeToOrder.madeToOrder, isTrue);
      expect(madeToOrder.isOutOfStock, isFalse);
      expect(service.isOutOfStock, isFalse);
    });

    test('only renders absolute image URLs', () {
      final key = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'imageUrl': 'products/p-1/photo.webp',
      });
      final url = ProductSummary.fromJson({
        'id': 'p-1',
        'name': 'Harina PAN',
        'sku': 'PAN-1KG',
        'imageUrl': 'https://cdn.socius.test/p-1.webp',
      });

      expect(key.hasRenderableImage, isFalse);
      expect(url.hasRenderableImage, isTrue);
    });
  });

  group('ProductPage', () {
    test('reads the paginated envelope', () {
      final page = ProductPage.fromJson({
        'list': [
          {'id': 'p-1', 'name': 'Harina PAN', 'sku': 'PAN-1KG'},
          {'id': 'p-2', 'name': 'Arroz', 'sku': 'ARR-1KG'},
        ],
        'total': 12,
        'currentPage': 2,
        'totalPages': 3,
      });

      expect(page.items, hasLength(2));
      expect(page.total, 12);
      expect(page.page, 2);
      expect(page.totalPages, 3);
      expect(page.isEmpty, isFalse);
    });

    test('tolerates an empty envelope', () {
      final page = ProductPage.fromJson({'list': []});
      expect(page.isEmpty, isTrue);
      expect(page.total, 0);
    });
  });
}
