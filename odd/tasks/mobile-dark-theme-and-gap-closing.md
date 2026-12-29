# Mobile: graphite dark theme + web-parity gaps

**Objective:** move the mobile dark theme away from purple toward neutral graphite, and close the gaps the web app has and the phone does not (client balance/abono, manual purchase creation, POS layout overflow).
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (`--no-pub`) + targeted `flutter analyze`.

---

## Specs

### S1 — Dark theme without purple
User (verbatim): "no podemos hacer que el color del tema oscuro no sea tan morado? si no mas tirando a gris??"

- Dark mode keeps the orange action (`#FF7A3D`) but the structural color becomes neutral slate `#3A414D` and the surfaces become graphite: surface `#1B1F24`, canvas `#14171B`, border `#2C323A`, ink `#EEF0F6`.
- Containers follow the same grayscale ramp (`surfaceContainerLow #171B20`, `surfaceContainer #1B1F24`, `surfaceContainerHigh #232830`, `surfaceContainerHighest #2B313A`); the navigation bar indicator uses the slate instead of indigo.
- `app_theme_test.dart` pins the new dark tokens and asserts no channel combination drifts back to purple.

### S2 — Client detail with balance and abono
- New `ClientDetailPage`: identity, saldo pendiente, límite de crédito, crédito disponible, total abonado, the list of applied payments and the **Registrar abono** form (`POST /api/clients/:id/payments` with `amountOriginal`/`currency`/`paymentMethod`).
- Client list opens the detail on tap; long press still opens the editor. Client form now also captures estado, notas and the activo/inactivo switch (web parity).

### S3 — Manual purchase creation
- New `PurchaseFormPage`: supplier, due date, notes, product lines (manual or picked from the catalog), totals and the payment method/currency, posted to `POST /api/purchases` with `items` and `payments`.
- The purchases list gets a **Nueva** button next to **Importar factura**.

### S4 — POS layout overflow fix
User (verbatim): "parece errores de resolucion:" (RenderFlex overflow in `DropdownButtonFormField<String>` for the payment method).

- The payment-method dropdown and the amount field now live in two stacked full-width rows instead of a squeezed `Row`, and both dropdowns use `isExpanded: true` with ellipsized labels, so long method names ("Transferencia bancaria") no longer overflow.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1 | inline | — |
| T2 | S2 | inline | — |
| T3 | S3 | inline | — |
| T4 | S4 | inline | — |

---

## Log

- **L1** (user): "no podemos hacer que el color del tema oscuro no sea tan morado? si no mas tirando a gris??"
- **L2** (user): "parece errores de resolucion:" (POS `RenderFlex overflowed by 80 pixels`).
- **L3** (assistant): graphite dark theme, client detail + abono, manual purchase form and the POS payment-row overflow fix.
