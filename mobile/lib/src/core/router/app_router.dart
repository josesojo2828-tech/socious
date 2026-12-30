import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/auth_controller.dart';
import '../../features/auth/boot_page.dart';
import '../../features/auth/login_page.dart';
import '../../features/auth/showcase_state.dart';
import '../../features/auth/splash_page.dart';
import '../../features/onboarding/pos_showcase_page.dart';
import '../../features/onboarding/security_showcase_page.dart';
import '../../features/shell/home_shell.dart';
import 'router_redirect.dart';

/// Routing and the session guard.
///
/// `refreshListenable` re-evaluates [redirect] whenever the auth state or the
/// persisted intro flag changes, so the app moves from boot/splash to login or
/// home without any manual navigation from the pages.
final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen<AuthState>(authControllerProvider, (_, _) => refresh.value++);
  ref.listen<bool>(introSeenProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) => resolveRedirect(
      status: ref.read(authControllerProvider).status,
      location: state.matchedLocation,
      introSeen: ref.read(introSeenProvider),
    ),
    routes: [
      GoRoute(path: '/boot', builder: (context, state) => const BootPage()),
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
