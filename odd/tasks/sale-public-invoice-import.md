# Sale public invoice link, invoice Excel and purchase import

**Objective:** from the POS, store the sale's invoice Excel in MinIO and share an opaque public invoice link (`/f/<publicId>`) that another tenant can paste into purchase creation to load products, quantities and costs without typing them.
**Branch:** `main` (working tree).
**Delivery strategy:** inline; no push/commit without an explicit request.
**Test runner:** `serverapp` → `npm run typecheck` + `npx jest`; `webapp` → `npm run typecheck` + `npm test`.

---

## Specs

### S1 — Opaque public invoice id and share endpoint
- `Sale.publicId` is nullabel unique; new sales get a random URL-safe id (never the sequential `saleNumber`). Legacy sales get one lazily through `POST /api/sales/:id/share`.
- `GET /api/public/invoices/:publicId` returns a sanitized invoice payload (issuer, sale number/date, customer name, items, totals) without auth.

### S2 — POS exports and stores the invoice Excel
- The POS generates the invoice workbook client-side (`.xlsx`) from the persisted sale and uploads it in the same flow to `POST /api/sales/:id/excel`.
- Backend stores it in MinIO under a private `invoice_*` key and persists `Sale.excelKey`; `GET /api/public/invoices/:publicId/excel` streams it with the invoice filename.
- POS success modal shows the public link (copy / open) and offers a local Excel download.

### S3 — Public invoice page
- `/f/[publicId]` renders the invoice (issuer, items, totals) with print, copy-link and Excel download actions; 404 shows a clear message.

### S4 — Purchase import from invoice link
- `POST /api/purchases/import-link` accepts `/f/<publicId>`, the API URL or a bare id, resolves the invoice, matches the buyer's catalog by SKU → barcode → name, and returns purchase lines.
- Unmatched lines stay as free-text lines with the seller's name and unit cost; cancelled invoices are rejected.
- `/dashboard/compras/nuevo` gains an "Importar desde enlace de factura" section that fills the lines, matches the supplier by name when possible and annotates the purchase note.

### S5 — Better POS filters
- POS adds a visible filter bar with **Tipo** (Todos / Productos / Materiales / Servicios), **Disponibilidad** (Todos / Con stock / Sin stock / Bajo pedido), **Categoría** and a **Limpiar filtros** action.

### S6 — Mobile parity
- Mobile POS: always-browsable catalog filtered server-side by kind/availability (`stockStatus`), stock-aware add guard, after-sale dialog with public link + copy button and server-generated Excel stored in MinIO.
- Mobile purchases: "Importar factura" screen pastes a `/f/<publicId>` link, previews matched/unmatched lines, auto-selects supplier by issuer name when possible and registers the purchase.
- Mobile link origin resolves from `PUBLIC_APP_URL` (`--dart-define`), falling back to the API base without `/api`.

---

## Tasks

| ID | S# | Status |
| --- | --- | --- |
| T1 | S1, S2 | done |
| T2 | S3 | done |
| T3 | S4 | done |
| T4 | S5 | done |
| T5 | S6 | done |

---

## Log

- **L1** (user): "lo podemos hacer desde el POS, que el mismo POS exporte un excel… que el excel si es posible que se almacene en el minio… se exporte una factura por un enlace, tipo, dominio.com/f/id_publico… y que ese enlace tipo factura se pueda colocar en algo tipo 'importar' en donde se crean las compras".
- **L2** (user): "en la caja debemos agregar mas filtros, para mostrar productos sin cantidad, y todo eso, y que se vean los filtros bien".
- **L3** (user): "lanzate unos commits de eso, y porfa, metele a la app movil, para tener todo eso operativo."
