"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Loader2, PlusCircle } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { EmptyState } from "@/shared/components/molecules/EmptyState";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useTranslation } from "@/context/i18n.context";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { AmountEquivalents } from "@/shared/components/atoms/AmountEquivalents";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import type { Sale } from "@/features/sales/types/sale.type";
import { PaymentMethodEndpoints } from "@/features/payment-method/services/payment-method.endpoints";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { todayISO } from "@/features/cash/lib/cash-form";
import {
  allocateAbonoFifo,
  depositToUSD,
  round2,
  toOriginalCurrency,
  totalOpenUSD,
} from "@/features/clients/lib/client-abono";
import {
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  INPUT,
  LABEL_SM,
} from "@/shared/lib/maison-style";
import { formatDateVE, formatMoneyUSD, formatMoneyVES } from "@/shared/lib/format";

type Currency = "USD" | "VES" | "USDT";

interface PaymentOption {
  code: string;
  label: string;
  currency: Currency;
}

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

interface OpenSale extends Sale {
  paidUSD: number;
  remainingUSD: number;
}

interface Allocation {
  sale: OpenSale;
  amountUSD: number;
  full: boolean;
}

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

/**
 * Client receivables + abono (S: ficha de cliente). A single deposit is
 * distributed FIFO across the client's open sales: the oldest ones are paid in
 * full and the remainder is applied to the next one.
 */
