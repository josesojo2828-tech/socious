import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/features/auth/login_page.dart';

void main() {
  testWidgets('login screen shows welcome sheet, fields and placeholders', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(theme: AppTheme.light(), home: const LoginPage()),
      ),
    );
    await tester.pump();

    expect(find.text('Bienvenido a Socius'), findsOneWidget);
    expect(find.byKey(const Key('login-email')), findsOneWidget);
    expect(find.byKey(const Key('login-password')), findsOneWidget);
    expect(find.text('Entrar'), findsOneWidget);
    expect(find.text('¿Olvidaste tu contraseña?'), findsOneWidget);
    expect(find.text('WhatsApp'), findsOneWidget);
    expect(find.text('Instagram'), findsOneWidget);
    expect(find.text('Facebook'), findsOneWidget);

    // Logo lives in the blue header; the sheet uses the light theme surface.
    final headerBulb = tester.widget<Image>(
      find.byWidgetPredicate(
        (widget) =>
            widget is Image &&
            widget.image is AssetImage &&
            (widget.image as AssetImage).assetName ==
                'assets/brand/socius_bombillo_white.png',
      ),
    );
    expect(headerBulb, isNotNull);
    final sheet = tester.widget<Container>(
      find.byKey(const Key('login-sheet')),
    );
    expect(
      (sheet.decoration as BoxDecoration).color,
      AppTheme.light().colorScheme.surface,
    );

    await tester.ensureVisible(find.byKey(const Key('login-forgot')));
    await tester.tap(find.byKey(const Key('login-forgot')));
    await tester.pump();
    expect(find.textContaining('próximamente'), findsOneWidget);
  });

  testWidgets('login sheet follows the device dark theme', (tester) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          darkTheme: AppTheme.dark(),
          themeMode: ThemeMode.dark,
          home: const LoginPage(),
        ),
      ),
    );
    await tester.pump();

    final sheet = tester.widget<Container>(
      find.byKey(const Key('login-sheet')),
    );
    expect(
      (sheet.decoration as BoxDecoration).color,
      AppTheme.dark().colorScheme.surface,
    );
  });
}
