"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { PurchaseEndpoints } from "@/features/purchases/services/purchases.endpoints";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { MultyLineChart } from "@/shared/components/molecules/Charts/MultiLineChart";
import {
  BRASS_DOT,
  CARD,
  CARD_HEADER,
  EYEBROW,
  GLASS,
  INPUT,
  PAGE_TITLE,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import {
  buildFinancialSummary,
  filterOpenItemsByRange,
  openItemBalance,
  openItemNumber,
  openItemParty,
  sumOpenItems,
  type FinancialOpenItem,
  type FinancialReportSlice,
  type FinancialSummary,
} from "@/features/finanzas/lib/financial-summary";
import {
  buildOpenCloseRates,
  buildRateDifferentials,
  filterRatesByRange,
  type RateHistoryRow,
  type RateSnapshotDifferentials,
} from "@/features/finanzas/lib/rate-differentials";
import {
  PERIOD_PRESET_LABELS,
  periodPresetRange,
  type PeriodPreset,
} from "@/features/finanzas/lib/period-range";

/**
 * Financial metrics dashboard: neutral KPIs for the selected range
 * (ventas, compras, resultado, flujo), opening/closing rates, and the
 * open receivables/payables issued inside that range. No alarm framing —
 * numbers only. Composes the existing sales/purchases report endpoints.
 */

const PRESETS: PeriodPreset[] = [
  "hoy",
  "siete-dias",
  "treinta-dias",
  "mes-actual",
  "personalizado",
];

function money(value: number): string {
  const sign = value < 0 ? "−" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function formatDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatBs(value: number): string {
  return `${value.toLocaleString("es-VE", { maximumFractionDigits: 2 })} Bs`;
}

function KpiCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "neutral" | "accent";
}) {
  const toneClass =
    tone === "accent"
      ? "text-[#ef5f18] dark:text-[#ffb594]"
      : "text-[#0f0a26] dark:text-slate-50";
  return (
    <div className={`rounded-xl p-5 ${GLASS}`}>
      <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p
        className={`mt-3 font-mono text-[28px] leading-none tabular-nums font-semibold ${toneClass}`}
      >
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
    </div>
  );
}

