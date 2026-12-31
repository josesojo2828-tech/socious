import 'package:flutter/material.dart';

/// Socius palette — same 60/30/10 tokens as the web (`webapp/src/app/globals.css`):
/// indigo `#261A66` for structure, cream `#E5E8EF` for the canvas and orange
/// `#EF5F18` for actions.
///
/// Dark mode keeps the orange action but drops the purple: the structural
/// color becomes a neutral slate gray (`#3A414D`) and the surfaces go from
/// purple-tinted to graphite (`#1B1F24` / `#14171B`), so the phone reads as
/// "dark gray app with orange accents" instead of a purple app.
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

  // Dark tokens (graphite instead of purple)
  static const Color darkPrimary = Color(0xFFFF7A3D);
  static const Color darkSecondary = Color(0xFF3A414D);
  static const Color darkSecondaryHover = Color(0xFF4B5462);
  static const Color darkSurface = Color(0xFF1B1F24);
  static const Color darkCanvas = Color(0xFF14171B);
  static const Color darkBorder = Color(0xFF2C323A);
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
    final muted = isDark ? const Color(0xFFAEB5C0) : const Color(0xFF5B5E73);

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
          secondaryContainer: isDark ? darkSecondary : indigo,
          onSecondaryContainer: isDark ? Colors.white : cream,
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
              ? const Color(0xFF171B20)
              : const Color(0xFFF7F8FB),
          surfaceContainer: isDark ? darkSurface : canvas,
          surfaceContainerHigh: isDark ? const Color(0xFF232830) : canvas,
          surfaceContainerHighest: isDark
              ? const Color(0xFF2B313A)
              : const Color(0xFFD7DCE7),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      fontFamily: 'Poppins',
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
            color: selected ? (isDark ? Colors.white : secondary) : muted,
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
