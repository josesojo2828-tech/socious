# Branded mobile splash screens

**Objective:** replace the default white Flutter launch screens with branded Socius splash screens on Android and iOS, and elevate the in-app splash page shown while the session boots.
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (+ `dart format`).

---

## Specs

### S1 — Branded native launch (Android + iOS)
User (verbatim): "quiero tener plantallas splash"

- Native launch background is the Socius structural indigo `#261A66` with the white Socius bulb isologo centered (matching the web palette).
- Android: density-bucketed `launch_logo.png` drawables (`mdpi`…`xxxhdpi`), `launch_background.xml` (legacy and v21) composed of `@color/splash_background` + centered bitmap; Android 12+ gets `values-v31/styles.xml` / `values-night-v31/styles.xml` using `windowSplashScreenBackground` and `windowSplashScreenAnimatedIcon`.
- iOS: `LaunchScreen.storyboard` background is `#261A66`; `LaunchImage.imageset` 1x/2x/3x now hold the white bulb instead of the 1×1 placeholder.
- Brand raster assets are derived from `identidad/` (bulb SVG + vertical lockup): `mobile/assets/brand/socius_bombillo_white.png` and `mobile/assets/brand/socius_lockup_white.png`.

### S2 — In-app splash page
- `SplashPage` fills the screen with `#261A66` plus subtle orange/white radial glows, a fade/scale entrance of the white vertical lockup (`assets/brand/socius_lockup_white.png`), the "GESTIÓN COMERCIAL" eyebrow, an orange loading spinner and "Cargando tu sesión…".
- The existing `authControllerProvider.bootstrap()` post-frame kick-off is preserved; the native → Flutter handoff shares the same background color.
- `pubspec.yaml` declares `assets/brand/`; a test asserts the splash assets are bundled.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |

---

## Log

- **L1** (user): "quiero tener plantallas splash"
- **L2** (assistant): generated brand assets from `identidad/`, wired Android (legacy + Android 12+) and iOS native launch screens, and rebuilt the Flutter splash page with the white lockup and orange loader.
