"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/shared/api/api.client";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { formatMoneyVES } from "@/shared/lib/format";

/** Latest BCV rate shared by screens that show USD and bolívar equivalents. */
export function useBcvRate(): number | null {
  const [rateBcv, setRateBcv] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<{ rateBcv: number | string }>(ExchangeEndpoints.latest)
      .then(({ data }) => {
        const rate = Number(data?.rateBcv);
        if (alive && Number.isFinite(rate) && rate > 0) setRateBcv(rate);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  return rateBcv;
}

/** Formats the bolívar equivalent of a USD amount with the BCV rate. */
export function formatBsEquivalent(
  amountUSD: number,
  rateBcv: number | null,
): string | null {
  if (!rateBcv || rateBcv <= 0) return null;
  return formatMoneyVES(amountUSD * rateBcv);
}
