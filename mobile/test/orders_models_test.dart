import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/features/orders/data/orders_api.dart';
import 'package:socius_mobile/src/features/orders/order_status.dart';

void main() {
  test('OrderSummary parses list rows and detail rows', () {
    final listRow = OrderSummary.fromJson({
      'id': 'o1',
      'orderNumber': 'P-00001',
      'customerName': 'Ana Pérez',
      'totalUSD': '45.50',
      'status': 'PENDING',
      'fulfillmentType': 'SHIPPING',
      'coordination': 'WHATSAPP',
      'createdAt': '2026-12-29T15:00:00.000Z',
      'agency': {'id': 'a1', 'key': 'MRW', 'name': 'MRW'},
    });
    expect(listRow.id, 'o1');
    expect(listRow.orderNumber, 'P-00001');
    expect(listRow.customerName, 'Ana Pérez');
    expect(listRow.totalUSD, 45.5);
    expect(listRow.status, 'PENDING');
    expect(listRow.fulfillmentType, 'SHIPPING');
    expect(listRow.agencyName, 'MRW');
    expect(listRow.createdAt, isNotNull);

    final detail = OrderSummary.fromJson({
      'id': 'o2',
      'orderNumber': 'P-00002',
      'customerName': '',
      'totalUSD': 12,
      'status': 'DELIVERED',
      'fulfillmentType': 'DELIVERY',
      'coordination': 'PHONE',
      'saleId': 's1',
      'sale': {'id': 's1', 'saleNumber': 'V-00007', 'paymentStatus': 'PAID'},
      'items': [
        {
          'id': 'i1',
          'productName': 'Café 1kg',
          'quantity': '2',
          'priceUSD': '6',
          'totalUSD': '12',
        },
      ],
    });
    expect(detail.customerName, 'Sin cliente');
    expect(detail.saleId, 's1');
    expect(detail.saleNumber, 'V-00007');
    expect(detail.items.single.productName, 'Café 1kg');
    expect(detail.items.single.quantity, 2);

    final page = OrderPage.fromJson({
      'list': [
        {'id': 'o1', 'orderNumber': 'P-00001', 'customerName': 'Ana', 'status': 'PENDING'},
      ],
      'total': 12,
      'currentPage': 2,
      'totalPages': 3,
    });
    expect(page.items.length, 1);
    expect(page.total, 12);
    expect(page.page, 2);
    expect(page.totalPages, 3);
  });

  test('order status machine mirrors the backend', () {
    expect(allowedOrderTransitions('PENDING'), ['CONFIRMED', 'CANCELLED']);
    expect(allowedOrderTransitions('CONFIRMED'), ['PREPARING', 'CANCELLED']);
    expect(allowedOrderTransitions('PREPARING'), ['DELIVERED', 'CANCELLED']);
    expect(allowedOrderTransitions('DELIVERED'), isEmpty);
    expect(allowedOrderTransitions('CANCELLED'), isEmpty);
    expect(allowedOrderTransitions('UNKNOWN'), isEmpty);

    expect(orderStatusLabel('PREPARING'), 'En preparación');
    expect(fulfillmentLabel('PICKUP'), 'Retiro');
    expect(orderNeedsShipping('PICKUP'), isFalse);
    expect(orderNeedsShipping('DELIVERY'), isTrue);
    expect(orderNeedsShipping('SHIPPING'), isTrue);
  });
}
