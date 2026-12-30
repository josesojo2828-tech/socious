# Mobile: web settings parity (Configuración)

**Objective:** migrate the whole web Configuration surface (`/dashboard/configuracion`, `SettingsSurface` and its panels) to the Flutter app.
**Branch:** `main` (same working branch the mobile slices use).
**Delivery strategy:** inline, work units; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` + targeted `flutter analyze`.

---

## Specs

### S1 — Configuración completa en la app
User (verbatim): "vamos a migrar todo el tema de las configuraciones de la web para la app movil"

- The mobile Configuración screen mirrors the web tabs and their section visibility:
  General, Identidad, Organización y Equipo, Tienda, Reservas, Inventario, Pagos,
  Cashea (BNPL), Ventas a crédito, Devoluciones, Notificaciones.
- Visibility matches the web (`settings-visibility.ts`, `SettingsSurface.tsx`):
  - `platformAdmin` = user `permits.name`/`permitId` in ADMIN/SUPERADMIN. The client
    hides `cash`, `shipping`, `routes`, `plans`, `rawMaterials`, `services`,
    `returns`, `notifications` and `store` unless platform admin.
  - Plan gates: `SHIPPING` → delivery types, `ROUTES` → routes, `CATALOG_ONLINE` →
    Tienda, `AGENDA` → Reservas, `NOTIFICATIONS` → Notificaciones.
  - `manualGrants` includes `BRANCHES` → Sucursales.
  - Identidad only for `ORGANIZATION` workspaces.
- Every change saves against `GET/PATCH /api/settings` (the same section-merge the web
  does); rejected patches roll back and show the API message.

### S2 — Contrato completo de ajustes
- `TenantSettingsView` mirrors the full `TenantSettings` contract (cash, currencies ×5,
  fulfillment, shipping, delivery, routes, returns, credit, cashea, payments,
  purchases, inventory, storefront, booking, notifications) plus the computed fields
  (`planModules`, `manualGrants`, `planId`, `wholesaler`, `meatProcessing`).
- Safe defaults equal the backend `DEFAULT_TENANT_SETTINGS`; missing keys never crash.

### S3 — General
- Mayorista and Carnes y Procesados (platform admin) via
  `PATCH /api/organizations/:id/wholesaler` and `.../meat-processing`.
- Caja (`cash.shiftControl`) and Monedas visibles (USD, VES, USDT, BCV, EUR).
- Tipos de entrega (PICKUP/DELIVERY/SHIPPING) + Coordinación (WHATSAPP/PHONE/EMAIL) for
  `SHIPPING`; Rutas (`routes.enabled`) for `ROUTES`.
- Sucursales (list + create via `/api/branches`) for `BRANCHES` grant.
- Planes (read-only, `/api/subscription?limit=20&selected=true`).

### S4 — Inventario
- Materia prima / Servicios toggles (locked ON for plan `STUDIO`).
- Unidades de medida CRUD (`/api/units`), Tallas CRUD (`/api/sizes`) and Categorías
  CRUD (`/api/categories/mine?includeInactive=1`).

### S5 — Pagos
- "Datos del pago" (`payments.instructions`, max 2000).
- Métodos de pago: built-ins toggled through `payments.disabledCodes`, custom CRUD
  (`/api/tenant-payment-methods`), per-method details (`payments.details`), primary
  method (`payments.primaryCode`), built-ins from `/api/payment-methods/options`
  (CASHEA excluded here).
- Mensaje de cobro: template with `{{cliente}}` / `{{monto}}` / `{{metodo_pago}}`,
  variables chips, live preview and max 1000 chars (`payments.collectionMessage`).

### S6 — Ventas a crédito, Devoluciones y Notificaciones
- Crédito: initial percent chips (0/10/20/30/50), cadence (QUINCENAL, MONTHLY,
  EVERY_N_DAYS, FREE), `everyNDays` (1–365) and `monthlyDay` (1–28).
- Devoluciones: reasons list with add/remove/re-enable defaults (`returns.reasons`).
- Notificaciones: lowStock, creditDue, orderReceived, saleCreated switches.

### S7 — Tienda y Reservas
- Tienda: WhatsApp number (digits only, saved to `storefront.whatsapp`) + public URL.
- Reservas: `booking.enabled` switch with the web hint.

### S8 — Cashea (BNPL)
- enabled, allianceType (BASE/EXPRESS), commissions, down payment percent,
  installments, settlement day, saved as the full `cashea` section; simulator of the
  merchant payout like the web (Base vs Express).

### S9 — Identidad
- `GET/PATCH /api/organizations/identity`: logo URL, brand colors, email, phone,
  website, address, coordinates; `taxId` and `slug` read-only.

### S10 — Organización y Equipo
- Team list from `GET /api/organizations/:id` (members with role/status/color);
  management actions as the API allows.

### S11 — Apariencia (tema claro / oscuro / sistema)
User (verbatim): "En configuraciones hace falta el tema de cambiar el tema claro oscuro y eso."

- Configuración gets an **Apariencia** section with Claro / Oscuro / Sistema chips.
- The choice is device-local (not a tenant setting), persisted in secure storage
  (`socius.theme_mode`) and applied by `SociusApp` (`themeMode`); defaults to
  following the system.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |
| T2 | S3 | inline | — |
| T3 | S4 | inline | — |
| T4 | S5 | inline | — |
| T5 | S6 | inline | — |
| T6 | S7 | inline | — |
| T7 | S8 | inline | — |
| T8 | S9 | inline | — |
| T9 | S10 | inline | — |
| T10 | S11 | inline | — |

---

## Log

- **L1** (user): "vamos a migrar todo el tema de las configuraciones de la web para la app movil"
- **L2** (user, POS): "en el POS hagamos que mientras se seleccionen productos, abajo salga una barrita… Total: XYZ BCV BS y un boton que diga… Ver… y luego ahi si se suba la modal para seleccionar un cliente, y ver el carrito completo".
  POS overflow (102 px a 360×608) resuelto en `pos_page.dart`: barra inferior de total
  (USD + Bs BCV) con botón **Ver** que abre una modal con carrito completo (cantidades),
  cobro, monto, cliente y **Cobrar y registrar**. Tests `test/pos_page_test.dart`.
- **L3** (user): "En configuraciones hace falta el tema de cambiar el tema claro oscuro y eso."
  → S11: `theme_controller.dart` (preferencia local persistida) + sección Apariencia en
  `settings_page.dart` + `SociusApp` usa `themeMode` del controlador. Tests
  `test/theme_controller_test.dart` (4). Suite móvil 54/54.
