import { round2 } from "src/shared/utils/money";

/** Single source of truth for a purchase's payable math. */
export interface PurchaseBalanceInput {
  totalUSD: unknown;
  payments?: Array<{ amountUSD: unknown }> | null;
}

export interface PurchaseBalance {
  totalOriginalUSD: number;
  totalUSD: number;
  paidUSD: number;
  outstandingUSD: number;
}

export function computePurchaseBalance(
  purchase: PurchaseBalanceInput,
): PurchaseBalance {
  const totalUSD = round2(Number(purchase.totalUSD ?? 0));
  const paidUSD = round2(
    (purchase.payments ?? []).reduce(
      (sum, payment) => sum + Number(payment.amountUSD ?? 0),
      0,
    ),
  );
  const outstandingUSD = round2(Math.max(0, totalUSD - paidUSD));

  return {
    totalOriginalUSD: totalUSD,
    totalUSD,
    paidUSD,
    outstandingUSD,
  };
}

export interface SupplierBalanceSummary {
  totalUSD: number;
  paidUSD: number;
  currentBalanceUSD: number;
  outstandingUSD: number;
}

export function summarizeSupplierBalances(
  purchases: Array<PurchaseBalanceInput & { supplierId?: string | null }>,
): Map<string, SupplierBalanceSummary> {
  const bySupplier = new Map<string, SupplierBalanceSummary>();

  for (const purchase of purchases) {
    if (!purchase.supplierId) continue;
    const summary = bySupplier.get(purchase.supplierId) ?? {
      totalUSD: 0,
      paidUSD: 0,
      currentBalanceUSD: 0,
      outstandingUSD: 0,
    };
    const balance = computePurchaseBalance(purchase);
    summary.totalUSD = round2(summary.totalUSD + balance.totalUSD);
    summary.paidUSD = round2(summary.paidUSD + balance.paidUSD);
    summary.outstandingUSD = round2(
      summary.outstandingUSD + balance.outstandingUSD,
    );
    summary.currentBalanceUSD = summary.outstandingUSD;
    bySupplier.set(purchase.supplierId, summary);
  }

  return bySupplier;
}
