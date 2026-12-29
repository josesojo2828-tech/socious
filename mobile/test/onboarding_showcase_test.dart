import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/features/onboarding/pos_showcase_page.dart';
import 'package:socius_mobile/src/features/onboarding/security_showcase_page.dart';

void main() {
  void usePhoneViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }

  testWidgets('POS showcase plays the whole sale timeline', (tester) async {
    usePhoneViewport(tester);
    await tester.pumpWidget(
      const ProviderScope(child: MaterialApp(home: PosShowcasePage())),
    );
    await tester.pump(const Duration(milliseconds: 600));

    expect(find.text('Cobrá en segundos'), findsOneWidget);
    expect(find.textContaining('Cobrar'), findsOneWidget);

    await tester.pump(const Duration(seconds: 6));
    expect(find.text('¡Venta registrada!'), findsOneWidget);
    expect(find.textContaining('12,70 USDT'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.pump();
  });

  testWidgets('security showcase locks the padlock and shows guarantees', (
    tester,
  ) async {
    usePhoneViewport(tester);
    await tester.pumpWidget(
      const ProviderScope(child: MaterialApp(home: SecurityShowcasePage())),
    );
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Tus datos, siempre seguros'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    expect(find.text('Protegido y respaldado'), findsOneWidget);
    expect(find.text('Respaldo automático'), findsOneWidget);
    expect(find.text('Acceso protegido'), findsOneWidget);
    expect(find.text('Siempre disponible'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.pump();
  });
}
