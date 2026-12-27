import 'api_host.dart';

/// App-wide configuration.
///
/// The base URL resolves in this order:
/// 1. `--dart-define=API_BASE_URL=http://192.168.1.10:3001` (CI / builds);
/// 2. [ApiHost.baseUrl], the file you edit for local work.
class AppConfig {
  const AppConfig._();

  static const String _override = String.fromEnvironment('API_BASE_URL');
  static const String _publicOverride = String.fromEnvironment('PUBLIC_APP_URL');

  static String get apiBaseUrl =>
      _override.isNotEmpty ? _override : ApiHost.baseUrl;

  /// Public web app origin used to build shareable invoice links
  /// (`<origin>/f/<publicId>`). In production nginx serves the webapp and the
  /// API under the same origin, so stripping `/api` from the API base is the
  /// right default. Override with `--dart-define=PUBLIC_APP_URL=...`.
  static String get publicBaseUrl {
    final raw =
        (_publicOverride.isNotEmpty ? _publicOverride : apiBaseUrl).trim();
    var base = raw.replaceFirst(RegExp(r'/+$'), '');
    if (base.endsWith('/api')) {
      base = base.substring(0, base.length - 4);
    }
    return base.replaceFirst(RegExp(r'/+$'), '');
  }

  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 20);
}
