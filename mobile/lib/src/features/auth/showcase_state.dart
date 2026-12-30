import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Persists whether the intro (Splash #1 → POS #2 → Security #3) was skipped
/// or completed on this device. Once seen, hot restarts and cold starts go
/// straight to boot/login/home instead of replaying the screens.
class IntroStorage {
  IntroStorage({FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage();

  static const String introSeenKey = 'socius.intro_seen';

  final FlutterSecureStorage _storage;

  Future<bool> readSeen() async =>
      (await _storage.read(key: introSeenKey)) == '1';

  Future<void> writeSeen() => _storage.write(key: introSeenKey, value: '1');
}

final introStorageProvider = Provider<IntroStorage>((ref) => IntroStorage());

/// Starting value loaded before `runApp` in `main()`, so the very first frame
/// already knows whether to skip the intro (no splash flash on restart).
final introSeenInitialProvider = Provider<bool>((ref) => false);

final introSeenProvider = NotifierProvider<IntroSeenController, bool>(
  IntroSeenController.new,
);

class IntroSeenController extends Notifier<bool> {
  bool _disposed = false;

  @override
  bool build() {
    _disposed = false;
    ref.onDispose(() => _disposed = true);
    final initial = ref.watch(introSeenInitialProvider);
    if (!initial) unawaited(_restore());
    return initial;
  }

  Future<void> _restore() async {
    try {
      final seen = await ref.read(introStorageProvider).readSeen();
      if (!_disposed && seen) state = true;
    } catch (_) {
      // Storage unavailable (tests/desktop): first-run intro stays.
    }
  }

  Future<void> markSeen() async {
    state = true;
    try {
      await ref.read(introStorageProvider).writeSeen();
    } catch (_) {
      // The intro is still skipped for this session.
    }
  }
}
