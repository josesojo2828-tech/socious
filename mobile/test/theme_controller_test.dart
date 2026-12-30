import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';
import 'package:socius_mobile/src/core/theme/theme_controller.dart';
import 'package:socius_mobile/src/features/settings/data/settings_api.dart';
import 'package:socius_mobile/src/features/settings/settings_page.dart';

class _FakeThemeStorage extends ThemeStorage {
  _FakeThemeStorage([this.value]);

  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String value) async {
    this.value = value;
  }
}

void main() {
  test('theme mode names round-trip and default to system', () {
    expect(themeModeFromName('light'), ThemeMode.light);
    expect(themeModeFromName('dark'), ThemeMode.dark);
    expect(themeModeFromName('system'), ThemeMode.system);
    expect(themeModeFromName(null), ThemeMode.system);
    expect(themeModeFromName('nonsense'), ThemeMode.system);

    expect(themeModeName(ThemeMode.light), 'light');
    expect(themeModeName(ThemeMode.dark), 'dark');
    expect(themeModeName(ThemeMode.system), 'system');
  });

  test('restores the stored theme mode', () async {
    final container = ProviderContainer(
      overrides: [themeStorageProvider.overrideWithValue(_FakeThemeStorage('dark'))],
    );
    addTearDown(container.dispose);

    expect(container.read(themeControllerProvider), ThemeMode.system);
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
    expect(container.read(themeControllerProvider), ThemeMode.dark);
  });

  test('setMode applies and persists the choice', () async {
    final storage = _FakeThemeStorage();
    final container = ProviderContainer(
      overrides: [themeStorageProvider.overrideWithValue(storage)],
    );
    addTearDown(container.dispose);

    await container
        .read(themeControllerProvider.notifier)
        .setMode(ThemeMode.light);
    expect(container.read(themeControllerProvider), ThemeMode.light);
    expect(storage.value, 'light');

    await container
        .read(themeControllerProvider.notifier)
        .setMode(ThemeMode.dark);
    expect(container.read(themeControllerProvider), ThemeMode.dark);
    expect(storage.value, 'dark');
  });

  testWidgets('settings screen switches between light, dark and system', (
    tester,
  ) async {
    final storage = _FakeThemeStorage();
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          themeStorageProvider.overrideWithValue(storage),
          tenantSettingsProvider.overrideWith(
            (ref) async => const TenantSettingsView(),
          ),
        ],
        child: Consumer(
          builder: (context, ref, _) => MaterialApp(
            theme: AppTheme.light(),
            darkTheme: AppTheme.dark(),
            themeMode: ref.watch(themeControllerProvider),
            home: const SettingsPage(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    MaterialApp app() => tester.widget<MaterialApp>(find.byType(MaterialApp));

    expect(find.text('Apariencia'), findsOneWidget);
    expect(app().themeMode, ThemeMode.system);

    await tester.tap(find.byKey(const Key('theme-mode-dark')));
    await tester.pumpAndSettle();
    expect(app().themeMode, ThemeMode.dark);
    expect(storage.value, 'dark');

    await tester.tap(find.byKey(const Key('theme-mode-light')));
    await tester.pumpAndSettle();
    expect(app().themeMode, ThemeMode.light);
    expect(storage.value, 'light');

    await tester.tap(find.byKey(const Key('theme-mode-system')));
    await tester.pumpAndSettle();
    expect(app().themeMode, ThemeMode.system);
    expect(storage.value, 'system');
  });
}
