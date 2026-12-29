import 'api_host.dart';

/// App-wide configuration.
///
/// The base URL resolves in this order:
/// 1. `--dart-define=API_BASE_URL=http://192.168.1.10:3001` (CI / builds);
/// 2. [ApiHost.baseUrl], the file you edit for local work.
class AppConfig {
  const AppConfig._();

  static const String _override = String.fromEnvironment('API_BASE_URL');
  static const String _publicOverride = String.fromEnvironment(
    'PUBLIC_APP_URL',
  );

  static String get apiBaseUrl =>
      _override.isNotEmpty ? _override : ApiHost.baseUrl;

  /// Web app origin for production (share links open this host, not the API).
  static const String productionWebUrl = 'https://www.sociusve.com';

  /// Public web app origin used to build shareable invoice links
  /// (`<origin>/f/<publicId>`). Production serves the API on
  /// `api.sociusve.com` and the webapp on `www.sociusve.com`, so the API host
  /// must not leak into share links. Behind nginx (same origin) stripping
  /// `/api` from the API base still works; override with
  /// `--dart-define=PUBLIC_APP_URL=...`.
  static String get publicBaseUrl {
    if (_publicOverride.isNotEmpty) {
      return _publicOverride.trim().replaceFirst(RegExp(r'/+$'), '');
    }
    var base = apiBaseUrl.trim().replaceFirst(RegExp(r'/+$'), '');
    if (base.endsWith('/api')) {
      base = base.substring(0, base.length - 4);
    }
    if (base == 'https://api.sociusve.com') return productionWebUrl;
    return base.replaceFirst(RegExp(r'/+$'), '');
  }

  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 20);
}
