import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/api/paged.dart';
import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/purchases/data/purchases_api.dart';
import 'package:socius_mobile/src/features/purchases/purchases_page.dart';

void main() {
  testWidgets('purchases header buttons lay out next to each other', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          purchasesProvider.overrideWith(
            (ref, query) async => const Paged<PurchaseSummary>(
              items: [],
              total: 0,
              page: 1,
              totalPages: 1,
            ),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: PurchasesPage()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('purchase-import-button')), findsOneWidget);
    expect(find.byKey(const Key('purchase-create-button')), findsOneWidget);
  });
}
