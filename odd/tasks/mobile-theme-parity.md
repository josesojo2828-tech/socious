# Mobile theme parity with the web app

**Objective:** align the Flutter app's colors with the Socius web palette so both products look like the same brand in light and dark mode.
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (+ `dart format`).

---

## Specs

### S1 — Same palette tokens as the web
User (verbatim): "y otra cosa, la app movil debe tener los mismos colores que la web..."

- `mobile/lib/src/core/theme/app_theme.dart` stops using the old navy (`#1A2A46`) / gold (`#B2944A`) seed and declares the web tokens from `webapp/src/app/globals.css`:
  - light: primary/action `#EF5F18` (onPrimary ink `#1B1436`), secondary/structure `#261A66` (`onSecondary` cream `#E5E8EF`), canvas `#E5E8EF`, surface `#FFFFFF`, border `#CCD2E0`, ink `#1B1436`;
  - dark: primary `#FF7A3D`, secondary `#2F2380`, surface `#1A1230`, canvas `#120C24`, border `#2E2352`, ink `#EEF0F6`.
- `ThemeData` builds an explicit `ColorScheme` from those tokens plus matching app bar, navigation bar (indigo indicator), inputs (orange focus), filled/outlined buttons, cards, dividers and progress indicator.
- Brand marks (splash, login) use the web indigo tile + orange icon; dashboard accent uses orange instead of gold.
- `mobile/test/app_theme_test.dart` pins the light and dark color tokens to the web hex values.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1 | inline | — |

---

## Log

- **L1** (user): "y otra cosa, la app movil debe tener los mismos colores que la web..."
- **L2** (assistant): replaced the seed-generated blue/gold theme with explicit Socius web tokens, updated splash/login/dashboard usages and added a theme palette test.
