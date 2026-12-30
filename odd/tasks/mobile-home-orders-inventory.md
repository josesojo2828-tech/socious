# Mobile: Inicio, Pedidos, tabs de Inventario, recetas, intro y POS

**Objective:** build the real Home dashboard (KPIs, sales chart grid/line, tables), the Orders inbox tab in Inventario, the Materiales/Servicios/Recetas inventory tabs with recipe editing, and the follow-up mobile/POS fixes (stock cap, clear cart, intro not replayed, POS orders without mandatory email).
**Branch:** `main`. **Delivery:** inline. **Tests:** `mobile` → `flutter test`; `webapp` → vitest; `serverapp` → jest (order spec).

---

## Specs

### S1 — Inicio
User (verbatim): "y vamos a colocar en el Inicio: KPIS: Ventas hoy, Cuentas por cobrar, Cuentas por pagar, Pedidos pendientes / Grafico de ventas (igual como esta en la web, que se puede cambiar de cuadritos a linear) / Tablas: Cuentas por cobrar, Cuentas por pagar, Pedidos"

- KPIs from `/api/sales/report` (today + yesterday), `/api/purchases/report` and `/api/orders?status=PENDING` (only when `planModules` has `ORDERS`): Ventas hoy (con delta vs ayer), Cuentas por cobrar, Cuentas por pagar, Pedidos pendientes.
- Sales chart: last 4 weeks heat grid (weeks × Lun–Dom) from `/api/sales?from=<27 days ago>` and a line chart, toggled by two icon buttons (like the web).
- Tables (top 5, newest first): Cuentas por cobrar, Cuentas por pagar and Pedidos (gated on `ORDERS`).

### S2 — Inventario: tabs + recetas
User (verbatim): "En el inventario necesitamos ver tipo una tab para los pedidos." / "lo de Inventario si necesitamos varias tabs, Materiales, Servicios, las Recetas, por cierto, lo de las recetas no veo donde se crean, qlq con eso?"

- Inventory tab host: Productos, Materiales, Servicios, Recetas (+ Pedidos only with the `ORDERS` module), lazily built, scrollable chips.
- Productos: plain catalog (exclude raw materials and services). Materiales: `GET /api/products/raw-materials` with usedIn, gated by `inventory.useRawMaterials`. Servicios: `GET /api/products?isService=true`, gated by `inventory.useServices`. Recetas: composite products (`isComposite`), gated by `useRawMaterials`.
- **Recetas**: there is no separate web module; a "receta" is a composite product/service (BOM: `isComposite` + `components`). Mobile product form gains the **Componentes (receta)** section (material picker + quantity + add/remove) that posts `components` when `useRawMaterials` is on, so recipes can be created/edited from the phone. Product detail lists the recipe components.

### S3 — Pedido solo con el cliente
User (verbatim): "a la hora de hacer un pedido, Debe ser solo el cliente, no es obligatorio que tenga correo"

- Web POS "Pedido" mode: selecting the client is enough; the email guard is gone. `buildPosOrderPayload` copies email/phone only when present.
- Server: the "WhatsApp o correo" contact requirement applies to the public storefront only; internal POS orders (`internalOk`) can have neither.

### S4 — La intro no se repite en cada restart
User (verbatim): "otra cosa que veo es que siempre al hacer el hot reloat o hot restart se me muestran las splash qlq con eso??"

- `socius.intro_seen` persisted in secure storage (restored before `runApp`). First run shows Splash → POS → Security → Login; once seen, restarts wait on `/boot` while the session validates and land on `/home` or `/login`.
- Session bootstrap moved to `SociusApp` (no longer tied to the Splash page).

### S5 — POS: tope por stock
User (verbatim): "en el POS no debo poder agregar mas cantidad de la que tiene el producto"

- Adding/increasing a stock-tracked product (not service, not made-to-order) is capped at `product.stock`; the + button is disabled at the limit and a snackbar explains. Services/made-to-order stay unlimited.

### S6 — POS: vaciar carrito
User (verbatim): "en el POS, necesitamos un boton para vaciar, o sea, como un reset"

- "Vaciar" button in the checkout sheet header with confirmation dialog; clears the cart and closes the sheet.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1 | inline | — |
| T2 | S2 | inline | — |
| T3 | S3 | inline | — |
| T4 | S4 | inline | — |
| T5 | S5, S6 | inline | — |

---

## Log

- **L1** (user): "y vamos a colocar en el Inicio: KPIS…" → dashboard page + metrics + tests.
- **L2** (user): "lo de Inventario si necesitamos varias tabs, Materiales, Servicios, las Recetas…" → tabs + recipe editor.
- **L3** (user): "a la hora de hacer un pedido, Debe ser solo el cliente…" → POS payload helper + server `internalOk`.
- **L4** (user): "otra cosa que veo es que siempre al hacer el hot reloat o hot restart se me muestran las splash…" → persisted intro + `/boot`.
- **L5** (user): stock cap + "boton para vaciar" in POS.
- Evidencia: `flutter test` 78/78; `flutter analyze` solo infos de deprecación de `material.dart`; vitest 84 files / 881 tests; jest order spec 25/25; webapp `tsc --noEmit` 0 errores.
