# Mobile login redesign (blue header + rounded sheet)

**Objective:** replace the centered login layout with the web-aligned structure the user described: indigo/blue top area with the bulb logo and a theme-colored rounded-top modal sheet holding "Bienvenido a Socius", fields, submit button, password-recovery placeholder and social placeholders.
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (+ `dart format`).

---

## Specs

### S1 — Blue top with bulb logo + theme-colored rounded modal sheet
User (verbatim): "bien bien, ahora vamos a mejorar esa vista de login, quiero que arriba sea, aja un azul como la web de base, y abajo tipo modal (la parte superior redondeada) que arriba que se vea el logo (el bombillo) y el titulo Biembenido a Socius."

- Login page (`LoginPage`) uses the web structural indigo `#261A66` (`AppTheme.indigo`) with a subtle lifted-indigo gradient and decorative translucent circles as the top area (~26% height, clamped 116–216 px).
- The **white bulb logo** (`assets/brand/socius_bombillo_white.png`) sits centered in the blue header with a soft glow (moved out of the sheet on round 2).
- The sheet with `BorderRadius.vertical(top: Radius.circular(34))` uses the active device theme (`colorScheme.surface`), with a grab handle, title **"Bienvenido a Socius"** and subtitle "Iniciá sesión para gestionar tu negocio." Fields, labels, links, social tiles, dividers and error box all read colors from `Theme.of(context).colorScheme`, so `MaterialApp` (`theme` + `darkTheme` + `themeMode: ThemeMode.system`) switches the sheet automatically between light and dark.
- The sheet scrolls with a `SingleChildScrollView` so the keyboard never hides fields.

### S2 — Fields, submit, placeholder recovery and social buttons
- Email + password fields (existing validation/error handling and keys `login-email`, `login-password`, `login-submit` preserved) with leading mail/lock icons, theme `surfaceContainerLow` fills, theme `outlineVariant` borders, primary focus border, eye toggle and inline validation errors.
- Password label row carries the placeholder link **¿Olvidaste tu contraseña?**; primary orange `#EF5F18` button **Entrar** with loading spinner.
- Below an "o seguinos en" divider, three placeholder social buttons with labels: **WhatsApp** (custom speech-bubble/handset glyph), **Instagram** (gradient camera glyph) and **Facebook** (`Icons.facebook_rounded`).
- Recovery, WhatsApp, Instagram and Facebook have no real destination yet; tapping shows a floating "estará disponible próximamente." snackbar.
- Login widget test renders the screen, asserts the white bulb in the blue header, checks the sheet follows light/dark `colorScheme.surface` and asserts the placeholder snackbar.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |

---

## Log

- **L1** (user): "bien bien, ahora vamos a mejorar esa vista de login, quiero que arriba sea, aja un azul como la web de base, y abajo tipo modal (la parte superior redondeada) que arriba que se vea el logo (el bombillo) y el titulo Biembenido a Socius."
- **L2** (user): "abajo en lo que seria tipo modal, serian los campos, el boton para entrar el enlace (roto) para recuperar password) y abajo las redes sociales un boton para ir a ws, uno para ig, y otro para fb, todos esos enlaces rotos aun no se tienen."
- **L3** (assistant): rebuilt `LoginPage` with the indigo header + rounded sheet, bulb logo, "Bienvenido a Socius", styled fields/button, recovery link and WhatsApp/Instagram/Facebook placeholders (snackbar "próximamente"); added widget + asset tests.
- **L4** (user): "el logo debe ir arriba en lo azul. y el \"modal\" debe ser del color del tema, tenemos tema acorde al dispositivo, no?" → moved the white bulb to the blue header and made the sheet/fields/logos/buttons theme-aware (`ThemeMode.system`), verified with a dark-theme widget test.
