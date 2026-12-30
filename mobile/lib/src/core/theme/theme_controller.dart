import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Persists the device's appearance choice (light / dark / system).
///
/// This is a per-device preference, not a tenant setting: it lives in the
/// platform keystore next to the session keys.
class ThemeStorage {
  ThemeStorage({FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage();

  static const String themeKey = 'socius.theme_mode';

  final FlutterSecureStorage _storage;

  Future<String?> read() => _storage.read(key: themeKey);

  Future<void> write(String value) => _storage.write(key: themeKey, value: value);
}

final themeStorageProvider = Provider<ThemeStorage>((ref) => ThemeStorage());

ThemeMode themeModeFromName(String? value) => switch (value) {
  'light' => ThemeMode.light,
  'dark' => ThemeMode.dark,
  _ => ThemeMode.system,
};

String themeModeName(ThemeMode mode) => switch (mode) {
  ThemeMode.light => 'light',
  ThemeMode.dark => 'dark',
  ThemeMode.system => 'system',
};

final themeControllerProvider = NotifierProvider<ThemeController, ThemeMode>(
  ThemeController.new,
);

/// Device-level appearance choice; follows the system until the stored
/// preference loads (or when storage is unavailable).
class ThemeController extends Notifier<ThemeMode> {
  bool _disposed = false;
  bool _changed = false;

  @override
  ThemeMode build() {
    _disposed = false;
    _changed = false;
    ref.onDispose(() => _disposed = true);
    unawaited(_restore());
    return ThemeMode.system;
  }

  Future<void> _restore() async {
    try {
      final raw = await ref.read(themeStorageProvider).read();
      final restored = themeModeFromName(raw);
      // A choice made before the read finishes wins over the stored value.
      if (!_disposed && !_changed) state = restored;
    } catch (_) {
      // No plugin (tests/desktop) or unreadable storage: keep the system mode.
    }
  }

  Future<void> setMode(ThemeMode mode) async {
    _changed = true;
    state = mode;
    try {
      await ref.read(themeStorageProvider).write(themeModeName(mode));
    } catch (_) {
      // The choice still applies for this session.
    }
  }
}
