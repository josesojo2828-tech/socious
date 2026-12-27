import 'package:flutter_test/flutter_test.dart';
import 'package:socius_mobile/src/features/purchases/data/purchases_api.dart';

void main() {
  test('ImportedInvoice parses lines and match counts', () {
    final invoice = ImportedInvoice.fromJson({
      'publicId': 'abc123xyz',
      'saleNumber': 'VTA-00007',
      'issueDate': '2026-12-28T12:00:00.000Z',
      'issuerName': 'Proveedor Norte',
      'matchedCount': 1,
      'unmatchedCount': 1,
      'totalUSD': '17.50',
      'items': [
        {
          'productId': 'prod-1',
          'productName': 'Arroz 1kg',
          'quantity': '2',
          'unitCostUSD': '5',
          'matched': true,
          'sku': 'ARROZ-1',
          'unit': 'UND',
        },
        {
          'productId': null,
          'productName': 'Nuevo',
          'quantity': 1.5,
          'unitCostUSD': 5,
          'matched': false,
        },
      ],
    });

    expect(invoice.saleNumber, 'VTA-00007');
    expect(invoice.issuerName, 'Proveedor Norte');
    expect(invoice.items, hasLength(2));
    expect(invoice.items[0].productId, 'prod-1');
    expect(invoice.items[0].matched, isTrue);
    expect(invoice.items[1].productId, isNull);
    expect(invoice.items[1].quantity, 1.5);
    expect(invoice.unmatchedCount, 1);
    expect(invoice.totalUSD, 17.5);
  });
}
