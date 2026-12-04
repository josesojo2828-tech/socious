"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Loader2,
  MessageCircle,
  PlusCircle,
  RotateCcw,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { SectionRow } from "@/shared/components/molecules/SectionCard";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { CasheaLogo } from "@/shared/components/atoms/CasheaLogo";
import {
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  INPUT,
} from "@/shared/lib/maison-style";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { PaymentMethodEndpoints } from "@/features/payment-method/services/payment-method.endpoints";
import type { Sale } from "@/features/sales/types/sale.type";
import {
  buildReturnPayload,
  paymentStatusLabel,
  returnableQuantity,
} from "@/features/sales/lib/sales-list";
import { todayISO } from "@/features/cash/lib/cash-form";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

interface PaymentOption {
  code: string;
  label: string;
  currency: "USD" | "VES" | "USDT";
}

interface SaleReturnWithItems {
  items?: { saleItemId?: string | null; quantity: string | number }[];
}

/** Pills del cobro, en el lenguaje de borde/tono de las demás listas. */
const PAYMENT_TONE: Record<string, string> = {
  PAID: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
  PARTIAL: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
  UNPAID: "bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400",
};

/** Cuerpo de INPUT para controles en línea (sin el ancho completo). */
const INLINE_INPUT =
  "rounded-xl border border-[#1a2a46]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#111018] dark:text-slate-100";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

/**
 * Sale detail (S6/S13) as its own page: loads the sale by id, then shows its
 * payments, cancellation and returns. Every action refetches the sale and its
 * returns so the badges, balance and returnable quantities stay truthful.
 */
