/// ⚙️ Configuración del servidor al que apunta la app.
///
/// Por defecto apunta a **producción** (`https://api.sociusve.com`), así que
/// `flutter run` / `flutter build` funcionan contra el backend real sin tocar
/// nada.
///
/// Para desarrollo local podés editar este archivo o, mejor, usar
/// `--dart-define` (tiene prioridad sobre lo que esté acá):
/// - Emulador Android contra backend local:
///   `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001`
/// - Teléfono en la misma red:
///   `flutter run --dart-define=API_BASE_URL=http://192.168.1.10:3001`
class ApiHost {
  const ApiHost._();

  /// DNS o IP del backend (sin `http://` ni puerto).
  static const String host = 'api.sociusve.com';

  /// Puerto del backend (443 para HTTPS de producción).
  static const int port = 443;

  /// `true` para https (producción). `false` para http local.
  static const bool useHttps = true;

  static String get baseUrl {
    final scheme = useHttps ? 'https' : 'http';
    final isDefaultPort =
        (useHttps && port == 443) || (!useHttps && port == 80);
    return isDefaultPort ? '$scheme://$host' : '$scheme://$host:$port';
  }
}
