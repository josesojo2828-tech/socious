import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/features/auth/showcase_state.dart';

class _FakeIntroStorage extends IntroStorage {
  _FakeIntroStorage({this.seen = false});

  bool seen;
  int writes = 0;

  @override
  Future<bool> readSeen() async => seen;

  @override
  Future<void> writeSeen() async {
    writes += 1;
    seen = true;
  }
}

void main() {
  test('restores a previously seen intro from storage', () async {
    final storage = _FakeIntroStorage(seen: true);
    final container = ProviderContainer(
      overrides: [introStorageProvider.overrideWithValue(storage)],
    );
    addTearDown(container.dispose);

    expect(container.read(introSeenProvider), isFalse);
    await Future<void>.delayed(Duration.zero);
    await Future<void>.delayed(Duration.zero);
    expect(container.read(introSeenProvider), isTrue);
  });

  test('markSeen sets the flag and persists it', () async {
    final storage = _FakeIntroStorage();
    final container = ProviderContainer(
      overrides: [introStorageProvider.overrideWithValue(storage)],
    );
    addTearDown(container.dispose);

    await container.read(introSeenProvider.notifier).markSeen();
    expect(container.read(introSeenProvider), isTrue);
    expect(storage.writes, 1);
    expect(storage.seen, isTrue);
  });

  test('the initial override skips the storage read (no splash flash)', () async {
    final storage = _FakeIntroStorage(seen: false);
    final container = ProviderContainer(
      overrides: [
        introStorageProvider.overrideWithValue(storage),
        introSeenInitialProvider.overrideWithValue(true),
      ],
    );
    addTearDown(container.dispose);

    expect(container.read(introSeenProvider), isTrue);
    await Future<void>.delayed(Duration.zero);
    expect(container.read(introSeenProvider), isTrue);
  });
}
