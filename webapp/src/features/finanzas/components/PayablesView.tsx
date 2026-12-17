"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, ExternalLink, Loader2, RotateCcw, X } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { SectionRow } from "@/shared/components/molecules/SectionCard";
import {
  BRASS_DOT,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  EYEBROW,
  PAGE_TITLE,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { formatMoneyUSD, formatMoneyVES } from "@/shared/lib/format";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import { PurchaseEndpoints } from "@/features/purchases/services/purchases.endpoints";
import { PurchaseReturnModal } from "@/features/purchases/components/PurchaseReturnModal";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { TenantPaymentMethodEndpoints } from "@/features/tenant-payment-methods/services/tenant-payment-methods.endpoints";
import { todayISO } from "@/features/cash/lib/cash-form";
import type { PurchasesReport } from "@/features/purchases/types/purchase.type";
import { monthLabel } from "@/features/sales/lib/sales-list";

type OpenItem = PurchasesReport["openItems"][number];

const BUCKETS: { key: keyof PurchasesReport["aging"]; label: string }[] = [
  { key: "current", label: "Corriente" },
  { key: "days1_30", label: "1 a 30 días" },
  { key: "days31_60", label: "31 a 60 días" },
  { key: "over60", label: "Más de 60 días" },
  { key: "open", label: "Sin vencimiento" },
];

interface PaymentOption {
  code: string;
  label: string;
  currency: "USD" | "VES" | "USDT";
}

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function payableState(item: OpenItem): { tone: "ok" | "attention" | "over" | "neutral"; label: string } {
  if (item.isOpen) return { tone: "neutral", label: "Sin vencimiento" };
  if (item.daysOverdue > 60) {
    return { tone: "over", label: "Vencida 60+ días" };
  }
  if (item.daysOverdue > 0) {
    return {
      tone: "attention",
      label: `${item.daysOverdue} día${item.daysOverdue === 1 ? "" : "s"} vencido${item.daysOverdue === 1 ? "" : "s"}`,
    };
  }
  return { tone: "ok", label: "Al día" };
}

const STATE_TONE: Record<string, string> = {
  ok: "text-emerald-600 dark:text-emerald-400",
  attention: "text-amber-600 dark:text-amber-400",
  over: "text-red-600 dark:text-red-400",
  neutral: "text-slate-500 dark:text-slate-400",
};

function itemFigures(item: OpenItem) {
  const total = Number(item.netTotalUSD ?? item.totalUSD ?? 0);
  const returned = Number(item.returnedUSD ?? 0);
  const outstanding = Number(item.outstandingUSD ?? item.balanceUSD ?? 0);
  const paid = Number(
    item.paidUSD ?? Math.max(0, Number(item.totalUSD ?? 0) - outstanding),
  );
  return { total, returned, paid, outstanding };
}

/** Ficha de pago de una compra abierta, con formulario para pagar al proveedor. */
function PayablePurchaseModal({
  item,
  onClose,
  onPaid,
  onReturn,
}: {
  item: OpenItem;
  onClose: () => void;
  onPaid: () => void;
  onReturn?: () => void;
}) {
  const { addToast } = useToastStore();
  const [methods, setMethods] = useState<PaymentOption[]>([]);
  const [methodCode, setMethodCode] = useState<string>("");
  const [currency, setCurrency] = useState<"USD" | "VES" | "USDT">("USD");
  const [amount, setAmount] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(() => todayISO());
  const [rates, setRates] = useState<{ rateBcv: number; rateUsdt: number } | null>(
    null,
  );
  const [busy, setBusy] = useState<boolean>(false);

  const { total, returned, paid, outstanding } = itemFigures(item);
  const bsOutstanding = formatBsEquivalent(outstanding, rates?.rateBcv ?? null);

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<PaymentOption[]>(TenantPaymentMethodEndpoints.posOptions)
      .then(({ data }) => {
        if (!alive) return;
        setMethods(data ?? []);
        if (data?.[0]) {
          setMethodCode(data[0].code);
          setCurrency(data[0].currency);
        }
      })
      .catch(() => undefined);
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

  const amountNumber = Number(amount) || 0;
  const amountUSD =
    currency === "USD"
      ? amountNumber
      : currency === "VES"
        ? rates && rates.rateBcv > 0
          ? amountNumber / rates.rateBcv
          : 0
        : rates && rates.rateBcv > 0
          ? (amountNumber * rates.rateUsdt) / rates.rateBcv
          : 0;
  const missingRate = currency !== "USD" && !rates;
  const overpay = amountNumber > 0 && amountUSD > outstanding + 0.01;
  const canSubmit =
    !busy &&
    amountNumber > 0 &&
    Boolean(methodCode) &&
    !missingRate &&
    !overpay &&
    amountUSD > 0.005;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      await apiClient.post(PurchaseEndpoints.payments(item.id), {
        amountOriginal: amountNumber,
        currency,
        paymentMethod: methodCode,
        paidAt: new Date(`${payDate}T12:00:00`).toISOString(),
      });
      addToast({
        type: "success",
        title: "Pago",
        message: `Pago registrado en ${item.purchaseNumber}.`,
      });
      onPaid();
    } catch (error) {
      addToast({
        type: "error",
        title: "Pago",
        message: apiMessage(error, "No se pudo registrar el pago."),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payable-purchase-title"
    >
      <div className={`max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-5 ${CARD}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Ficha de pago
            </p>
            <h2
              id="payable-purchase-title"
              className="font-semibold text-[19px] tracking-tight text-[#0f0a26] dark:text-slate-100"
            >
              {item.purchaseNumber}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {item.supplier?.name ?? "Sin proveedor"} ·{" "}
              {new Date(item.issueDate).toLocaleDateString("es-VE")}
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-950/30 sm:grid-cols-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Pagado / Total
            </p>
            <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
              {formatMoneyUSD(paid)} / {formatMoneyUSD(total)}
            </p>
            {returned > 0 ? (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Devuelto {formatMoneyUSD(returned)}
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Saldo pendiente
            </p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatMoneyUSD(outstanding)}
            </p>
            {bsOutstanding ? (
              <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                ≈ {bsOutstanding}
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Estado
            </p>
            <p className="mt-1 text-sm font-medium text-[#0f0a26] dark:text-slate-100">
              {item.isOpen
                ? "Sin vencimiento"
                : item.daysOverdue > 0
                  ? `${item.daysOverdue} día(s) vencido(s)`
                  : "Al día"}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {item.supplier?.id ? (
            <Link
              href={`/dashboard/proveedores/${item.supplier.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary hover:underline dark:text-slate-200"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Ver proveedor
            </Link>
          ) : null}
          {item.status === "RECEIVED" && onReturn ? (
            <button
              type="button"
              onClick={onReturn}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Devolver productos
            </button>
          ) : null}
        </div>

        <div className="mt-5 space-y-3 rounded-xl border border-slate-200/80 p-4 dark:border-white/10">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Monto ({currency})
              </span>
              <DecimalInput
                mode="money"
                allowEmpty
                value={amount}
                onValueChange={setAmount}
                placeholder="0.00"
                className="w-full rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 font-mono text-sm text-[#0f0a26] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Método de pago
              </span>
              <select
                value={methodCode}
                onChange={(event) => {
                  const code = event.target.value;
                  setMethodCode(code);
                  const option = methods.find((method) => method.code === code);
                  if (option) setCurrency(option.currency);
                }}
                className="w-full rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 text-sm text-[#0f0a26] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
              >
                {methods.length === 0 ? (
                  <option value="">Cargando…</option>
                ) : (
                  methods.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label} ({option.currency})
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Fecha del pago
              </span>
              <input
                type="date"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
                className="w-full rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 text-sm text-[#0f0a26] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void submit()}
                className={`h-10 w-full px-4 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Banknote className="h-4 w-4" />
                )}
                Registrar pago
              </button>
            </div>
          </div>

          {rates ? (
            <p className="text-[11px] text-slate-400">
              Tasa BCV {formatMoneyVES(rates.rateBcv)} · USDT{" "}
              {rates.rateUsdt.toFixed(2)}
            </p>
          ) : null}
          {missingRate ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Falta la tasa para pagar en {currency}; usá USD o reintentá.
            </p>
          ) : null}
          {overpay ? (
            <p className="text-xs text-red-600 dark:text-red-400">
              El pago supera el saldo pendiente ({formatMoneyUSD(outstanding)}).
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Payables: what you owe your suppliers, by age (fed by /api/purchases/report). */
export function PayablesView() {
  const { addToast } = useToastStore();
  const rateBcv = useBcvRate();
  const [report, setReport] = useState<PurchasesReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [reloadToken, setReloadToken] = useState<number>(0);
  const [selected, setSelected] = useState<OpenItem | null>(null);
  const [returnTarget, setReturnTarget] = useState<{
    id: string;
    purchaseNumber: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    void apiClient
      .get<PurchasesReport>(PurchaseEndpoints.report)
      .then((response) => {
        if (!cancelled) setReport(response.data);
      })
      .catch(() => {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Cuentas por pagar",
            message: "No se pudo cargar el resumen de pagos.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [addToast, reloadToken]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400 dark:text-slate-500" />
      </div>
    );
  }

  if (!report) {
    return (
      <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">
        No se pudo cargar el resumen.
      </p>
    );
  }

  const total =
    report.aging.current +
    report.aging.days1_30 +
    report.aging.days31_60 +
    report.aging.over60 +
    report.aging.open;

  return (
    <div className="space-y-6">
      <header>
        <div className={EYEBROW}>
          <span>Finanzas</span>
          <span className={BRASS_DOT} aria-hidden />
          <span>Deuda con proveedores</span>
        </div>
        <h1 className={PAGE_TITLE}>Cuentas por pagar</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {report.openItemsTotal} compra(s) sin pagar del todo.
        </p>
      </header>

      {report.truncated ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-700 dark:text-amber-300">
          Mostrando los primeros {report.openItems.length} de{" "}
          {report.openItemsTotal} documentos abiertos.
        </p>
      ) : null}

      <div className={`rounded-2xl ${CARD}`}>
        <div className={CARD_HEADER}>
          <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Deuda con proveedores
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            por antigüedad
          </span>
        </div>
        <div className="px-5 py-4">
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Agrupada por antigüedad desde la fecha de la compra.
          </p>
          <div className="grid gap-3 sm:grid-cols-6">
            <div className="rounded-2xl border border-[#261a66]/8 dark:border-white/10 bg-white/60 dark:bg-slate-950/30 px-4 py-3.5">
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Total por pagar
              </p>
              <p className="mt-1 font-mono text-2xl tabular-nums font-semibold text-[#c24a10] dark:text-[#ffb594]">
                ${total.toFixed(2)}
              </p>
              {formatBsEquivalent(total, rateBcv) ? (
                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  ≈ {formatBsEquivalent(total, rateBcv)}
                </p>
              ) : null}
            </div>
            {BUCKETS.map((bucket) => (
              <div
                key={bucket.key}
                className="rounded-2xl border border-[#261a66]/8 dark:border-white/10 bg-white/60 dark:bg-slate-950/30 px-4 py-3.5"
              >
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                  {bucket.label}
                </p>
                <p
                  className={`mt-1 font-mono text-xl tabular-nums font-semibold ${
                    bucket.key === "over60"
                      ? "text-red-600 dark:text-red-400"
                      : "text-[#0f0a26] dark:text-slate-100"
                  }`}
                >
                  ${report.aging[bucket.key].toFixed(2)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={`rounded-xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Compras abiertas
          </h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {report.openItems.length} en pantalla
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className={TABLE_HEAD}>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium">
                  Compra
                </th>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium">
                  Proveedor
                </th>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                  Pagado / Total
                </th>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                  Saldo
                </th>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {report.openItems.map((item) => {
                const figures = itemFigures(item);
                const state = payableState(item);
                const bs = formatBsEquivalent(figures.outstanding, rateBcv);
                const bsTotal = formatBsEquivalent(figures.total, rateBcv);
                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className={`${TABLE_ROW} cursor-pointer`}
                  >
                    <td className="px-3.5 py-2.5">
                      <p className="font-medium text-[#0f0a26] dark:text-slate-100">
                        {item.purchaseNumber}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(item.issueDate).toLocaleDateString("es-VE")}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                      <p className="max-w-[190px] truncate">
                        {item.supplier?.name ?? "Sin proveedor"}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      <span className="block">
                        ${figures.paid.toFixed(2)} / ${figures.total.toFixed(2)}
                      </span>
                      {bsTotal ? (
                        <span className="block text-[10px] text-slate-400">
                          ≈ {bsTotal}
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono text-xs tabular-nums ${STATE_TONE[state.tone]}`}
                      title={state.label}
                    >
                      <span className="block text-sm font-semibold">
                        ${figures.outstanding.toFixed(2)}
                      </span>
                      {bs ? (
                        <span className="block text-[10px] font-normal text-slate-400">
                          ≈ {bs}
                        </span>
                      ) : null}
                      <span className="block text-[10px]">{state.label}</span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(item);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 px-2.5 py-1.5 text-xs font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Pagar
                      </button>
                    </td>
                  </tr>
                );
              })}
              {report.openItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No hay cuentas por pagar: todo pagado.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className={`rounded-2xl ${CARD}`}>
        <div className={CARD_HEADER}>
          <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Compras vs pagos
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            mes a mes
          </span>
        </div>
        <div className="px-5 py-4">
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Mes a mes: qué compraste a crédito y qué le pagaste.
          </p>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                Comprado
              </p>
              {report.accrualByMonth.map((row) => (
                <SectionRow key={row.month} label={monthLabel(row.month)}>
                  <span className="font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100">
                    ${row.totalUSD.toFixed(2)} · {row.count}
                  </span>
                </SectionRow>
              ))}
              {report.accrualByMonth.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Sin compras en el período.
                </p>
              ) : null}
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                Pagado
              </p>
              {report.paymentsByMonth.map((row) => (
                <SectionRow key={row.month} label={monthLabel(row.month)}>
                  <span className="font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100">
                    ${row.totalUSD.toFixed(2)} · {row.count}
                  </span>
                </SectionRow>
              ))}
              {report.paymentsByMonth.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Sin pagos en el período.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {selected ? (
        <PayablePurchaseModal
          item={selected}
          onClose={() => setSelected(null)}
          onPaid={() => {
            setSelected(null);
            setReloadToken((token) => token + 1);
          }}
          onReturn={() => {
            setReturnTarget({
              id: selected.id,
              purchaseNumber: selected.purchaseNumber,
            });
            setSelected(null);
          }}
        />
      ) : null}

      {returnTarget ? (
        <PurchaseReturnModal
          purchaseId={returnTarget.id}
          purchaseNumber={returnTarget.purchaseNumber}
          onClose={() => setReturnTarget(null)}
          onReturned={() => {
            setReturnTarget(null);
            setReloadToken((token) => token + 1);
          }}
        />
      ) : null}
    </div>
  );
}