export function SaleDetailView({ saleId }: { saleId?: string }) {
  const { addToast } = useToastStore();

  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const [methods, setMethods] = useState<PaymentOption[]>([]);

  const [payAmount, setPayAmount] = useState<string>("");
  const [payMethod, setPayMethod] = useState<string>("");
  const [payCurrency, setPayCurrency] = useState<"USD" | "VES" | "USDT">("USD");
  const [payDate, setPayDate] = useState<string>(() => todayISO());

  const [returning, setReturning] = useState<boolean>(false);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState<string>("");
  const [returnReasons, setReturnReasons] = useState<string[]>([]);
  const [reasonChoice, setReasonChoice] = useState<string>("");
  const [returnable, setReturnable] = useState<Record<string, number>>({});

  const [cancelOpen, setCancelOpen] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>("");

  /**
   * Current rate snapshot. An abono is valued with the rate in force the day
   * it happens, so the pending balance and the client-side guard quote with
   * these, not with the rate frozen on the sale.
   */
  const [liveRates, setLiveRates] = useState<{
    rateBcv: number;
    rateUsdt: number;
  } | null>(null);
  /** Which currency equivalents the tenant chose to show. */
  const [currencies, setCurrencies] = useState<{
    showUSD: boolean;
    showVES: boolean;
    showUSDT: boolean;
    showBCV: boolean;
  }>({ showUSD: true, showVES: true, showUSDT: true, showBCV: true });

  /** What has been collected and what is still owed, in USD. */
  const paidUSD = (sale?.payments ?? []).reduce(
    (sum, payment) => sum + Number(payment.amountUSD),
    0,
  );
  const remainingUSD = sale
    ? Math.max(0, Math.round((Number(sale.totalUSD) - paidUSD) * 100) / 100)
    : 0;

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
        if (rateBcv > 0) setLiveRates({ rateBcv, rateUsdt: rateUsdt || 1 });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void getTenantSettings()
      .then((current) => {
        setReturnReasons(current.returns?.reasons ?? []);
        setCurrencies({
          showUSD: current.currencies?.showUSD !== false,
          showVES: current.currencies?.showVES !== false,
          showUSDT: current.currencies?.showUSDT !== false,
          showBCV: current.currencies?.showBCV !== false,
        });
      })
      .catch(() => setReturnReasons([]));
  }, []);

  useEffect(() => {
    void apiClient
      .get<PaymentOption[]>(PaymentMethodEndpoints.options)
      .then(({ data }) => {
        setMethods(data);
        if (data[0]) {
          setPayMethod(data[0].code);
          setPayCurrency(data[0].currency);
        }
      })
      .catch(() => undefined);
  }, []);

  /** Sale lines already returned, summed by sale item id (S13). */
  const fetchReturnedByLine = useCallback(
    async (id: string): Promise<Record<string, number>> => {
      const returnPage = await apiClient
        .get<Paged<SaleReturnWithItems>>(SaleEndpoints.returnsOfSale(id))
        .catch(() => ({
          data: { list: [], total: 0, totalPages: 1 } as Paged<SaleReturnWithItems>,
        }));

      const returnedByLine: Record<string, number> = {};
      for (const saleReturn of returnPage.data.list) {
        for (const item of saleReturn.items ?? []) {
          if (!item.saleItemId) continue;
          returnedByLine[item.saleItemId] =
            (returnedByLine[item.saleItemId] ?? 0) + Number(item.quantity);
        }
      }
      return returnedByLine;
    },
    [],
  );

  const reload = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!saleId) {
        setLoading(false);
        setError("Venta no encontrada.");
        return;
      }
      if (!options?.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [detail, returnedByLine] = await Promise.all([
          apiClient
            .get<Sale>(SaleEndpoints.detail(saleId))
            .then((response) => response.data),
          fetchReturnedByLine(saleId),
        ]);
        setSale(detail);
        const remaining: Record<string, number> = {};
        for (const line of detail.items ?? []) {
          remaining[line.id] = returnableQuantity(line, returnedByLine);
        }
        setReturnable(remaining);
      } catch (loadError) {
        const message = apiMessage(loadError, "No se pudo abrir la venta.");
        if (options?.silent) {
          addToast({ type: "error", title: "Venta", message });
        } else {
          setError(message);
        }
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [saleId, fetchReturnedByLine, addToast],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const openReturns = useCallback(async () => {
    if (!saleId) return;
    await reload({ silent: true });
    setReturnQtys({});
    setReturnReason("");
    setReasonChoice("");
    setReturning(true);
  }, [saleId, reload]);

  const handleAddPayment = () =>
    run(async () => {
      if (!sale) return;
      if (sale.status === "CANCELLED") {
        addToast({
          type: "warning",
          title: "Abono",
          message: "Esta venta está anulada: no se puede abonar.",
        });
        return;
      }
      const amount = Number(payAmount);
      if (!payMethod || !Number.isFinite(amount) || amount <= 0) {
        addToast({
          type: "warning",
          title: "Abono",
          message: "Revisá el monto y el medio de cobro.",
        });
        return;
      }

      // Same converted-USD math the backend applies, so an overpayment is
      // caught before the request and named with the real remaining balance.
      const saleBcv = liveRates?.rateBcv || Number(sale.rateBcv) || 1;
      const saleUsdt = liveRates?.rateUsdt || Number(sale.rateUsdt) || 1;
      const amountUSD =
        payCurrency === "USD"
          ? amount
          : payCurrency === "VES"
            ? amount / saleBcv
            : (amount * saleUsdt) / saleBcv;
      if (amountUSD > remainingUSD + 0.01) {
        addToast({
          type: "warning",
          title: "Abono",
          message: `El abono supera lo que resta de la venta ($${remainingUSD.toFixed(2)}).`,
        });
        return;
      }

      try {
        await apiClient.post(SaleEndpoints.payments(sale.id), {
          amountOriginal: amount,
          currency: payCurrency,
          paymentMethod: payMethod,
          paidAt: new Date(`${payDate}T12:00:00`).toISOString(),
        });
        addToast({ type: "success", title: "Abono", message: "Abono registrado." });
        setPayAmount("");
        await reload({ silent: true });
      } catch (paymentError) {
        addToast({
          type: "error",
          title: "Abono",
          message: apiMessage(paymentError, "No se pudo registrar el abono."),
        });
      }
    });

  const handleCancel = () =>
    run(async () => {
      if (!sale) return;
      const reason = cancelReason.trim();
      if (!reason) {
        addToast({
          type: "warning",
          title: "Anular",
          message: "Indicá el motivo de la anulación.",
        });
        return;
      }

      try {
        await apiClient.post(SaleEndpoints.cancel(sale.id), { reason });
        addToast({
          type: "success",
          title: "Venta anulada",
          message: `${sale.saleNumber} fue anulada.`,
        });
        setCancelOpen(false);
        setCancelReason("");
        await reload({ silent: true });
      } catch (cancelError) {
        addToast({
          type: "error",
          title: "Anular",
          message: apiMessage(cancelError, "No se pudo anular la venta."),
        });
      }
    });

  const handleCreateReturn = () =>
    run(async () => {
      if (!sale) return;

      const selections = Object.entries(returnQtys)
        .map(([saleItemId, quantity]) => ({ saleItemId, quantity }))
        .filter((item) => item.quantity > 0);

      if (selections.length === 0) {
        addToast({
          type: "warning",
          title: "Devolución",
          message: "Marcá la cantidad a devolver.",
        });
        return;
      }

      try {
        const { data } = await apiClient.post<{ returnNumber: string }>(
          SaleEndpoints.createReturn(sale.id),
          buildReturnPayload(
            selections,
            reasonChoice === "__other__" ? returnReason : reasonChoice,
          ),
        );
        addToast({
          type: "success",
          title: "Devolución",
          message: `${data.returnNumber} registrada. El stock y el saldo se ajustaron.`,
        });
        await openReturns();
      } catch (returnError) {
        addToast({
          type: "error",
          title: "Devolución",
          message: apiMessage(returnError, "No se pudo registrar la devolución."),
        });
      }
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="max-w-2xl mx-auto my-12 space-y-4 text-center">
        <div className="flex justify-center text-red-500">
          <AlertCircle size={48} />
        </div>
        <h3 className="text-lg font-bold text-red-800 dark:text-red-300">
          No se pudo abrir la venta
        </h3>
        <p className="text-red-600 dark:text-red-400">
          {error ?? "Venta no encontrada."}
        </p>
        <InternalLink
          href="/dashboard/ventas"
          variant="hover"
          className="text-sm text-slate-500 hover:text-[#111018] dark:hover:text-slate-100 inline-flex items-center gap-1.5"
        >
          <ArrowLeft size={16} />
          Volver a ventas
        </InternalLink>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <InternalLink
        href="/dashboard/ventas"
        variant="hover"
        className="text-sm text-slate-500 dark:text-slate-400 hover:text-[#111018] dark:hover:text-slate-100 flex items-center gap-1.5 no-underline hover:underline w-fit"
      >
        <ArrowLeft size={16} />
        Volver a ventas
      </InternalLink>

      <div className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <div className="min-w-0">
            <h2 className="font-semibold text-[17px] tracking-tight text-[#111018] dark:text-slate-100">
              {sale.saleNumber} · {new Date(sale.issueDate).toLocaleDateString("es-VE")}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {sale.client?.name
                ? `Cliente: ${sale.client.name}`
                : "Venta sin cliente"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {sale.client?.phone ? (
              <a
                href={`https://wa.me/${sale.client.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                  `Hola ${sale.client.name}, te comparto el resumen de ${sale.saleNumber}: total $${Number(sale.totalUSD).toFixed(2)}, abonado $${paidUSD.toFixed(2)}, resta $${remainingUSD.toFixed(2)}.`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#25D366]/40 bg-[#25D366]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#128C4A] transition-colors hover:bg-[#25D366]/20 dark:text-[#4ade80]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            ) : null}
            <span
              className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                PAYMENT_TONE[sale.paymentStatus] ?? PAYMENT_TONE.UNPAID
              }`}
            >
              {paymentStatusLabel(sale.paymentStatus).text}
            </span>
          </div>
        </div>
        <div className="p-5">
          {sale.status === "CANCELLED" ? (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm">
              <p className="font-medium text-red-700 dark:text-red-300">
                Venta anulada
              </p>
              {sale.cancelReason ? (
                <p className="text-xs text-red-700/80 dark:text-red-300/80">
                  Motivo: {sale.cancelReason}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1 mb-4">
            {(sale.items ?? []).map((item) => {
              const returnedUSD = (sale.returns ?? []).reduce(
                (sum, ref) =>
                  sum +
                  (ref.items ?? [])
                    .filter((line) => line.saleItemId === item.id)
                    .reduce(
                      (lineSum, line) => lineSum + Number(line.quantity),
                      0,
                    ) *
                  Number(item.unitPriceUSD),
                0,
              );
              const returnedQty = (sale.returns ?? []).reduce(
                (sum, ref) =>
                  sum +
                  (ref.items ?? [])
                    .filter((line) => line.saleItemId === item.id)
                    .reduce((lineSum, line) => lineSum + Number(line.quantity), 0),
                0,
              );
              return (
                <SectionRow
                  key={item.id}
                  label={`${item.quantity}${item.product?.unit ? ` ${item.product.unit}` : ""} × ${item.productName}${item.lot?.code ? ` (${item.lot.code})` : ""}`}
                  hint={
                    returnedQty > 0
                      ? `$${Number(item.unitPriceUSD).toFixed(2)} · devuelto ${returnedQty} ($${returnedUSD.toFixed(2)})`
                      : `$${Number(item.unitPriceUSD).toFixed(2)}`
                  }
                >
                  <span
                    className={
                      returnedQty > 0
                        ? "text-sm font-medium font-mono tabular-nums text-red-600 dark:text-red-400"
                        : "text-sm font-medium font-mono tabular-nums"
                    }
                  >
                    ${Number(item.totalUSD).toFixed(2)}
                  </span>
                </SectionRow>
              );
            })}
            <div className="border-t border-[#1b1d21]/12 pt-2 dark:border-white/10">
              <SectionRow
                label="Total"
                hint={[
                  currencies.showBCV
                    ? `BCV ${Number(sale.rateBcv).toFixed(2)}`
                    : null,
                  currencies.showUSDT
                    ? `USDT ${Number(sale.rateUsdt).toFixed(2)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                <span className="text-base font-semibold font-mono tabular-nums">
                  ${Number(sale.totalUSD).toFixed(2)}
                </span>
              </SectionRow>
            </div>
          </div>

          {sale.casheaFinancedUSD != null ? (
            <div className="mb-4 rounded-xl border border-[#b2944a]/40 bg-[#b2944a]/8 p-3">
              <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#8e7538]">
                <CasheaLogo size="sm" />
                Cashea · lo financia Cashea, no el cliente
              </p>
              <div className="mt-1 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Inicial
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    ${Number(sale.casheaInitialUSD ?? 0).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Financiado
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    ${Number(sale.casheaFinancedUSD).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Cuotas
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {sale.casheaInstallmentCount ?? 0} × $
                    {Number(sale.casheaInstallmentUSD ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>
              {sale.casheaFirstDueDate ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Primera cuota{" "}
                  {new Date(sale.casheaFirstDueDate).toLocaleDateString(
                    "es-VE",
                  )}{" "}
                  · después cada 14 días.
                </p>
              ) : null}
            </div>
          ) : null}

          {(sale.payments ?? []).length > 0 ? (
            <div className="mb-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                Cobros
              </p>
              {(sale.payments ?? []).map((payment) => {
                const paidUSDFromPayment = Number(payment.amountUSD);
                // The payment froze its own BCV/USDT snapshot: use the stored
                // VES amount instead of re-deriving it from the rounded USD
                // (which drifted, e.g. 100 VES showing as Bs 98,44).
                const paymentVes = Number(payment.amountVES);
                const paymentUsdtRate = Number(payment.rateUsdt) || 1;
                const paymentUsdt = paymentVes / paymentUsdtRate;
                return (
                  <SectionRow
                    key={payment.id}
                    label={
                      <span className="flex items-center gap-1.5">
                        {payment.paymentMethod === "CASHEA" ? (
                          <CasheaLogo size="sm" />
                        ) : null}
                        {payment.paymentMethod} · {payment.currency}
                      </span>
                    }
                    hint={[
                      new Date(payment.paidAt).toLocaleDateString("es-VE"),
                      currencies.showUSD
                        ? `≈ $${paidUSDFromPayment.toFixed(2)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <span className="block text-right">
                      <span className="block text-sm font-mono tabular-nums">
                        {Number(payment.amountOriginal).toFixed(2)}{" "}
                        {payment.currency}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {currencies.showVES
                          ? `Bs ${paymentVes.toLocaleString("es-VE", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : null}
                        {currencies.showVES && currencies.showUSDT ? " · " : null}
                        {currencies.showUSDT
                          ? `USDT ${paymentUsdt.toFixed(2)}`
                          : null}
                      </span>
                    </span>
                  </SectionRow>
                );
              })}
            </div>
          ) : (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Todavía sin cobros.</p>
          )}

          {sale.status === "CANCELLED" ? (
            <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
              Venta anulada: no se puede abonar.
            </p>
          ) : sale.paymentStatus === "PAID" ? (
            <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400">
              Venta saldada: no hay nada por abonar.
            </p>
          ) : (
          <div className="rounded-xl border border-[#1b1d21]/12 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-950/40">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Abono
              </p>
              <p className="text-sm font-semibold text-[#111018] dark:text-slate-100">
                Resta{" "}
                <span className="font-mono tabular-nums">
                  ${remainingUSD.toFixed(2)}
                </span>
                <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  {currencies.showVES
                    ? `≈ BCV Bs ${(
                        remainingUSD *
                        (liveRates?.rateBcv || Number(sale.rateBcv) || 1)
                      ).toLocaleString("es-VE", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`
                    : null}
                  {currencies.showVES && currencies.showUSDT ? " · " : null}
                  {currencies.showUSDT
                    ? `USDT ${(
                        (remainingUSD *
                          (liveRates?.rateBcv || Number(sale.rateBcv) || 1)) /
                        (liveRates?.rateUsdt || Number(sale.rateUsdt) || 1)
                      ).toFixed(2)}`
                    : null}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <DecimalInput
                mode="money"
                allowEmpty
                value={payAmount}
                onValueChange={setPayAmount}
                placeholder="Monto"
                className={`w-28 font-mono tabular-nums ${INLINE_INPUT}`}
              />
              <span className="inline-flex h-9 items-center rounded-xl border border-[#1b1d21]/12 px-3 text-xs font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400">
                {payCurrency}
              </span>
              <select
                value={payMethod}
                onChange={(event) => {
                  const code = event.target.value;
                  setPayMethod(code);
                  const method = methods.find((item) => item.code === code);
                  if (method) setPayCurrency(method.currency);
                }}
                className={INLINE_INPUT}
              >
                {methods.map((method) => (
                  <option key={method.code} value={method.code}>
                    {method.label} ({method.currency})
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
                className={INLINE_INPUT}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddPayment()}
                className={`px-3 py-2 text-sm ${CTA_BRASS}`}
              >
                <PlusCircle className="h-4 w-4" /> Abonar
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              La fecha es la del cobro real: un cobro de mayo sobre una venta de
              enero sigue siendo cobro de mayo.
            </p>
          </div>
          )}

          {sale.returns && sale.returns.length > 0 ? (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
              <p className="font-medium text-amber-700 dark:text-amber-300">
                Devoluciones ({sale.returns.length})
              </p>
              {sale.returns.map((ref) => (
                <p key={ref.id ?? ref.returnNumber} className="text-xs text-amber-700/80 dark:text-amber-300/80">
                  {ref.returnNumber} · <span className="font-mono tabular-nums">${Number(ref.totalUSD).toFixed(2)}</span>
                  {ref.reason ? ` · ${ref.reason}` : ""}
                </p>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || sale.status === "CANCELLED"}
              onClick={() => void openReturns()}
              className={`px-3 py-2 text-sm disabled:opacity-40 ${BTN_GHOST}`}
            >
              <RotateCcw className="h-4 w-4" /> Devolver
            </button>
            <button
              type="button"
              disabled={busy || sale.status === "CANCELLED"}
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40 transition-colors dark:text-red-400"
            >
              <Ban className="h-4 w-4" /> Anular
            </button>
          </div>

          {returning ? (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
              <p className="text-[10px] uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300 mb-2">
                Devolución
              </p>
              <div className="space-y-2">
                {(sale.items ?? []).map((item) => {
                  const max = returnable[item.id] ?? 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-sm">
                        {item.productName}{" "}
                        <span className="text-xs text-slate-400">
                          (máx. {max})
                        </span>
                      </span>
                      <DecimalInput
                        value={returnQtys[item.id] ?? 0}
                        decimals={2}
                        disabled={max <= 0}
                        onValueChange={(text) =>
                          setReturnQtys((current) => ({
                            ...current,
                            [item.id]: Math.max(
                              0,
                              Math.min(max, Number(text) || 0),
                            ),
                          }))
                        }
                        className={`w-20 font-mono tabular-nums disabled:opacity-40 ${INLINE_INPUT}`}
                      />
                    </div>
                  );
                })}
                {returnReasons.length > 0 ? (
                  <select
                    value={reasonChoice}
                    onChange={(event) => {
                      setReasonChoice(event.target.value);
                      if (event.target.value !== "__other__") {
                        setReturnReason(event.target.value);
                      } else {
                        setReturnReason("");
                      }
                    }}
                    className={`w-full ${INPUT}`}
                  >
                    <option value="">Motivo (opcional)</option>
                    {returnReasons.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                    <option value="__other__">Otro…</option>
                  </select>
                ) : null}
                {returnReasons.length === 0 || reasonChoice === "__other__" ? (
                  <input
                    type="text"
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    placeholder="Motivo (opcional)"
                    className={`w-full ${INPUT}`}
                  />
                ) : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateReturn()}
                    className={`px-3 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
                  >
                    Confirmar devolución
                  </button>
                  <button
                    type="button"
                    onClick={() => setReturning(false)}
                    className={`px-3 py-2 text-sm ${BTN_GHOST}`}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {cancelOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-sale-title"
        >
          <div className={`w-full max-w-md rounded-2xl p-5 ${CARD}`}>
            <h2
              id="cancel-sale-title"
              className="font-semibold text-[17px] tracking-tight text-[#111018] dark:text-slate-100"
            >
              Anular {sale.saleNumber}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              El stock vuelve al inventario. Indicá el motivo de la anulación.
            </p>
            <label className="mt-4 block">
              <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Motivo
              </span>
              <textarea
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Motivo de la anulación"
                className={`w-full resize-none ${INPUT}`}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason("");
                }}
                className={`px-3 py-2 text-sm ${BTN_GHOST}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy || cancelReason.trim().length === 0}
                onClick={() => void handleCancel()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40 transition-colors dark:text-red-400"
              >
                <Ban className="h-4 w-4" /> Anular venta
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
