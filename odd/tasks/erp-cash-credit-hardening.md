# ERP cash, credit and permission hardening

**Objective:** make cash usable in both shift and always-open modes, enforce the client credit limit with atomic FIFO deposits, value supplier payments with the rate of the payment day, and enforce organization role permissions on the server.
**Branch:** `main` (working tree).
**Delivery strategy:** inline, one behavior per slice; no push/commit without an explicit request.
**Test runner:** `serverapp` → `npm run typecheck` + `npx jest`; `webapp` → `npm run typecheck` + `npm test`.

---

## Specs

### S1 — Manual cash movements in both modes
User (verbatim): "No hay UI para registrar movimientos manuales de caja (ingreso, gasto, retiro)… Con shiftControl=false no se puede registrar ningún gasto/ingreso"

- `CashMovement.cashShiftId` is nullable and `organizationId` is stored for tenant isolation.
- `POST /api/cash/movements` works without a shift when `cash.shiftControl = false`, and attaches to the caller's open shift (or explicit `cashShiftId`) when shift control is on.
- Webapp `/dashboard/caja` exposes the income/expense form in both modes; the always-open day lists the day's movements.

### S2 — Movement currency conversion
- Each movement stores `amount`, `currency`, `amountUSD`, `amountVES`, `amountUSDT`, `rateBcv`, `rateUsdt`, valued with `resolveRatesAt(org, now)` (rate of the day).
- Shift expectation and daily summary sum `amountUSD`, never the raw `amount`.

### S3 — Cash vs digital separation
- Cash methods = `CASH_USD`, `CASH_VES`. Everything else is digital.
- Shift `expectedAmountUSD` is physical cash only; `expectedDigitalUSD` + `digitalBreakdown.byMethod` report the digital flow.
- Blind count compares against cash-only expectation; close stores `expectedDigitalUSD` too.
- Daily summary exposes `collectedCashUSD`, `collectedDigitalUSD`, `paidToSuppliersCashUSD`, `paidToSuppliersDigitalUSD`.

### S4 — Shift history, print/export and navigation
- `/dashboard/caja` shows closed shifts with cash/digital/counted/difference and supports print (`window.print`) and movements CSV export.
- Dashboard sidebar advertises **Caja** (`/dashboard/caja`) and **Finanzas** (`/dashboard/finanzas`) for tenant workspaces.

### S5 — Credit limit enforcement
- `SaleService.create` validates the client belongs to the organization and, when `creditLimitUSD > 0`, rejects any sale whose resulting client outstanding exceeds the limit. `0` keeps meaning "no limit configured".

### S6 — Atomic FIFO client deposit
- `POST /api/clients/:id/payments` applies one deposit FIFO across all open sales inside one transaction; updates each sale's `paymentStatus` and the client's balance once; rejects overpayment before writing.
- `ClientAbonoCard` sends a single request instead of looping per sale.

### S7 — Supplier payment day rate
User (verbatim): "la taza para los pagos debe ser la taza del dia"
- `PurchaseService.addPayment` resolves rates with `resolveRatesAt(org, paidAt)` instead of using the purchase's frozen `rateBcv`/`rateUsdt`.

### S8 — Server-side role permissions
- `OrganizationPermissionGuard` + `@RequireOrganizationPermission(...)` check the caller's ACTIVE membership role against `ORGANIZATION_PERMISSIONS` using `x-workspace-id`; platform ADMIN/SUPERADMIN bypass.
- Applied to cash (`finance.manage`; current shift also `pos.use`), sales (`sales.view`), clients (`clients.manage`), suppliers (`suppliers.manage`), purchases (`purchases.manage`, report/payment also `finance.manage`/`reports.view`), reports (`reports.view`/`finance.manage`).

### Deferred (next slice)
- Credit installment schedule / due-date calendar.
- Operating-expenses module (currently only cash movements).
- Client/supplier statement PDF/CSV and payment receipts.
- Aging as-of-date filters, collection reminders, bulk supplier payments.

---

## Tasks

| ID | S# | Status |
| --- | --- | --- |
| T1 | S1, S2 | done |
| T2 | S3 | done |
| T3 | S4 | done |
| T4 | S5 | done |
| T5 | S6 | done |
| T6 | S7 | done |
| T7 | S8 | done |

---

## Log

- **L1** (user, verbatim): "dale a eso bro." — quoting the priority list 1–5 and adding "y la taza para los pagos debe ser la taza del dia, no la taza que realizao el pago."
