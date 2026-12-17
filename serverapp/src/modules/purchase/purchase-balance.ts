import { round2 } from "src/shared/utils/money";

/** Single source of truth for a purchase's payable math. */
export interface PurchaseBalanceInput {
  totalUSD: unknown;
  payments?: Array<{ amountUSD: unknown }> | null;
  returns?: Array<{ totalUSD: unknown }> | null;
}

export interface PurchaseBalance {
  totalOriginalUSD: number;
  returnedUSD: number;
  netTotalUSD: number;
  totalUSD: number;
  paidUSD: number;
  outstandingUSD: number;
  creditUSD: number;
}

export function computePurchaseBalance(
  purchase: PurchaseBalanceInput,
): PurchaseBalance {
  const totalOriginalUSD = round2(Number(purchase.totalUSD ?? 0));
  const returnedUSD = round2(
    (purchase.returns ?? []).reduce(
      (sum, row) => sum + Number(row.totalUSD ?? 0),
      0,
    ),
  );
  const netTotalUSD = round2(Math.max(0, totalOriginalUSD - returnedUSD));
  const paidUSD = round2(
    (purchase.payments ?? []).reduce(
      (sum, payment) => sum + Number(payment.amountUSD ?? 0),
      0,
    ),
  );
  const outstandingUSD = round2(Math.max(0, netTotalUSD - paidUSD));
  const creditUSD = round2(Math.max(0, paidUSD - netTotalUSD));

  return {
    totalOriginalUSD,
    returnedUSD,
    netTotalUSD,
    totalUSD: netTotalUSD,
    paidUSD,
    outstandingUSD,
    creditUSD,
  };
}

export interface SupplierBalanceSummary {
  totalOriginalUSD: number;
  returnedUSD: number;
  totalUSD: number;
  paidUSD: number;
  currentBalanceUSD: number;
  outstandingUSD: number;
  creditUSD: number;
}

export function summarizeSupplierBalances(
  purchases: Array<PurchaseBalanceInput & { supplierId?: string | null }>,
): Map<string, SupplierBalanceSummary> {
  const totals = new Map<
    string,
    { original: number; returned: number; net: number; paid: number }
  >();

  for (const purchase of purchases) {
    if (!purchase.supplierId) continue;
    const row = totals.get(purchase.supplierId) ?? {
      original: 0,
      returned: 0,
      net: 0,
      paid: 0,
    };
    const balance = computePurchaseBalance(purchase);
    row.original = round2(row.original + balance.totalOriginalUSD);
    row.returned = round2(row.returned + balance.returnedUSD);
    row.net = round2(row.net + balance.netTotalUSD);
    row.paid = round2(row.paid + balance.paidUSD);
    totals.set(purchase.supplierId, row);
  }

  const bySupplier = new Map<string, SupplierBalanceSummary>();
  for (const [supplierId, row] of totals.entries()) {
    const netDiff = round2(row.net - row.paid);
    const outstandingUSD = round2(Math.max(0, netDiff));
    const creditUSD = round2(Math.max(0, -netDiff));
    bySupplier.set(supplierId, {
      totalOriginalUSD: row.original,
      returnedUSD: row.returned,
      totalUSD: row.net,
      paidUSD: row.paid,
      currentBalanceUSD: outstandingUSD,
      outstandingUSD,
      creditUSD,
    });
  }

  return bySupplier;
}
