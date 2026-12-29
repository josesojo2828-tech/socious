import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('splash brand assets are bundled', () async {
    final lockup = await rootBundle.load(
      'assets/brand/socius_lockup_white.png',
    );
    final bulb = await rootBundle.load(
      'assets/brand/socius_bombillo_white.png',
    );
    final cards = await rootBundle.load('assets/brand/splash_socius_cards.png');
    final indigoBulb = await rootBundle.load(
      'assets/brand/socius_bombillo_indigo.png',
    );
    expect(lockup.lengthInBytes, greaterThan(0));
    expect(bulb.lengthInBytes, greaterThan(0));
    expect(cards.lengthInBytes, greaterThan(0));
    expect(indigoBulb.lengthInBytes, greaterThan(0));
  });
}