export function ClientAbonoCard({
  clientId,
  onPaid,
}: {
  clientId: string;
  onPaid?: () => void;
}) {
  const { addToast } = useToastStore();
  const { t } = useTranslation();
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [methods, setMethods] = useState<PaymentOption[]>([]);
  const [rates, setRates] = useState<{
    rateBcv: number;
    rateUsdt: number;
  } | null>(null);

  const [amount, setAmount] = useState<string>("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [method, setMethod] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(() => todayISO());
  const [submitting, setSubmitting] = useState<boolean>(false);
  /** Inline exoneration per open sale. */
  const [waivingId, setWaivingId] = useState<string | null>(null);
  const [waiverConcept, setWaiverConcept] = useState<string>("");
  const [waiverBusy, setWaiverBusy] = useState<boolean>(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<Paged<Sale>>(SaleEndpoints.list, {
        params: { clientId, status: "COMPLETED", limit: 100 },
      });
      setSales(data.list ?? []);
    } catch (error) {
      addToast({
        type: "error",
        title: "Cuentas por cobrar",
        message: apiMessage(error, "No se pudieron cargar las ventas del cliente."),
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, clientId]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<PaymentOption[]>(PaymentMethodEndpoints.options)
      .then(({ data }) => {
        if (!alive) return;
        setMethods(data ?? []);
        if (data?.[0]) {
          setMethod(data[0].code);
          setCurrency(data[0].currency);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<{ rateBcv: number | string; rateUsdt: number | string }>(
        ExchangeEndpoints.latest,
      )
      .then(({ data }) => {
        if (!alive) return;
        const rateBcv = Number(data?.rateBcv) || 0;
        const rateUsdt = Number(data?.rateUsdt) || 0;
        if (rateBcv > 0) setRates({ rateBcv, rateUsdt: rateUsdt || 1 });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const openSales = useMemo<OpenSale[]>(() => {
    return sales
      .map((sale) => {
        const paidUSD = round2(
          (sale.payments ?? []).reduce(
            (sum, payment) => sum + Number(payment.amountUSD),
            0,
          ),
        );
        const returnedUSD = round2(
          (sale.returns ?? []).reduce(
            (sum, saleReturn) => sum + Number(saleReturn.totalUSD || 0),
            0,
          ),
        );
        return {
          ...sale,
          paidUSD,
          remainingUSD: Math.max(
            0,
            round2(
              Number(sale.totalUSD) -
                paidUSD -
                Number(sale.waivedUSD ?? 0) -
                returnedUSD,
            ),
          ),
        };
      })
      .filter((sale) => sale.remainingUSD > 0.005)
      .sort(
        (a, b) =>
          new Date(a.issueDate).getTime() - new Date(b.issueDate).getTime(),
      );
  }, [sales]);

  const totalOpen = totalOpenUSD(
    openSales.map((sale) => ({ id: sale.id, remainingUSD: sale.remainingUSD })),
  );

  const amountUSD = useMemo(() => {
    return depositToUSD(Number(amount), currency, rates) ?? 0;
  }, [amount, currency, rates]);

  /** FIFO: oldest sale first, full until the deposit runs out. */
  const allocations = useMemo<Allocation[]>(() => {
    const byId = new Map(openSales.map((sale) => [sale.id, sale]));
    return allocateAbonoFifo(
      openSales.map((sale) => ({ id: sale.id, remainingUSD: sale.remainingUSD })),
      amountUSD,
    )
      .map((allocation) => {
        const sale = byId.get(allocation.id);
        return sale
          ? {
              sale,
              amountUSD: allocation.amountUSD,
              full: allocation.full,
            }
          : null;
      })
      .filter((allocation): allocation is Allocation => allocation !== null);
  }, [amountUSD, openSales]);

  const overpay = amountUSD > totalOpen + 0.01;
  const missingRates = currency !== "USD" && (!rates || rates.rateBcv <= 0);
  const canSubmit =
    !submitting &&
    amountUSD > 0.005 &&
    allocations.length > 0 &&
    !overpay &&
    !missingRates &&
    Boolean(method);

  const handleSubmit = () => {
    if (!canSubmit) return;
    setSubmitting(true);
    void (async () => {
      let applied = 0;
      let failed: unknown = null;
      try {
        for (const allocation of allocations) {
          const amountOriginal = toOriginalCurrency(
            allocation.amountUSD,
            currency,
            rates,
          );
          if (amountOriginal <= 0) continue;
          await apiClient.post(SaleEndpoints.payments(allocation.sale.id), {
            amountOriginal,
            currency,
            paymentMethod: method,
            paidAt: new Date(`${payDate}T12:00:00`).toISOString(),
          });
          applied += 1;
        }
        addToast({
          type: "success",
          title: "Abono",
          message:
            applied === 1
              ? "Abono aplicado a 1 venta."
              : `Abono aplicado a ${applied} ventas.`,
        });
        setAmount("");
        await loadSales();
        onPaid?.();
      } catch (error) {
        failed = error;
        if (applied > 0) {
          await loadSales();
          onPaid?.();
        }
        addToast({
          type: "error",
          title: "Abono",
          message:
            applied > 0
              ? `Se aplicó a ${applied} venta(s); el resto falló: ${apiMessage(
                  failed,
                  "error desconocido",
                )}`
              : apiMessage(error, "No se pudo registrar el abono."),
        });
      } finally {
        setSubmitting(false);
      }
    })();
  };

  const confirmWaiver = (sale: OpenSale) => {
    setWaiverBusy(true);
    void (async () => {
      try {
        await apiClient.post(SaleEndpoints.waive(sale.id), {
          ...(waiverConcept.trim() ? { concept: waiverConcept.trim() } : {}),
        });
        addToast({
          type: "success",
          title: "Exoneración",
          message: `Se exoneraron ${formatMoneyUSD(sale.remainingUSD)} de ${sale.saleNumber}.`,
        });
        setWaivingId(null);
        setWaiverConcept("");
        await loadSales();
        onPaid?.();
      } catch (error) {
        addToast({
          type: "error",
          title: "Exoneración",
          message: apiMessage(error, "No se pudo exonerar el saldo."),
        });
      } finally {
        setWaiverBusy(false);
      }
    })();
  };

  return (
    <div className={`rounded-2xl overflow-hidden ${CARD}`}>
      <div className={CARD_HEADER}>
        <h3 className="flex items-center gap-2 font-semibold text-[15px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          <Banknote className="h-4 w-4 text-[#ef5f18]" />
          {t("common.ux.receivables.title")}
        </h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {formatMoneyUSD(totalOpen)} · {openSales.length} venta(s)
          {rates && rates.rateBcv > 0 ? (
            <span className="mt-0.5 block text-right normal-case tracking-normal text-[#261a66]/70 dark:text-slate-300">
              ≈ {formatMoneyVES(totalOpen * rates.rateBcv)}
            </span>
          ) : null}
        </span>
      </div>

      <div className="px-5 py-4 space-y-4">
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : openSales.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title={t("common.ux.receivables.empty_title")}
            description={t("common.ux.receivables.empty_description")}
            className="py-6"
          />
        ) : (
          <>
            <ul className="divide-y divide-[#261a66]/8 dark:divide-white/5">
              {openSales.map((sale) => (
                <li key={sale.id} className="py-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0f0a26] dark:text-slate-100">
                        {sale.saleNumber}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateVE(sale.issueDate)} · {t("common.ux.receivables.total")}{" "}
                        {formatMoneyUSD(Number(sale.totalUSD))}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          {t("common.ux.receivables.pending")} {formatMoneyUSD(sale.remainingUSD)}
                        </p>
                        {sale.paidUSD > 0 ? (
                          <p className="font-mono text-[10px] text-slate-400">
                            {t("common.ux.receivables.paid")} {formatMoneyUSD(sale.paidUSD)}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWaivingId(sale.id);
                          setWaiverConcept("");
                        }}
                        className="shrink-0 text-xs font-semibold text-[#c24a10] hover:underline dark:text-[#ffb594]"
                      >
                        {t("common.ux.receivables.exonerate")}
                      </button>
                    </div>
                  </div>

                  {waivingId === sale.id ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-2">
                      <input
                        value={waiverConcept}
                        onChange={(event) => setWaiverConcept(event.target.value)}
                        placeholder={t("common.ux.receivables.concept")}
                        maxLength={500}
                        className={`${INPUT} flex-1 min-w-[180px]`}
                      />
                      <button
                        type="button"
                        disabled={waiverBusy}
                        onClick={() => confirmWaiver(sale)}
                        className={`px-3 py-2 text-xs ${CTA_BRASS}`}
                      >
                        {waiverBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        {t("common.ux.receivables.exonerate")} {formatMoneyUSD(sale.remainingUSD)}
                      </button>
                      <button
                        type="button"
                        disabled={waiverBusy}
                        onClick={() => {
                          setWaivingId(null);
                          setWaiverConcept("");
                        }}
                        className="px-3 py-2 text-xs font-semibold text-slate-500 hover:underline"
                      >
                        {t("common.ux.receivables.cancel")}
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3 space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <label className={`${LABEL_SM} font-medium`}>
                  {t("common.ux.receivables.amount")}
                  <div className="mt-1 flex items-center gap-2">
                    <DecimalInput
                      mode="money"
                      allowEmpty
                      value={amount}
                      onValueChange={setAmount}
                      placeholder="0.00"
                      className="w-28 rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 font-mono text-sm text-[#0f0a26] dark:text-slate-100"
                    />
                    <span className="inline-flex h-9 items-center rounded-xl border border-[#150f2b]/12 px-3 text-xs font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400">
                      {currency}
                    </span>
                  </div>
                </label>

                <label className={`${LABEL_SM} font-medium`}>
                  {t("common.ux.receivables.method")}
                  <select
                    value={method}
                    onChange={(event) => {
                      const code = event.target.value;
                      setMethod(code);
                      const option = methods.find((item) => item.code === code);
                      if (option) setCurrency(option.currency);
                    }}
                    className="mt-1 rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
                  >
                    {methods.length === 0 ? (
                      <option value="">{t("common.status.loading")}</option>
                    ) : (
                      methods.map((option) => (
                        <option key={option.code} value={option.code}>
                          {option.label} ({option.currency})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className={`${LABEL_SM} font-medium`}>
                  {t("common.ux.receivables.date")}
                  <input
                    type="date"
                    value={payDate}
                    onChange={(event) => setPayDate(event.target.value)}
                    className="mt-1 rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100"
                  />
                </label>

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={handleSubmit}
                  className={`px-4 py-2 text-sm ${CTA_BRASS}`}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlusCircle className="h-4 w-4" />
                  )}
                  {t("common.ux.receivables.submit")}
                </button>
              </div>

              <AmountEquivalents
                amount={Number(amount)}
                currency={currency}
                rates={rates}
                className="text-xs text-slate-500 dark:text-slate-400"
              />

              {missingRates ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {t("common.ux.receivables.missing_rates")} {currency}: usá USD o
                  cargá la tasa.
                </p>
              ) : null}

              {overpay ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {t("common.ux.receivables.overpay")} ({formatMoneyUSD(totalOpen)}).
                </p>
              ) : null}

              {!overpay && allocations.length > 0 ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/40 px-3 py-2">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    {t("common.ux.receivables.apply")}
                  </p>
                  <ul className="space-y-1">
                    {allocations.map((allocation) => (
                      <li
                        key={allocation.sale.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {allocation.sale.saleNumber}
                        </span>
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            allocation.full
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {formatMoneyUSD(allocation.amountUSD)}{" "}
                          {allocation.full
                            ? `· ${t("common.ux.receivables.full")}`
                            : `· ${t("common.ux.receivables.partial")}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <p className="text-[11px] text-slate-400">
                {t("common.ux.receivables.note")}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
