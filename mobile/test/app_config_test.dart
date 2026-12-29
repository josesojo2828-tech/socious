import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/config/api_host.dart';
import 'package:socius_mobile/src/core/config/app_config.dart';

void main() {
  test('production API host is the default base URL over HTTPS', () {
    expect(ApiHost.host, 'api.sociusve.com');
    expect(ApiHost.useHttps, isTrue);
    expect(ApiHost.baseUrl, 'https://api.sociusve.com');
    expect(AppConfig.apiBaseUrl, 'https://api.sociusve.com');
  });

  test('share links point to the web app, not the API subdomain', () {
    expect(AppConfig.publicBaseUrl, 'https://www.sociusve.com');
  });
}
