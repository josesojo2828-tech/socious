import '../../features/auth/auth_controller.dart';

const _introLocations = {'/splash', '/pos-showcase', '/security-showcase'};

/// Pure navigation guard shared by the router.
///
/// - First run (intro not seen): the three intro screens and login are
///   reachable; everything else lands on `/splash`.
/// - Intro seen: restarts never replay the intro. While the stored session is
///   validated the app waits on `/boot`; then it lands on `/home` (valid
///   session) or `/login`.
String? resolveRedirect({
  required AuthStatus status,
  required String location,
  required bool introSeen,
}) {
  final atIntro = _introLocations.contains(location);
  final atBoot = location == '/boot';
  final atLogin = location == '/login';

  switch (status) {
    case AuthStatus.unknown:
      if (introSeen) {
        return (atBoot || atLogin) ? null : '/boot';
      }
      return atIntro ? null : '/splash';
    case AuthStatus.unauthenticated:
      if (introSeen) {
        return atLogin ? null : '/login';
      }
      return (atIntro || atLogin) ? null : '/splash';
    case AuthStatus.authenticated:
      return (atIntro || atBoot || atLogin) ? '/home' : null;
  }
}
