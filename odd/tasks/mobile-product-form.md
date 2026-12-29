# Mobile product form parity + inventory FAB

**Objective:** complete the mobile product create/edit form (matching the fields the backend/web already support), fix edit-mode payload bugs, and simplify the inventory header to a single floating create action.
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline; no push without an explicit request.
**Test runner:** `mobile` → `flutter test` (`--no-pub`) + targeted `flutter analyze`.

---

## Specs

### S1 — Product creation was missing fields
User (verbatim): "a la creacion de producto no le faltan cosas???"

- Mobile product form now covers: description, color (with live swatch), barcode scanner button, SKU validation, supplier picker, category picker, status (`ACTIVE`/`INACTIVE`/`ON_SALE`/`OUT_OF_STOCK`), service duration (5–480 min), made-to-order, raw-material toggle (when `useRawMaterials`), storefront visibility (when plan has `CATALOG_ONLINE` or product already public), wholesale price + minimum (when tenant is wholesaler), and units loaded from `GET /api/units` with a fallback.
- `ProductSummary` parses the fields the edit form needs: `costPriceUSD`, `description`, `color`, `categoryId`, `supplierId/name`, `wholesalePriceUSD`, `wholesaleMinQuantity`, `durationMinutes`, `isPublic`, `tracksLots`, `isComposite`.
- `ProductDraft.toJson(editing:)` fixes edit bugs: never sends `stock` on PATCH (Kardex owns it), preserves prefills for cost/public/status/etc., sends `null` to clear optional text/relations, clamps service duration behavior (`durationMinutes` only when needed for older backend compatibility).
- Tenant settings view now parses `wholesaler` and `planModules` (`hasCatalogOnline`); supplier options and unit options providers added.
- Unit tests cover draft create/edit payload differences and model parsing.

### S2 — Inventory header cleanup + FAB
User (verbatim): "en productos vamos a quitar lo de arriba que dice Nuevo producto, y Categorias, y haz un boton flotante para crear botones"

- `InventoryPage` drops the top row with **Nuevo producto** and **Categorías** buttons; the list starts with the search + scanner row.
- A `FloatingActionButton` (`+`, tooltip "Nuevo producto") now opens the create form; list bottom padding leaves room for it.

### S3 — Restored brand asset for running dev sessions
- `mobile/assets/brand/socius_bombillo_indigo.png` restored (37 KB) so an already-running `flutter run` that cached the old asset manifest can sync hot restarts instead of throwing `PathNotFoundException`.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1, S2 | inline | — |
| T2 | S3 | inline | — |

---

## Log

- **L1** (user): "a la creacion de producto no le faltan cosas???"
- **L2** (user): "en productos vamos a quitar lo de arriba que dice Nuevo producto, y Categorias, y haz un boton flotante para crear botones"
- **L3** (assistant): completed the mobile product form fields/bug fixes, replaced inventory header buttons with a create FAB, and restored the deleted bulb asset to unblock the user's hot restart.
