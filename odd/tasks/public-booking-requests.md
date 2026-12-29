# Public booking requests for service businesses

**Objective:** let salons and other service businesses expose a "Reservar cita" tab on their public page so clients can request an appointment without an account, and let the merchant accept or reject each request from the dashboard (accepting creates a confirmed appointment in the agenda).
**Branch:** `feat/public-booking-and-mobile-theme`.
**Delivery strategy:** inline, one behavior per commit; no push without an explicit request.
**Test runner:** `serverapp` → `npm run typecheck` + `npx jest`; `webapp` → `npm run typecheck` + `npm test`.

---

## Specs

### S1 — Service duration
User (verbatim): "ok ok, podemos hacer que los salones tengan su calendario publico? o buno, no el calendario si no que los clientes puedana gender y mi cliente pueda aceptar o rechazar"

- `Product.durationMinutes` (integer, default 30, accepted range 5–480) is persisted by Prisma and validated in the product DTOs, so services know how much of the agenda they occupy.
- The create-service modal (`/dashboard/inventario?tab=servicios`) asks for duration (default 30), the service catalog shows it, and the product edit form exposes it for services.
- The public booking request derives `endAt = startAt + durationMinutes`; when the merchant accepts, the appointment block uses the service duration unless they adjust the end explicitly.

### S2 — Per-business public booking switch
- Tenant settings gain `booking: { enabled: boolean }` (default `false`), validated strictly by `TenantSettingsService` and exposed in the settings DTO.
- Configuración gains a **Reservas** tab when the plan includes `AGENDA` (Studio). The toggle turns public booking on/off; the tab links to the requests inbox and the agenda.
- `GET /api/settings/public/:slug` returns `booking.enabled`, true only when `booking.enabled && inventory.useServices`.

### S3 — Public booking API (no account)
- `GET /api/studio/public/:slug/options` returns the active services (`isService`, `status = ACTIVE`, not deleted) with price/duration/description and the active staff (`id`, display name). Unknown/inactive business or disabled booking answers 404.
- `POST /api/studio/public/:slug/requests` validates org/service/staff, requires a future start, creates a `BookingRequest` with status `PENDING` and an opaque unique `token`, never touching `StudioAppointment`.
- `GET /api/studio/public/requests/:token` returns a safe status payload (status, service, staff, requested window, client name, decision note, salon branding and WhatsApp number) and never exposes the client's phone or internal org id.
- Pending requests do not block agenda slots; overlap is checked only when accepting.

### S4 — Public booking page and client follow-up
- `/<slug>` shows a **Tienda / Reservar cita** tab switcher when booking is enabled. The booking tab asks for service, optional professional ("Cualquiera"), date, time, name, WhatsApp and optional notes, with a live summary.
- On submit the page shows the pending state, a tracking link `/cita/<token>` (copyable), a "Ver estado de mi cita" action and an optional WhatsApp button to notify the salon.
- `/cita/[token]` renders pending / accepted / rejected states with the salon's branding and WhatsApp contact, the service/window, the decision note when present, and a link back to the business page.

### S5 — Merchant inbox: accept or reject
- `/dashboard/agenda/solicitudes` lists **Pendientes** and **Historial** for the active workspace; the agenda header links to it and shows the pending count.
- Accept opens a dialog prefilled with the requested window, requested staff, optional space (StudioStation) and optional note. On confirm, the backend re-validates references and overlap, creates (or links) the `Client` by phone, creates a `CONFIRMED` `StudioAppointment` and marks the request `ACCEPTED` with `appointmentId` and `clientId` inside one transaction. Overlap or already-processed requests fail with clear 409 errors.
- Reject marks the request `REJECTED` with an optional note for the client. Both decisions record `decidedById` and `decidedAt`.
- Public page and inbox are web-first (mobile remains unchanged for booking).

### S6 — Verification
- New migration `20261229120000_public_booking_requests` adds `Product.durationMinutes` and `BookingRequest` with FKs/indexes.
- Server unit tests cover booking options/create/accept/reject/public status, tenant-settings toggle and public checkout config flag.
- Webapp unit tests cover the booking settings toggle, date/duration helpers and product form duration; typechecks stay clean.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1 | inline | — |
| T2 | S2 | inline | — |
| T3 | S3 | inline | — |
| T4 | S4 | inline | — |
| T5 | S5 | inline | — |
| T6 | S6 | inline | — |

---

## Log

- **L1** (user): "ok ok, podemos hacer que los salones tengan su calendario publico? o buno, no el calendario si no que los clientes puedana gender y mi cliente pueda aceptar o rechazar"
- **L2** (user): "si dale"
- **L3** (assistant): implemented the request-based flow (no public availability calendar): service duration, per-tenant `booking.enabled` setting, public options/request/tracking API, `/<slug>` booking tab + `/cita/<token>` tracking page, and `/dashboard/agenda/solicitudes` inbox with accept/reject; notification is via tracking link + WhatsApp, dashboard web first.
