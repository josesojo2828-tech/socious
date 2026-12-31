import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:socius_mobile/src/core/theme/app_theme.dart';

/// Locks the mobile palette to the web tokens in `webapp/src/app/globals.css`.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('light theme matches the Socius web palette', () {
    final theme = AppTheme.light();
    final scheme = theme.colorScheme;

    expect(scheme.primary, const Color(0xFFEF5F18)); // web #ef5f18
    expect(scheme.onPrimary, const Color(0xFF1B1436)); // brand-primary-contrast
    expect(scheme.secondary, const Color(0xFF261A66)); // web #261a66
    expect(scheme.secondaryContainer, const Color(0xFF261A66));
    expect(scheme.surface, const Color(0xFFFFFFFF)); // base-100
    expect(scheme.onSurface, const Color(0xFF1B1436)); // base-content
    expect(theme.scaffoldBackgroundColor, const Color(0xFFE5E8EF)); // base-200
    expect(scheme.outlineVariant, const Color(0xFFCCD2E0)); // base-300
  });

  test('dark theme keeps the orange action and drops the purple', () {
    final theme = AppTheme.dark();
    final scheme = theme.colorScheme;

    expect(scheme.primary, const Color(0xFFFF7A3D)); // orange action
    expect(scheme.secondary, const Color(0xFF3A414D)); // neutral slate
    expect(scheme.secondaryContainer, const Color(0xFF3A414D));
    expect(scheme.surface, const Color(0xFF1B1F24)); // graphite surface
    expect(
      theme.scaffoldBackgroundColor,
      const Color(0xFF14171B),
    ); // graphite canvas
    expect(scheme.onSurface, const Color(0xFFEEF0F6));
    expect(scheme.outlineVariant, const Color(0xFF2C323A));
    // No purple left in the dark surfaces: red is the strongest channel.
    expect(scheme.surface.red, lessThan(scheme.surface.blue));
    expect(scheme.outlineVariant.red, lessThan(scheme.outlineVariant.blue));
    expect(
      scheme.secondaryContainer.red,
      lessThan(scheme.secondaryContainer.blue),
    );
  });

  test('typography uses Poppins across the theme', () {
    for (final theme in [AppTheme.light(), AppTheme.dark()]) {
      expect(theme.textTheme.bodyMedium?.fontFamily, 'Poppins');
      expect(theme.textTheme.titleLarge?.fontFamily, 'Poppins');
      expect(theme.textTheme.labelLarge?.fontFamily, 'Poppins');
    }
  });

  test('Poppins font files are bundled', () async {
    for (final weight in [
      'Regular',
      'Medium',
      'SemiBold',
      'Bold',
      'ExtraBold',
    ]) {
      final data = await rootBundle.load('assets/fonts/Poppins-$weight.ttf');
      expect(data.lengthInBytes, greaterThan(1000));
    }
  });
}
