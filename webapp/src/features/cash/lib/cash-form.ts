/**
 * Pure helpers for the cash screen (S5): payload builders and the arqueo
 * preview. Kept out of the component so vitest (node env, no DOM) covers them.
 */

export interface OpenShiftPayload {
  initialAmountUSD: number;
  notes?: string;
}

export interface CloseShiftPayload {
  actualAmountUSD: number;
  notes?: string;
}

/** The backend rejects negatives; we never send them. */
export function buildOpenShiftPayload(
  initialAmount: number,
  notes?: string,
): OpenShiftPayload {
  return {
    initialAmountUSD: Math.max(0, Number.isFinite(initialAmount) ? initialAmount : 0),
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
  };
}

export function buildCloseShiftPayload(
  countedAmount: number,
  notes?: string,
): CloseShiftPayload {
  return {
    actualAmountUSD: Math.max(
      0,
      Number.isFinite(countedAmount) ? countedAmount : 0,
    ),
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
  };
}

export type CashMovementKind = "INCOME" | "EXPENSE";
export type CashCurrency = "USD" | "VES" | "USDT";

export interface CashMovementPayload {
  type: CashMovementKind;
  amount: number;
  currency: CashCurrency;
  paymentMethod: string;
  reason: string;
  reference?: string;
  cashShiftId?: string;
}

/**
 * Builds the manual cash movement payload. Returns null when the form is not
 * submittable (non-positive amount, missing reason/method) so the caller can
 * disable the submit button with the same rule.
 */
export function buildCashMovementPayload(input: {
  type: CashMovementKind;
  amount: number;
  currency: CashCurrency;
  paymentMethod: string;
  reason: string;
  reference?: string;
  cashShiftId?: string;
}): CashMovementPayload | null {
  const amount = Number(input.amount);
  const reason = input.reason.trim();
  const paymentMethod = input.paymentMethod.trim();
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!reason || !paymentMethod) return null;

  return {
    type: input.type,
    amount: Math.round(amount * 100) / 100,
    currency: input.currency,
    paymentMethod,
    reason,
    ...(input.reference?.trim() ? { reference: input.reference.trim() } : {}),
    ...(input.cashShiftId ? { cashShiftId: input.cashShiftId } : {}),
  };
}

/** CSV for the visible movements table (date, type, method, currency, amount, USD, reason, reference). */
export function movementsToCsv(
  rows: Array<{
    createdAt: string;
    type: CashMovementKind;
    paymentMethod: string;
    amount: number | string;
    currency: string;
    amountUSD?: number | string;
    reason: string;
    reference?: string | null;
  }>,
): string {
  const escape = (value: unknown) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = [
    "fecha",
    "tipo",
    "metodo",
    "moneda",
    "monto",
    "monto_usd",
    "motivo",
    "referencia",
  ];
  const lines = rows.map((row) =>
    [
      row.createdAt,
      row.type === "INCOME" ? "Ingreso" : "Egreso",
      row.paymentMethod,
      row.currency,
      row.amount,
      row.amountUSD ?? "",
      row.reason,
      row.reference ?? "",
    ]
      .map(escape)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}

export type ArqueoVerdict = "CUADRA" | "SOBRANTE" | "FALTANTE";

/**
 * The arqueo the cashier reads before closing: what the system expects vs what
 * was counted, plus the verdict. Rounding tolerance of one cent (the backend
 * uses the same tolerance to decide PAID/PARTIAL).
 */
export function arqueoPreview(
  expected: number,
  counted: number,
): { differenceUSD: number; verdict: ArqueoVerdict } {
  const safeExpected = Number.isFinite(expected) ? expected : 0;
  const safeCounted = Number.isFinite(counted) ? counted : 0;
  const differenceUSD = Math.round((safeCounted - safeExpected) * 100) / 100;

  if (Math.abs(differenceUSD) <= 0.01) {
    return { differenceUSD: 0, verdict: "CUADRA" };
  }
  return {
    differenceUSD,
    verdict: differenceUSD > 0 ? "SOBRANTE" : "FALTANTE",
  };
}

/** Local calendar day as `YYYY-MM-DD` (what the date input wants). */
export function todayISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** `$1.234,56`-style label for money columns (2 decimals always). */
export function formatAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `$${safe.toFixed(2)}`;
}
