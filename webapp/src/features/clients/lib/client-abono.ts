/**
 * Pure math for a client deposit ("abono") distributed across open sales.
 *
 * The allocation is FIFO: the oldest sale is paid in full first, then the next,
 * and the remainder lands on the first one that is not fully covered.
 *
 * Example: three sales of $5 each and a deposit of $11 →
 *   [ { sale: 1, amount: 5, full: true },
 *     { sale: 2, amount: 5, full: true },
 *     { sale: 3, amount: 1, full: false } ]
 */

export type AbonoCurrency = "USD" | "VES" | "USDT";

export interface AbonoRates {
  rateBcv: number;
  rateUsdt: number;
}

export const ABONO_EPSILON = 0.005;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Floors to cents, so a converted payment never exceeds the USD balance. */
export function floor2(value: number): number {
  return Math.floor(value * 100) / 100;
}

/**
 * Converts a deposit in `currency` to USD with the given rates.
 * Returns `null` when the rates needed for a non-USD currency are missing.
 */
export function depositToUSD(
  amount: number,
  currency: AbonoCurrency,
  rates: AbonoRates | null,
): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (currency === "USD") return round2(amount);
  if (!rates || !(rates.rateBcv > 0)) return null;
  if (currency === "VES") return round2(amount / rates.rateBcv);
  if (!(rates.rateUsdt > 0)) return null;
  return round2((amount * rates.rateUsdt) / rates.rateBcv);
}

/**
 * Amount to send to the API in the deposit's own currency, given the USD
 * allocation. VES/USDT are floored to cents so the backend never reads the
 * converted amount as an overpayment by a rounding cent.
 */
export function toOriginalCurrency(
  amountUSD: number,
  currency: AbonoCurrency,
  rates: AbonoRates | null,
): number {
  if (currency === "USD") return round2(amountUSD);
  if (!rates || !(rates.rateBcv > 0)) return 0;
  if (currency === "VES") return floor2(amountUSD * rates.rateBcv);
  if (!(rates.rateUsdt > 0)) return 0;
  return floor2((amountUSD * rates.rateBcv) / rates.rateUsdt);
}

export interface AbonoBalance {
  id: string;
  remainingUSD: number;
}

export interface AbonoAllocation {
  id: string;
  amountUSD: number;
  full: boolean;
}

/**
 * Distributes `amountUSD` FIFO across `balances` (already sorted oldest first).
 * The sum of the allocations never exceeds either the deposit or the balances.
 */
export function allocateAbonoFifo(
  balances: AbonoBalance[],
  amountUSD: number,
): AbonoAllocation[] {
  if (!Number.isFinite(amountUSD) || amountUSD <= 0) return [];

  let left = round2(amountUSD);
  const allocations: AbonoAllocation[] = [];

  for (const balance of balances) {
    if (left <= ABONO_EPSILON) break;
    const remaining = round2(Math.max(0, balance.remainingUSD));
    if (remaining <= ABONO_EPSILON) continue;

    const applied = round2(Math.min(remaining, left));
    if (applied <= ABONO_EPSILON) continue;

    allocations.push({
      id: balance.id,
      amountUSD: applied,
      full: applied >= remaining - ABONO_EPSILON,
    });
    left = round2(left - applied);
  }

  return allocations;
}

/** Sum of the open balances, rounded to cents. */
export function totalOpenUSD(balances: AbonoBalance[]): number {
  return round2(
    balances.reduce(
      (sum, balance) => sum + Math.max(0, balance.remainingUSD),
      0,
    ),
  );
}
