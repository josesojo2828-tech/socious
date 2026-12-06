"use client";

import {
  convertFromUSD,
  convertToUSD,
} from "@/features/products/lib/price-currency";
import { formatMoneyUSD, formatMoneyVES, formatUSDT } from "@/shared/lib/format";
import { useTranslation } from "@/context/i18n.context";

export type MoneyCurrency = "USD" | "VES" | "USDT";

export interface AmountEquivalentsProps {
  /** Amount typed by the user, in `currency`. */
  amount: number | string;
  currency: MoneyCurrency;
  rates: { rateBcv: number; rateUsdt: number } | null;
  className?: string;
  /** Text before the equivalents. */
  prefix?: string;
}

/**
 * Live "how much is this worth" line for a payment amount: shows the same
 * amount in the currencies it is NOT expressed in (USD / Bs / USDT) using the
 * day's rate. Renders nothing when there is no rate to convert honestly.
 */
export function AmountEquivalents({
  amount,
  currency,
  rates,
  className,
  prefix,
}: AmountEquivalentsProps) {
  const { t } = useTranslation();
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (!rates || !(rates.rateBcv > 0)) return null;

  const usd = convertToUSD(value, currency, rates);
  if (!Number.isFinite(usd) || usd <= 0) return null;

  const parts: string[] = [];
  if (currency !== "USD") parts.push(formatMoneyUSD(usd));
  if (currency !== "VES") {
    parts.push(formatMoneyVES(convertFromUSD(usd, "VES", rates)));
  }
  if (currency !== "USDT" && rates.rateUsdt > 0) {
    parts.push(formatUSDT(convertFromUSD(usd, "USDT", rates)));
  }
  if (parts.length === 0) return null;

  return (
    <p className={className ?? "text-xs text-slate-500 dark:text-slate-400"}>
      {prefix ?? t("common.ux.equivalents_prefix")}{" "}
      <span className="font-mono tabular-nums">{parts.join(" · ")}</span>
    </p>
  );
}
