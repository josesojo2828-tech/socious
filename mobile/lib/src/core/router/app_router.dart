import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/auth_controller.dart';
import '../../features/auth/login_page.dart';
import '../../features/auth/splash_page.dart';
import '../../features/onboarding/pos_showcase_page.dart';
import '../../features/onboarding/security_showcase_page.dart';
import '../../features/shell/home_shell.dart';

/// Routing and the session guard.
///
/// `refreshListenable` re-evaluates [redirect] whenever the auth state changes,
/// so the app moves from splash to login or home without any manual navigation
/// from the pages.
final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen<AuthState>(authControllerProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authControllerProvider);
      final location = state.matchedLocation;
      final atSplash = location == '/splash';
      final atLogin = location == '/login';
      final atShowcase = location == '/pos-showcase';
      final atSecurity = location == '/security-showcase';

      switch (auth.status) {
        case AuthStatus.unknown:
          return atSplash ? null : '/splash';
        case AuthStatus.unauthenticated:
          // `/splash` is the first onboarding screen (it waits for Siguiente;
          // Repetir on #2/#3 also returns here). The other intro routes stay
          // reachable until the user skips or finishes them.
          if (atSplash || atLogin || atShowcase || atSecurity) return null;
          return '/login';
        case AuthStatus.authenticated:
          return (atSplash || atLogin || atShowcase || atSecurity)
              ? '/home'
              : null;
      }
    },
    routes: [
      GoRoute(path: '/splash', builder: (context, state) => const SplashPage()),
      GoRoute(
        path: '/pos-showcase',
        builder: (context, state) => const PosShowcasePage(),
      ),
      GoRoute(
        path: '/security-showcase',
        builder: (context, state) => const SecurityShowcasePage(),
      ),
      GoRoute(path: '/login', builder: (context, state) => const LoginPage()),
      GoRoute(path: '/home', builder: (context, state) => const HomeShell()),
    ],
  );
});
