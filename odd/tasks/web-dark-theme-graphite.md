# Web dark theme → graphite

**Objective:** apply the same non-purple dark treatment the mobile app received to the Next.js web app.
**Branch:** `main`.
**Delivery strategy:** inline; one commit pushed to origin/main.
**Test runner:** `webapp` → `npm run typecheck` + `npm test`.

---

## Specs

### S1 — Graphite dark theme tokens
User (verbatim): "no podemos hacer que el color del tema oscuro no sea tan morado? si no mas tirando a gris??" / "si bro, asi mismo."

- `webapp/src/app/globals.css` daisyUI `dark` theme now uses the mobile graphite ramp:
  - `base-100 #1b1f24` (cards), `base-200 #14171b` (canvas), `base-300 #2c323a` (borders), `base-content #eef0f6`.
  - `secondary`/`accent`/`neutral` become neutral slate `#3a414d` (neutral content `#eef0f6`, secondary/accent content `#e5e8ef`).
  - Orange action `#ff7a3d` and `primary-content #1b1436` are unchanged; light theme is untouched.
- Literal purple-black backgrounds `#0b0718` / `#120c24` (auth hero, auth header dark, public storefront, tutorials, reset/forgot password, booking status) are replaced with graphite `#14171b`.
- `maison-style.ts` glass and input dark surfaces use `#1b1f24/80` and `#14171b/60` instead of slate.

---

## Tasks

| ID | S# | Route | Commit |
| --- | --- | --- | --- |
| T1 | S1 | inline | — |

---

## Log

- **L1** (user): "no podemos hacer que el color del tema oscuro no sea tan morado? si no mas tirando a gris??"
- **L2** (user): "si bro, asi mismo." → applied graphite dark tokens + replaced purple dark literals on the web and pushed to `main`.
