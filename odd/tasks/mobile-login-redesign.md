# Mobile login redesign (blue header + rounded sheet)

**Objective:** replace the centered login layout with the web-aligned structure the user described: indigo/blue top area and a white rounded-top modal sheet holding the bulb logo, "Bienvenido a Socius", fields, submit button, password-recovery placeholder and social placeholders.
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (+ `dart format`).

---

## Specs

### S1 — Blue top + rounded modal sheet with brand lockup
User (verbatim): "bien bien, ahora vamos a mejorar esa vista de login, quiero que arriba sea, aja un azul como la web de base, y abajo tipo modal (la parte superior redondeada) que arriba que se vea el logo (el bombillo) y el titulo Biembenido a Socius."

- Login page (`LoginPage`) uses the web structural indigo `#261A66` (`AppTheme.indigo`) with a subtle lifted-indigo gradient and decorative translucent circles as the top area (~24% height, clamped 96–210 px).
- A white sheet with `BorderRadius.vertical(top: Radius.circular(34))` overlaps below, with a grab-handle bar, the indigo bulb asset (`assets/brand/socius_bombillo_indigo.png`) inside a soft `#F1F0FA` circle, the title **"Bienvenido a Socius"** and subtitle "Iniciá sesión para gestionar tu negocio."
- Page keeps the light web look even in dark system mode; sheet scrolls with a `SingleChildScrollView` so the keyboard never hides fields.

### S2 — Fields, submit, placeholder recovery and social buttons
- Email + password fields (existing validation/error handling and keys `login-email`, `login-password`, `login-submit` preserved) with leading mail/lock icons, rounded `#F7F8FC` fills, indigo focus border, eye toggle and inline validation errors.
- Password label row carries the placeholder link **¿Olvidaste tu contraseña?**; primary orange `#EF5F18` button **Entrar** with loading spinner.
- Below an "o seguinos en" divider, three placeholder social buttons with labels: **WhatsApp** (custom speech-bubble/handset glyph), **Instagram** (gradient camera glyph) and **Facebook** (`Icons.facebook_rounded`).
- Recovery, WhatsApp, Instagram and Facebook have no real destination yet; tapping shows a floating "estará disponible próximamente." snackbar.
- New indigo bulb asset generated from `identidad/socius_bombillo_white.svg`; login widget test renders the screen and asserts the placeholder snackbar; brand-assets test covers the new icon.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |

---

## Log

- **L1** (user): "bien bien, ahora vamos a mejorar esa vista de login, quiero que arriba sea, aja un azul como la web de base, y abajo tipo modal (la parte superior redondeada) que arriba que se vea el logo (el bombillo) y el titulo Biembenido a Socius."
- **L2** (user): "abajo en lo que seria tipo modal, serian los campos, el boton para entrar el enlace (roto) para recuperar password) y abajo las redes sociales un boton para ir a ws, uno para ig, y otro para fb, todos esos enlaces rotos aun no se tienen."
- **L3** (assistant): rebuilt `LoginPage` with the indigo header + white rounded sheet, indigo bulb logo, "Bienvenido a Socius", styled fields/button, recovery link and WhatsApp/Instagram/Facebook placeholders (snackbar "próximamente"); added widget + asset tests.
