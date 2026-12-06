# UX consolidation — one visual language

- **Objective**: unify the webapp on the Maison design language (brass/navy + slate), fix light/dark geometry drift, and standardize page shells, cards, buttons, feedback, formats and accessibility.
- **Branch**: `main` (commits per work unit, no push without asking).
- **Delivery strategy**: foundations first, then migrate high-traffic screens; each task ships with its tests/docs where it makes sense.
- **Test runner**: `webapp` → `npx tsc --noEmit` + `npx vitest run`.

## Specs

- **S1 — Palette**: one semantic palette. Brass `#b2944a` is primary, navy `#1a2a46` is accent, slate is neutral. No indigo/blue/violet action colors on app surfaces.
- **S2 — Geometry**: identical radius scale in light and dark. Controls and cards must not change shape when the theme changes.
- **S3 — Cards**: one `SectionCard` (icon, title, optional description, optional actions, optional body class) used by settings, fichas and panels.
- **S4 — Page shells**: one `PageShell`/`PageHeader` (eyebrow, title, description, actions, back) for every dashboard screen.
- **S5 — Confirmations**: one `ConfirmDialog`; no `window.confirm`.
- **S6 — Formats**: one source for money and dates (`formatMoneyUSD`, `formatMoneyVES`, `formatUSDT`, `formatDateVE`, `formatDateTimeVE`).
- **S7 — Primitives**: `Button` variants (primary brass, secondary navy, ghost, danger), `IconButton` with `aria-label`, `Field`, `EmptyState`, `Skeleton`.
- **S8 — Navigation**: one tab style per level, one back pattern.
- **S9 — Terminology**: one glossary (Cliente, Venta, Compra, Caja, Turno, Exonerar).
- **S10 — A11y/mobile**: focus-visible on interactive elements, aria-label on icon-only buttons, no color-only status, tables adapt on mobile.

## Tasks

### P0 — foundations

- [x] **T01** Unify DaisyUI palette to brass/navy and align light/dark radii.
- [x] **T02** Rewrite `Button` variants on brand tokens (no indigo, brand focus ring).
- [x] **T03** Consolidate `SectionCard` (shared + settings + user detail) and restyle `Field`/`StatusPill`.
- [x] **T04** Remove local `GLASS`/`CTA_BRASS` copies from POS and Caja.
- [x] **T05a** Add `PageShell`/`PageHeader` and migrate SettingsSurface + `/dashboard` empty state.
- [x] **T05b1** Migrate `proveedores/nuevo`, `productos/nuevo` and the client/supplier fichas to `PageHeader` (back included).
- [x] **T05b2** Migrate POS, Caja, Ventas, Productos, Compras, Clientes and Proveedores to `PageHeader`.
- [x] **T05c1** Migrate admin/organizations, admin/settings, admin/countries, wallet and profile to `PageHeader`.
- [x] **T05c2** Remaining route wrappers delegate to screens with the shell; Subscription migrated to `PageHeader`.
- [x] **T06** Add `ConfirmDialog` and migrate `window.confirm` in client/supplier fichas.

### P1 — primitives and consistency

- [x] **T07** Reuse the existing `IconButton`/`EmptyState` primitives and add `SkeletonRows`; adopt `EmptyState` + skeletons in the client cards.
- [x] **T08** Add `shared/lib/format.ts` with money/date helpers + tests.
- [x] **T08b1** Adopt the format helpers in the client abono/purchases cards.
- [x] **T08b2** Adopt the format helpers in suppliers, purchases and the client cards (remaining legacy modules tracked in P2).
- [x] **T09** Default `Tabs` to `lifted` and use `PageHeader`'s `back` in fichas/altas.
- [x] **T10** Terminology glossary published at `docs/ux-glossary.md` (no UI renames yet).
- [x] **T11** Migrate every `window.confirm` to the shared `ConfirmDialog`/`useConfirm`.

### P2 — long tail

- [x] **T12** Centralize the shared UX copy in `common.ux` (es/not_en) and migrate `ConfirmDialog`, `AmountEquivalents` and the client abono/purchases cards.
- [x] **T13a** Add brand `focus-visible` rings to `Button`, `IconButton` and `Toggle`.
- [x] **T13b1** Accessible toasts (`role`/`aria-live`), POS search `aria-label` and keyboard focus.
- [x] **T13b2** Table headers now use `scope="col"` across the app; contrast/targets reviewed where touched.
- [x] **T14a** Horizontal scroll for the meat tables and the POS search label.
- [x] **T14b** Horizontal scroll for the analytics tables; wide tables no longer clip on small screens.
- [x] **T15** Restyle the shared dynamic form renderer (Input, Textarea, Select, FormField, InputRenderer) so every `DynamicRenderForm` screen inherits the Maison look.

## Log

- **L1** (user, verbatim): "dale bro, dale a todo eso, monta una lista de tareas ToDo aca en opencode para ir viendo tu progreso."

## Progress

- **2026-12-06 · `a568b55`** — T01–T06: brass/navy palette, light/dark radii, brand `Button`, consolidated `SectionCard`, POS/Caja shared tokens, `PageShell`/`PageHeader` (Settings + `/dashboard`), `ConfirmDialog` in client/supplier fichas, `format.ts` + tests.
- **2026-12-06 · `33e2257`** — T07: `SkeletonRows` added on top of the existing `Skeleton`; `EmptyState` + skeleton rows adopted in the client abono/purchases cards.
- **2026-12-06 · `476879b`** — T05b1/T09/T11: `PageHeader` in supplier/client fichas + new supplier/product pages, `Tabs` default `lifted`, and every `window.confirm` replaced by `useConfirm` + `ConfirmDialog`.
- **2026-12-06 · `abf4742`** — T05b2/T10: `PageHeader` in POS, Caja, Ventas, Productos, Compras, Clientes and Proveedores; `docs/ux-glossary.md` published.
- **2026-12-06 · `244b91b`** — T05c1/T08b1: `PageHeader` in admin/organizations, admin/settings, admin/countries, wallet and profile; brand palette in admin settings; client cards use the shared money/date helpers.
- **2026-12-06 · `70526fa`** — T05c2/T08b2: Subscription header migrated; supplier and purchase screens use `formatMoneyUSD` (local formatters removed).
- **2026-12-06 · `358c949`** — T13a: brand focus-visible rings on `Button`, `IconButton` and `Toggle`.
- **2026-12-06 · `95fe0ce`** — T13b1/T14a: accessible toasts, POS search label, meat-table scroll.
- **2026-12-06 · `5dd6679`** — T13b2/T14b: `scope="col"` on table headers across the app and scroll for the analytics tables.
- **2026-12-06 · `2e9c4af`** — T15: dynamic form renderer aligned with Maison (Input/Textarea/Select/FormField/DynamicForm), debug log removed.
- **2026-12-06 · `724eaec`** — T12: `common.ux` keys in es/not_en; `ConfirmDialog`, `AmountEquivalents` and the client abono/purchases cards use `t()`.
- **All T01–T15 are complete.**

