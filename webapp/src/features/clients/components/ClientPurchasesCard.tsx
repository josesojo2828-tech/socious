"use client";

import { useCallback, useEffect, useState } from "react";
import { Package, ShoppingBag } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useTranslation } from "@/context/i18n.context";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import type { Sale } from "@/features/sales/types/sale.type";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import type { Product } from "@/features/products/types/product.type";
import { publicFileUrl } from "@/features/products/lib/product-images";
import { CARD, CARD_HEADER } from "@/shared/lib/maison-style";
import { formatDateVE, formatMoneyUSD } from "@/shared/lib/format";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import { EmptyState } from "@/shared/components/molecules/EmptyState";
import { SkeletonRows } from "@/shared/components/atoms/Skeleton";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

const SALE_STATUS: Record<string, { labelKey: string; className: string }> = {
  COMPLETED: {
    labelKey: "common.ux.purchases.completed",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  CANCELLED: {
    labelKey: "common.ux.purchases.cancelled",
    className:
      "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
  },
};

const PAYMENT_STATUS: Record<string, { labelKey: string; className: string }> = {
  PAID: {
    labelKey: "common.ux.purchases.paid",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  PARTIAL: {
    labelKey: "common.ux.purchases.partial",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  UNPAID: {
    labelKey: "common.ux.purchases.unpaid",
    className: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
  },
};

/** Cover image of a catalog product: first image key, else its legacy URL. */
function productCover(product: Product): string | null {
  const key = product.images?.[0]?.key;
  if (key) return publicFileUrl(key);
  return product.imageUrl ?? null;
}

/**
 * Client purchase history: every sale of the client with its lines, and the
 * product photo when the catalog has one.
 */
export function ClientPurchasesCard({ clientId }: { clientId: string }) {
  const { addToast } = useToastStore();
  const { t } = useTranslation();
  const rateBcv = useBcvRate();
  const [sales, setSales] = useState<Sale[]>([]);
  const [covers, setCovers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState<boolean>(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [salesResponse, coverMap] = await Promise.all([
        apiClient.get<Paged<Sale>>(SaleEndpoints.list, {
          params: { clientId, limit: PAGE_SIZE },
        }),
        (async () => {
          const map = new Map<string, string>();
          for (let page = 1; page <= MAX_PAGES; page += 1) {
            const { data } = await apiClient.get<Paged<Product>>(
              ProductEndpoints.list,
              { params: { limit: PAGE_SIZE, page } },
            );
            for (const product of data.list ?? []) {
              const cover = productCover(product);
              if (cover) map.set(product.id, cover);
            }
            if ((data.list ?? []).length < PAGE_SIZE) break;
          }
          return map;
        })().catch(() => new Map<string, string>()),
      ]);

      setSales(salesResponse.data.list ?? []);
      setCovers(coverMap);
    } catch (error) {
      addToast({
        type: "error",
        title: "Compras del cliente",
        message: apiMessage(error, "No se pudieron cargar las compras."),
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, clientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const itemCount = sales.reduce(
    (sum, sale) => sum + (sale.items?.length ?? 0),
    0,
  );

  return (
    <div className={`rounded-2xl overflow-hidden ${CARD}`}>
      <div className={CARD_HEADER}>
        <h3 className="flex items-center gap-2 font-semibold text-[15px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          <ShoppingBag className="h-4 w-4 text-[#ef5f18]" />
          {t("common.ux.purchases.title")}
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {t("common.ux.purchases.count", {
            count: sales.length,
            items: itemCount,
          })}
        </span>
      </div>

      {loading ? (
        <div className="px-5 py-6">
          <SkeletonRows rows={3} columns={3} />
        </div>
      ) : sales.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={t("common.ux.purchases.empty_title")}
          description={t("common.ux.purchases.empty_description")}
          className="px-5"
        />
      ) : (
        <div className="divide-y divide-[#261a66]/8 dark:divide-white/5">
          {sales.map((sale) => {
            const saleStatus = SALE_STATUS[sale.status];
            const saleStatusLabel = saleStatus ? t(saleStatus.labelKey) : sale.status;
            const saleStatusClass =
              saleStatus?.className ??
              "border-slate-500/30 bg-slate-500/10 text-slate-500";
            const paymentStatus = PAYMENT_STATUS[sale.paymentStatus];
            const paymentStatusLabel = paymentStatus
              ? t(paymentStatus.labelKey)
              : sale.paymentStatus;
            const paymentStatusClass =
              paymentStatus?.className ??
              "border-slate-500/30 bg-slate-500/10 text-slate-500";
            const paidUSD = Number(sale.paidUSD ?? 0);
            const netTotalUSD = Number(sale.netTotalUSD ?? sale.totalUSD ?? 0);
            const bsTotal = formatBsEquivalent(netTotalUSD, rateBcv);
            return (
              <div key={sale.id} className="px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0f0a26] dark:text-slate-100">
                      {sale.saleNumber}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDateVE(sale.issueDate)} · {sale.items?.length ?? 0}{" "}
                      {t("common.ux.purchases.lines")}
                    </p>
                    <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
                      Pagado / Total
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${saleStatusClass}`}
                    >
                      {saleStatusLabel}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${paymentStatusClass}`}
                    >
                      {paymentStatusLabel}
                    </span>
                    <div className="text-right">
                      <span className="block font-mono text-sm font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                        {formatMoneyUSD(paidUSD)} /{" "}
                        {formatMoneyUSD(netTotalUSD)}
                      </span>
                      {bsTotal ? (
                        <span className="block text-[10px] text-slate-400">
                          ≈ {bsTotal}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {Number(sale.waivedUSD ?? 0) > 0 ? (
                  <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    {t("common.ux.purchases.waived")} ${Number(sale.waivedUSD).toFixed(2)}
                    {sale.waiveReason ? ` · ${sale.waiveReason}` : ""}
                  </p>
                ) : null}

                <ul className="space-y-2">
                  {(sale.items ?? []).map((item) => {
                    const cover = item.productId
                      ? covers.get(item.productId) ?? null
                      : null;
                    return (
                      <li key={item.id} className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cover}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package size={16} className="text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-[#0f0a26] dark:text-slate-100">
                            {item.productName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {Number(item.quantity)} × {formatMoneyUSD(Number(item.unitPriceUSD))}
                          </p>
                        </div>
                        <span className="font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100">
                          {formatMoneyUSD(Number(item.totalUSD))}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
