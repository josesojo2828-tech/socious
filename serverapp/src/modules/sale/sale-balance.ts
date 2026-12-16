import { round2 } from "src/shared/utils/money";
import { CASHEA_PAYMENT_METHOD } from "src/shared/constants/payment-methods";

/**
 * Single source of truth for the money math of a sale.
 *
 * Every screen (sales list/detail, clients, receivables, collection message)
 * must read these numbers from the API instead of recalculating them locally.
 */
export interface SaleBalanceInput {
  totalUSD: unknown;
  waivedUSD?: unknown;
  casheaFinancedUSD?: unknown;
  payments?: Array<{
    amountUSD: unknown;
    paymentMethod?: string | null;
  }> | null;
  returns?: Array<{ totalUSD: unknown }> | null;
}

export interface SaleBalance {
  /** Original invoiced total before returns. */
  totalOriginalUSD: number;
  /** Value of all non-deleted returns attached to the sale. */
  returnedUSD: number;
  /** What the sale represents today: original minus returns. */
  netTotalUSD: number;
  /** Money collected from the client (CASHEA settlements excluded). */
  paidUSD: number;
  /** Balance forgiven without collecting it. */
  waivedUSD: number;
  /** Part financed by Cashea (paid by Cashea, never by the client). */
  casheaFinancedUSD: number;
  /** What the client still owes on this sale. */
  outstandingUSD: number;
}

export function computeSaleBalance(sale: SaleBalanceInput): SaleBalance {
  const totalOriginalUSD = round2(Number(sale.totalUSD ?? 0));
  const returnedUSD = round2(
    (sale.returns ?? []).reduce(
      (sum, saleReturn) => sum + Number(saleReturn.totalUSD ?? 0),
      0,
    ),
  );
  const netTotalUSD = round2(Math.max(0, totalOriginalUSD - returnedUSD));
  const paidUSD = round2(
    (sale.payments ?? [])
      .filter((payment) => payment.paymentMethod !== CASHEA_PAYMENT_METHOD)
      .reduce((sum, payment) => sum + Number(payment.amountUSD ?? 0), 0),
  );
  const waivedUSD = round2(Number(sale.waivedUSD ?? 0));
  const casheaFinancedUSD = round2(Number(sale.casheaFinancedUSD ?? 0));
  const outstandingUSD = round2(
    Math.max(
      0,
      netTotalUSD - paidUSD - waivedUSD - casheaFinancedUSD,
    ),
  );

  return {
    totalOriginalUSD,
    returnedUSD,
    netTotalUSD,
    paidUSD,
    waivedUSD,
    casheaFinancedUSD,
    outstandingUSD,
  };
}

/** Client-level rollup computed from the same per-sale numbers. */
export interface ClientBalanceSummary {
  totalOriginalUSD: number;
  returnedUSD: number;
  /** Net billed (original minus returns). Kept as `totalUSD` for clients. */
  totalUSD: number;
  paidUSD: number;
  waivedUSD: number;
  casheaFinancedUSD: number;
  currentBalanceUSD: number;
  outstandingUSD: number;
}

export function emptyClientBalanceSummary(): ClientBalanceSummary {
  return {
    totalOriginalUSD: 0,
    returnedUSD: 0,
    totalUSD: 0,
    paidUSD: 0,
    waivedUSD: 0,
    casheaFinancedUSD: 0,
    currentBalanceUSD: 0,
    outstandingUSD: 0,
  };
}

export function summarizeClientBalances(
  sales: Array<SaleBalanceInput & { clientId?: string | null }>,
): Map<string | null, ClientBalanceSummary> {
  const byClient = new Map<string | null, ClientBalanceSummary>();

  for (const sale of sales) {
    const key = sale.clientId ?? null;
    const summary = byClient.get(key) ?? emptyClientBalanceSummary();
    const balance = computeSaleBalance(sale);
    summary.totalOriginalUSD = round2(
      summary.totalOriginalUSD + balance.totalOriginalUSD,
    );
    summary.returnedUSD = round2(summary.returnedUSD + balance.returnedUSD);
    summary.totalUSD = round2(summary.totalUSD + balance.netTotalUSD);
    summary.paidUSD = round2(summary.paidUSD + balance.paidUSD);
    summary.waivedUSD = round2(summary.waivedUSD + balance.waivedUSD);
    summary.casheaFinancedUSD = round2(
      summary.casheaFinancedUSD + balance.casheaFinancedUSD,
    );
    summary.outstandingUSD = round2(
      summary.outstandingUSD + balance.outstandingUSD,
    );
    summary.currentBalanceUSD = summary.outstandingUSD;
    byClient.set(key, summary);
  }

  return byClient;
}