/** One row of the open-items tables (clients owed / suppliers pending). */
function OpenItemRow({
  number,
  party,
  issueDate,
  amount,
  overdueDays,
}: {
  number: string;
  party: string;
  issueDate: string;
  amount: number;
  overdueDays: number;
}) {
  return (
    <tr className={TABLE_ROW}>
      <td className="px-3.5 py-2.5.5 font-mono text-xs tabular-nums text-[#0f0a26] dark:text-slate-100">
        {number}
      </td>
      <td className="px-3.5 py-2.5.5 text-[#0f0a26] dark:text-slate-100 truncate max-w-[160px]">
        {party}
      </td>
      <td className="px-3.5 py-2.5.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
        {formatDay(issueDate)}
      </td>
      <td className="px-3.5 py-2.5.5 text-right font-mono tabular-nums font-medium text-[#0f0a26] dark:text-slate-100">
        {money(amount)}
      </td>
      <td
        className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${
          overdueDays > 0
            ? "text-[#c63749]"
            : "text-slate-400 dark:text-slate-500"
        }`}
      >
        {overdueDays > 0 ? `${overdueDays}d` : "al día"}
      </td>
    </tr>
  );
}

function OpenItemsPanel({
  title,
  note,
  items,
  emptyLabel,
}: {
  title: string;
  note: string;
  items: FinancialOpenItem[];
  emptyLabel: string;
}) {
  const total = sumOpenItems(items);
  const partyHeader = title.includes("pagar") ? "Proveedor" : "Cliente";
  return (
    <section className={`rounded-2xl overflow-hidden ${CARD}`}>
      <div className={CARD_HEADER}>
        <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
          {title}
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {items.length} · {money(total)}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
          {emptyLabel}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={TABLE_HEAD}>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Doc.</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">
                  {partyHeader}
                </th>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Emitido</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-right font-medium">Saldo</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-right font-medium">Atraso</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <OpenItemRow
                  key={item.id}
                  number={openItemNumber(item)}
                  party={openItemParty(item)}
                  issueDate={item.issueDate}
                  amount={openItemBalance(item)}
                  overdueDays={item.daysOverdue}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="px-4 py-2.5 border-t border-[#150f2b]/12 dark:border-white/10 text-[11px] text-slate-400">
        {note}
      </p>
    </section>
  );
}

export default function FinanzasPage() {
  const [preset, setPreset] = useState<PeriodPreset>("treinta-dias");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const [salesReport, setSalesReport] = useState<FinancialReportSlice | null>(
    null,
  );
  const [purchasesReport, setPurchasesReport] =
    useState<FinancialReportSlice | null>(null);
  const [rateRows, setRateRows] = useState<RateHistoryRow[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [purchasesError, setPurchasesError] = useState<string | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);

  const range = useMemo(() => {
    if (preset === "personalizado") {
      return { from: customFrom, to: customTo };
    }
    return periodPresetRange(preset) ?? { from: "", to: "" };
  }, [preset, customFrom, customTo]);

  const load = useCallback(async () => {
    setLoading(true);
    setSalesError(null);
    setPurchasesError(null);
    setRatesError(null);

    const from = range.from;
    const to = range.to;
    const query = from && to ? `?from=${from}&to=${to}` : "";

    const [salesRes, purchasesRes, ratesRes] = await Promise.allSettled([
      apiClient.get<FinancialReportSlice>(`${SaleEndpoints.report}${query}`),
      apiClient.get<FinancialReportSlice>(
        `${PurchaseEndpoints.report}${query}`,
      ),
      apiClient
        .get<RateHistoryRow[]>(ExchangeEndpoints.history, {
          params: { limit: 200 },
        })
        .then((res) =>
          Array.isArray(res.data)
            ? res.data
            : ((res.data as { list?: RateHistoryRow[] }).list ?? []),
        ),
    ]);

    if (salesRes.status === "fulfilled") {
      setSalesReport(salesRes.value.data);
    } else {
      setSalesReport(null);
      setSalesError(
        apiMessage(salesRes.reason, "No se pudo cargar el reporte de ventas."),
      );
    }

    if (purchasesRes.status === "fulfilled") {
      setPurchasesReport(purchasesRes.value.data);
    } else {
      setPurchasesReport(null);
      setPurchasesError(
        apiMessage(
          purchasesRes.reason,
          "No se pudo cargar el reporte de compras.",
        ),
      );
    }

    if (ratesRes.status === "fulfilled") {
      setRateRows(ratesRes.value);
    } else {
      setRateRows([]);
      setRatesError(
        apiMessage(ratesRes.reason, "No se pudo cargar el historial de tasas."),
      );
    }

    setLoading(false);
  }, [range.from, range.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const summary: FinancialSummary | null =
    salesReport && purchasesReport
      ? buildFinancialSummary(salesReport, purchasesReport)
      : null;

  const inRangeRates = useMemo(
    () => filterRatesByRange(rateRows, range.from, range.to),
    [rateRows, range.from, range.to],
  );

  const openClose = useMemo(
    () => buildOpenCloseRates(inRangeRates),
    [inRangeRates],
  );

  const snapshot: RateSnapshotDifferentials | null = useMemo(
    () => buildRateDifferentials(inRangeRates),
    [inRangeRates],
  );

  // openItems del backend NO vienen filtrados por fecha: acá acotamos al rango.
  const clientsOwing = useMemo(
    () =>
      filterOpenItemsByRange(
        salesReport?.openItems ?? [],
        range.from,
        range.to,
      ).sort(
        (a, b) =>
          new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime(),
      ),
    [salesReport, range.from, range.to],
  );

  const suppliersOwed = useMemo(
    () =>
      filterOpenItemsByRange(
        purchasesReport?.openItems ?? [],
        range.from,
        range.to,
      ).sort(
        (a, b) =>
          new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime(),
      ),
    [purchasesReport, range.from, range.to],
  );

  const chart = useMemo(() => {
    const sorted = [...inRangeRates].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
    const labels = sorted.map((row) =>
      new Date(row.date).toLocaleDateString("es-VE", {
        day: "2-digit",
        month: "short",
      }),
    );
    const hasParallel = sorted.some(
      (row) => row.rateParallel != null && Number(row.rateParallel) > 0,
    );
    const datasets = [
      {
        label: "BCV",
        data: sorted.map((row) => Number(row.rateBcv) || 0),
        color: "#261a66",
      },
      {
        label: "USDT",
        data: sorted.map((row) => Number(row.rateUsdt) || 0),
        color: "#ef5f18",
      },
      ...(hasParallel
        ? [
            {
              label: "Paralelo",
              data: sorted.map((row) => Number(row.rateParallel) || 0),
              color: "#128454",
            },
          ]
        : []),
    ];
    return { labels, datasets, empty: sorted.length === 0 };
  }, [inRangeRates]);

  const rangeLabel =
    range.from && range.to ? `${range.from} → ${range.to}` : "sin rango";

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className={EYEBROW}>
            <span>Finanzas</span>
            <span className={BRASS_DOT} aria-hidden />
            <span className="font-mono">{rangeLabel}</span>
          </div>
          <h1 className={PAGE_TITLE}>Métricas del período</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Actividad de ventas y compras, tasas del rango y saldos abiertos
            emitidos en estas fechas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#261a66]/15 px-4 py-2 text-sm font-semibold text-[#261a66] hover:bg-[#261a66]/5 dark:border-white/15 dark:text-slate-200"
        >
          <RefreshCw className="h-4 w-4" /> Actualizar
        </button>
      </header>

      {/* ===== Filtros de fecha ===== */}
      <div className={`rounded-2xl p-4 ${GLASS} space-y-3`}>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={
                preset === key
                  ? "h-9 px-4 rounded-full bg-[#261a66] text-[#e5e8ef] text-xs font-semibold tracking-wide dark:bg-[#ef5f18] dark:text-[#0f0a26]"
                  : "h-9 px-4 rounded-full text-xs font-medium text-[#261a66]/70 border border-[#261a66]/10 hover:bg-white/70 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10"
              }
            >
              {PERIOD_PRESET_LABELS[key]}
            </button>
          ))}
        </div>
        {preset === "personalizado" ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Desde
              <input
                type="date"
                value={customFrom}
                onChange={(event) => setCustomFrom(event.target.value)}
                className={`mt-1 block ${INPUT}`}
              />
            </label>
            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Hasta
              <input
                type="date"
                value={customTo}
                onChange={(event) => setCustomTo(event.target.value)}
                className={`mt-1 block ${INPUT}`}
              />
            </label>
            <p className="pb-2 text-xs text-slate-400">
              {customFrom && customTo
                ? "Ambos campos son obligatorios para aplicar el filtro."
                : "Completá desde y hasta para filtrar."}
            </p>
          </div>
        ) : null}
      </div>

      {/* ===== KPIs del período ===== */}
      {summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <KpiCard
            label="Ventas del período"
            value={money(summary.salesUSD)}
            sub={`${summary.salesCount} factura${summary.salesCount === 1 ? "" : "s"} emitida${summary.salesCount === 1 ? "" : "s"}`}
          />
          <KpiCard
            label="Compras del período"
            value={money(summary.purchasesUSD)}
            sub={`${summary.purchasesCount} factura${summary.purchasesCount === 1 ? "" : "s"} emitida${summary.purchasesCount === 1 ? "" : "s"}`}
          />
          <KpiCard
            label="Resultado (ventas − compras)"
            value={money(summary.resultUSD)}
            sub="Diferencia del período · no es margen de inventario"
          />
          <KpiCard
            label="Cobrado"
            value={money(summary.collectedUSD)}
            sub="Pagos de ventas con fecha en el rango"
          />
          <KpiCard
            label="Pagado"
            value={money(summary.paidUSD)}
            sub="Pagos a proveedores con fecha en el rango"
          />
          <KpiCard
            label="Flujo neto (cobrado − pagado)"
            value={money(summary.collectedUSD - summary.paidUSD)}
            sub="Movimiento de caja del período"
          />
        </div>
      ) : (
        <div className={`rounded-xl p-5 ${GLASS} flex items-center gap-3`}>
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {salesError && purchasesError
              ? "No se pudieron cargar los reportes financieros."
              : salesError || purchasesError || "Faltan datos para el resumen."}
          </p>
        </div>
      )}

      {summary && (salesError || purchasesError) ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {salesError ?? ""} {purchasesError ?? ""}
        </p>
      ) : null}

      {/* ===== Tasas del rango: apertura y cierre ===== */}
      <section className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Tasas del período
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {range.from && range.to
              ? "apertura y cierre del rango"
              : "historial reciente"}
          </span>
        </div>

        {ratesError ? (
          <p className="px-5 py-6 text-sm text-slate-500">{ratesError}</p>
        ) : openClose ? (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Apertura BCV
                </p>
                <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                  {formatBs(Number(openClose.open.rateBcv))}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatDay(openClose.open.date)}
                </p>
              </div>
              <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Cierre BCV
                </p>
                <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                  {formatBs(Number(openClose.close.rateBcv))}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatDay(openClose.close.date)}
                </p>
              </div>
              <div className="rounded-xl border border-[#ef5f18]/30 bg-[#ef5f18]/5 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#c24a10] dark:text-[#ffb594]">
                  Apertura USDT
                </p>
                <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                  {formatBs(Number(openClose.open.rateUsdt))}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatDay(openClose.open.date)}
                </p>
              </div>
              <div className="rounded-xl border border-[#ef5f18]/30 bg-[#ef5f18]/5 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#c24a10] dark:text-[#ffb594]">
                  Cierre USDT
                </p>
                <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                  {formatBs(Number(openClose.close.rateUsdt))}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatDay(openClose.close.date)}
                </p>
              </div>
            </div>

            {snapshot ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#ef5f18]/30 bg-[#ef5f18]/5 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#c24a10] dark:text-[#ffb594]">
                    Dif. USDT − BCV (cierre)
                  </p>
                  <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                    {snapshot.usdtBcvAbs != null
                      ? `${snapshot.usdtBcvAbs > 0 ? "+" : ""}${snapshot.usdtBcvAbs.toLocaleString("es-VE", { maximumFractionDigits: 2 })} Bs`
                      : "—"}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#c24a10] dark:text-[#ffb594]">
                    {snapshot.usdtBcvPct != null
                      ? `${snapshot.usdtBcvPct > 0 ? "+" : ""}${snapshot.usdtBcvPct.toFixed(2)} %`
                      : "sin tasa base"}
                  </p>
                </div>
                <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Dif. Paralelo − BCV
                  </p>
                  <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                    {snapshot.parallelBcvAbs != null
                      ? `${snapshot.parallelBcvAbs > 0 ? "+" : ""}${snapshot.parallelBcvAbs.toLocaleString("es-VE", { maximumFractionDigits: 2 })} Bs`
                      : "—"}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-400">
                    {snapshot.parallelBcvPct != null
                      ? `${snapshot.parallelBcvPct > 0 ? "+" : ""}${snapshot.parallelBcvPct.toFixed(2)} %`
                      : "sin tasa paralela"}
                  </p>
                </div>
                <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Paralelo (cierre)
                  </p>
                  <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                    {snapshot.rateParallel != null
                      ? formatBs(snapshot.rateParallel)
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-[#261a66]/10 dark:border-white/10 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Puntos en el rango
                  </p>
                  <p className="mt-1.5 font-mono text-lg tabular-nums font-semibold text-[#0f0a26] dark:text-slate-50">
                    {inRangeRates.length}
                  </p>
                </div>
              </div>
            ) : null}

            {chart.empty ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No hay tasas registradas en este rango de fechas.
              </p>
            ) : (
              <div className="pt-2">
                <MultyLineChart
                  title="Evolución de tasas en el período"
                  labels={chart.labels}
                  datasets={chart.datasets}
                  className="h-64"
                />
              </div>
            )}
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            Todavía no hay historial de tasas para mostrar.
          </p>
        )}
      </section>

      {/* ===== Saldos abiertos emitidos en el rango ===== */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <OpenItemsPanel
          title="Clientes que deben"
          note="Ventas emitidas en el rango que siguen sin saldar."
          items={clientsOwing}
          emptyLabel="Ningún cliente con saldo abierto emitido en este rango."
        />
        <OpenItemsPanel
          title="Por pagar en este rango"
          note="Compras emitidas en el rango que siguen sin cancelar del todo."
          items={suppliersOwed}
          emptyLabel="Ninguna compra con saldo pendiente emitida en este rango."
        />
      </div>

      {/* ===== Saldos de cartera completa (contexto) ===== */}
      {summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard
            label="Por cobrar · cartera total"
            value={money(summary.receivableUSD)}
            sub="Suma del aging de ventas (todas las fechas)"
            tone="accent"
          />
          <KpiCard
            label="Por pagar · cartera total"
            value={money(summary.payableUSD)}
            sub="Suma del aging de compras (todas las fechas)"
            tone="accent"
          />
        </div>
      ) : null}
    </div>
  );
}
