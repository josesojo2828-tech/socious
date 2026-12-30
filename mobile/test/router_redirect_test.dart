import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/router/router_redirect.dart';
import 'package:socius_mobile/src/features/auth/auth_controller.dart';

void main() {
  test('first run: intro screens and login are reachable', () {
    expect(
      resolveRedirect(
        status: AuthStatus.unknown,
        location: '/splash',
        introSeen: false,
      ),
      isNull,
    );
    expect(
      resolveRedirect(
        status: AuthStatus.unknown,
        location: '/login',
        introSeen: false,
      ),
      '/splash',
    );
    for (final location in ['/splash', '/pos-showcase', '/security-showcase']) {
      expect(
        resolveRedirect(
          status: AuthStatus.unauthenticated,
          location: location,
          introSeen: false,
        ),
        isNull,
      );
    }
    expect(
      resolveRedirect(
        status: AuthStatus.unauthenticated,
        location: '/home',
        introSeen: false,
      ),
      '/splash',
    );
  });

  test('intro seen: restarts never replay the intro', () {
    // Validating the stored session waits on /boot.
    expect(
      resolveRedirect(
        status: AuthStatus.unknown,
        location: '/splash',
        introSeen: true,
      ),
      '/boot',
    );
    expect(
      resolveRedirect(
        status: AuthStatus.unknown,
        location: '/boot',
        introSeen: true,
      ),
      isNull,
    );
    expect(
      resolveRedirect(
        status: AuthStatus.unknown,
        location: '/login',
        introSeen: true,
      ),
      isNull,
    );

    // Without a session, login is the only landing.
    expect(
      resolveRedirect(
        status: AuthStatus.unauthenticated,
        location: '/login',
        introSeen: true,
      ),
      isNull,
    );
    for (final location in [
      '/splash',
      '/pos-showcase',
      '/security-showcase',
      '/boot',
      '/home',
    ]) {
      expect(
        resolveRedirect(
          status: AuthStatus.unauthenticated,
          location: location,
          introSeen: true,
        ),
        '/login',
      );
    }
  });

  test('authenticated always lands home, with or without intro seen', () {
    for (final introSeen in [true, false]) {
      for (final location in [
        '/splash',
        '/pos-showcase',
        '/security-showcase',
        '/boot',
        '/login',
      ]) {
        expect(
          resolveRedirect(
            status: AuthStatus.authenticated,
            location: location,
            introSeen: introSeen,
          ),
          '/home',
        );
      }
      expect(
        resolveRedirect(
          status: AuthStatus.authenticated,
          location: '/home',
          introSeen: introSeen,
        ),
        isNull,
      );
    }
  });
}
