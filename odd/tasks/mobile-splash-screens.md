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

### S2 — Pantalla #1 (onboarding, not transient loading)
- `SplashPage` stays on screen as the first onboarding page until the user taps **Siguiente** (goes to `/pos-showcase`) or **Saltar** (goes to `/login`). `authControllerProvider.bootstrap()` runs in the background: a saved session still redirects to `/home`, but logged-out users are never auto-advanced.
- A test asserts the splash brand assets are bundled.

### S3 — Cards collage redesign (reference `splash-socius-1.jpg`)
User (verbatim): "Quiero algo asi, para lo que esta orientado Socius. Que tenga Pequenos Negocios, Salones, y cosas asi, que sean 3. el fondo asi gris neutro, degradado mas oscuro en los bordes y mas claro en el centro (borde circular)"
- Full-screen Flutter splash artwork `assets/brand/splash_socius_cards.png` (feathered edges) shows three stacked cards: **Pequeños negocios** (Ventas, Inventario, Clientes), **Salones** (Agenda, Servicios, Caja) and **Tiendas online** (Catálogo, Pedidos, Envíos), over a neutral radial-gray vignette (lighter center, darker edges) built in Flutter.
- `SplashPage` renders the artwork with `BoxFit.contain` so the three cards never crop, a fade/scale entrance, the white Socius bulb + wordmark, orange spinner and "Cargando tu sesión…".
- Native Android/iOS launch screens use the matching neutral dark gray `#23262B` with the white bulb, so the OS launch → Flutter artwork handoff stays in the same palette.
- `socius_lockup_white.png` remains in `assets/brand/` as a reusable brand asset.

### S4 — Pantalla #2: POS storyboard animado
User (verbatim): "Pantalla #2. una pantalla donde por medio de animaciones se vaya haciendo el flujo en la caja, seleccionar productos, se muestra el precio en USDT BCV y Bolivares, y que se pueda ver eso pues, como es el proceso del pos y la venta. algo preciso, nada de videos solo animaciones en codigo."

- `PosShowcasePage` (`/pos-showcase`) renders a fixed 380×560 POS board scaled with `FittedBox` + a single `AnimationController` timeline; no images or video.
- Timeline: board entrance → tap cursor selects **Café molido**, **Queso blanco** and **Harina PAN ×2** → cart lines slide in → USD total counts up while the **USDT**, **BCV** rate and **Bolívares** boxes update → "Cobrar" is tapped → green success overlay ("¡Venta registrada!") summarizes `$12,70`, `12,70 USDT`, `Bs 933,45` and `BCV 73,50 Bs/$`.
- `ShowcaseShell` shares the header (eyebrow/title/subtitle/Saltar), neutral radial vignette and Repetir/Continuar controls with the next intro screen.

### S5 — Pantalla #3: Respaldo y seguridad
User (verbatim): "Pantalla #3. Repaldo y seguridad de los datos. aca un candado o algo asi que demuestre robuztes y seguridad"

- `SecurityShowcasePage` (`/security-showcase`) is a code-driven security storyboard: concentric radar rings, rotating dashed arcs, orbiting data dots, floating cloud/shield badges and a custom-painted padlock whose shackle floats up while open then snaps shut with a shockwave and green check badge.
- Three cream-card reassurance rows slide in: **Respaldo automático**, **Acceso protegido** and **Siempre disponible**, plus a "Protegido y respaldado" pill.
- Intro flow (unauthenticated cold start): **Pantalla #1 waits for Siguiente** → POS #2 (Siguiente) → Security #3 (Empezar) → Login. `showcaseSeenProvider` keeps later sign-outs on login; authenticated starts go Splash → Home. Saltar skips the intro; **Repetir on #2/#3 navigates back to `/splash`** so the intro replays from Pantalla #1 and waits for Siguiente again; Empezar closes #3 into login.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |
| T2 | S3 | inline | — |
| T3 | S4 | inline | — |
| T4 | S5 | inline | — |

---

## Log

- **L1** (user): "quiero tener plantallas splash"
- **L2** (assistant): generated brand assets from `identidad/`, wired Android (legacy + Android 12+) and iOS native launch screens, and rebuilt the Flutter splash page with the white lockup and orange loader.
- **L3** (user): "En Documents, Pantalla #1. splash-socius-1.jpg Quiero algo asi..." → replaced the indigo tile splash with the three-card Socius verticals collage on a neutral radial-gray vignette; native launch backgrounds moved to `#23262B`.
- **L4** (user): "Y, como veo la pantallas splash?? reinie la app y no veo nada, me lleva directo al login." → added the 1.8 s minimum splash duration before `bootstrap()` so the splash is always visible on cold start.
- **L5** (user): "Pantalla #2. una pantalla donde por medio de animaciones se vaya haciendo el flujo en la caja..." → added the code-animated POS storyboard (`PosShowcasePage`) and shared `ShowcaseShell`.
- **L6** (user): "Pantalla #3. Repaldo y seguridad de los datos. aca un candado o algo asi que demuestre robuztes y seguridad" → added the animated padlock/security storyboard (`SecurityShowcasePage`) and chained the intro to Login.
- **L7** (user): "veo es el pos, no veo la primera que te dije. y el boton de Repetir debe hacer es ver el splash desde el inicio" → routed Repetir on #2/#3 back to `/splash` and moved the post-splash decision into `SplashPage` so #1 always runs first.
- **L8** (user): "bien bro, veo la imagen pero solo cuando carga, pero que sea la primera pantalla, y aja uno le de siguiente" → `SplashPage` is now a real first onboarding screen that waits for **Siguiente** (or Saltar) instead of auto-advancing; #2 button renamed to Siguiente.
