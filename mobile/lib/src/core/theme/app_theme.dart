import 'package:flutter/material.dart';

/// Socius palette — same 60/30/10 tokens as the web (`webapp/src/app/globals.css`):
/// indigo `#261A66` for structure, cream `#E5E8EF` for the canvas and orange
/// `#EF5F18` for actions. Dark mode lifts orange to `#FF7A3D` and indigo to
/// `#2F2380`, matching the web dark theme.
class AppTheme {
  const AppTheme._();

  // Brand tokens (web :root / light daisy theme)
  static const Color orange = Color(0xFFEF5F18);
  static const Color orangeHover = Color(0xFFFF7A3D);
  static const Color orangeSoft = Color(0xFFC24A10);
  static const Color orangeOnDark = Color(0xFFFFB594);
  static const Color indigo = Color(0xFF261A66);
  static const Color indigoHover = Color(0xFF33237F);
  static const Color canvas = Color(0xFFE5E8EF);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color border = Color(0xFFCCD2E0);
  static const Color ink = Color(0xFF1B1436);
  static const Color headingInk = Color(0xFF0F0A26);
  static const Color cream = Color(0xFFE5E8EF);
  static const Color success = Color(0xFF059669);
  static const Color error = Color(0xFFDC2626);

  // Dark tokens (web daisy dark theme)
  static const Color darkPrimary = Color(0xFFFF7A3D);
  static const Color darkSecondary = Color(0xFF2F2380);
  static const Color darkSurface = Color(0xFF1A1230);
  static const Color darkCanvas = Color(0xFF120C24);
  static const Color darkBorder = Color(0xFF2E2352);
  static const Color darkInk = Color(0xFFEEF0F6);

  static ThemeData light() => _build(Brightness.light);

  static ThemeData dark() => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final isDark = brightness == Brightness.dark;

    final primary = isDark ? darkPrimary : orange;
    const onPrimary = ink;
    final secondary = isDark ? darkSecondary : indigo;
    final onSecondary = cream;
    final surfaceColor = isDark ? darkSurface : surface;
    final canvasColor = isDark ? darkCanvas : canvas;
    final borderColor = isDark ? darkBorder : border;
    final inkColor = isDark ? darkInk : ink;
    final muted = isDark ? const Color(0xFFB8BCD0) : const Color(0xFF5B5E73);

    final scheme =
        ColorScheme.fromSeed(
          seedColor: orange,
          brightness: brightness,
        ).copyWith(
          primary: primary,
          onPrimary: onPrimary,
          primaryContainer: isDark
              ? const Color(0xFF5A2A14)
              : const Color(0xFFFFE1D2),
          onPrimaryContainer: isDark
              ? const Color(0xFFFFD7C2)
              : const Color(0xFF5A2208),
          secondary: secondary,
          onSecondary: onSecondary,
          secondaryContainer: isDark ? const Color(0xFF3A2E8C) : indigo,
          onSecondaryContainer: cream,
          tertiary: isDark ? darkPrimary : indigo,
          onTertiary: isDark ? ink : cream,
          error: error,
          onError: Colors.white,
          surface: surfaceColor,
          onSurface: inkColor,
          onSurfaceVariant: muted,
          outline: borderColor,
          outlineVariant: borderColor,
          surfaceTint: Colors.transparent,
          surfaceContainerLowest: surfaceColor,
          surfaceContainerLow: isDark
              ? const Color(0xFF16102B)
              : const Color(0xFFF7F8FB),
          surfaceContainer: isDark ? darkSurface : canvas,
          surfaceContainerHigh: isDark ? const Color(0xFF22183C) : canvas,
          surfaceContainerHighest: isDark
              ? const Color(0xFF2A1F47)
              : const Color(0xFFD7DCE7),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: canvasColor,
      appBarTheme: AppBarTheme(
        backgroundColor: surfaceColor,
        foregroundColor: inkColor,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: surfaceColor,
        surfaceTintColor: Colors.transparent,
        indicatorColor: secondary,
        elevation: 0,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(color: selected ? onSecondary : muted);
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 12,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected ? secondary : muted,
          );
        }),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(borderSide: BorderSide(color: borderColor)),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: borderColor),
        ),
        focusedBorder: OutlineInputBorder(
          borderSide: BorderSide(color: primary, width: 1.5),
        ),
        isDense: true,
        labelStyle: TextStyle(color: muted),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(48),
          backgroundColor: primary,
          foregroundColor: onPrimary,
          disabledBackgroundColor: primary.withValues(alpha: 0.45),
          disabledForegroundColor: onPrimary.withValues(alpha: 0.75),
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: isDark ? cream : indigo,
          side: BorderSide(color: secondary.withValues(alpha: 0.35)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
      cardTheme: CardThemeData(
        color: surfaceColor,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: borderColor),
        ),
      ),
      dividerTheme: DividerThemeData(color: borderColor, thickness: 1),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: primary),
    );
  }
}
