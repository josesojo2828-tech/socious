"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Loader2,
  Package,
  RefreshCw,
  TrendingUp,
  Truck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import {
  BRASS_DOT,
  BTN_GHOST,
  CARD,
  INPUT,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { formatMoneyUSD } from "@/shared/lib/format";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import {
  PERIOD_PRESET_LABELS,
  periodPresetRange,
  type PeriodPreset,
} from "@/features/finanzas/lib/period-range";

interface SoldProductRow {
  productId: string | null;
  productName: string;
  quantitySold: number;
  returnedQuantity: number;
  revenueUSD: number;
  costUSD: number;
  profitUSD: number;
  marginPct: number;
}

interface FinanceReport {
  period: { from: string | null; to: string | null };
  salesCount: number;
  netSalesUSD: number;
  cogsUSD: number;
  grossProfitUSD: number;
  grossMarginPct: number;
  inventoryCostUSD: number;
  suppliersPayableUSD: number;
  soldProducts?: SoldProductRow[];
}

function quantityLabel(value: number): string {
  return Number(value || 0).toLocaleString("es-VE", {
    maximumFractionDigits: 2,
  });
}

type ReportPreset = PeriodPreset | "todo";

const PRESETS: ReportPreset[] = [
  "todo",
  "mes-actual",
  "treinta-dias",
  "siete-dias",
  "hoy",
  "personalizado",
];

const PRESET_LABELS: Record<ReportPreset, string> = {
  todo: "Todo el historial",
  ...PERIOD_PRESET_LABELS,
};

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function ReportCard({
  title,
  description,
  value,
  bsValue,
  sub,
  icon: Icon,
  tone,
  badge,
}: {
  title: string;
  description: string;
  value: string;
  bsValue: string | null;
  sub: string;
  icon: LucideIcon;
  tone: "profit" | "supplier" | "inventory" | "payable";
  badge?: string;
}) {
  const toneClass = {
    profit:
      "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    supplier:
      "bg-secondary/[0.08] text-secondary dark:bg-white/10 dark:text-slate-200",
    inventory:
      "bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    payable:
      "bg-red-500/10 text-red-600 dark:bg-red-500/15 dark:text-red-300",
  }[tone];

  return (
    <article className="flex min-w-0 flex-col rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_45px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex items-start justify-between gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClass}`}
        >
          <Icon className="h-5 w-5" />
        </span>
        {badge ? (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
            {badge}
          </span>
        ) : null}
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
        {title}
      </p>
      <p className="mt-1.5 font-mono text-[28px] font-semibold leading-none tabular-nums text-brand-ink dark:text-slate-50">
        {value}
      </p>
      {bsValue ? (
        <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          ≈ {bsValue}
        </p>
      ) : null}
      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {sub}
      </p>
      <p className="mt-1 text-[11px] text-slate-400">{description}</p>
    </article>
  );
}

export function FinanceReportPage() {
  const rateBcv = useBcvRate();
  const [preset, setPreset] = useState<ReportPreset>("todo");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const range = useMemo(() => {
    if (preset === "todo") return { from: "", to: "" };
    if (preset === "personalizado") {
      return { from: customFrom, to: customTo };
    }
    return periodPresetRange(preset) ?? { from: "", to: "" };
  }, [preset, customFrom, customTo]);

  const customIncomplete =
    preset === "personalizado" && (!customFrom || !customTo);

  const load = useCallback(async () => {
    if (customIncomplete) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<FinanceReport>(
        "/api/reports/finance",
        {
          params: {
            ...(range.from ? { from: range.from } : {}),
            ...(range.to ? { to: range.to } : {}),
          },
        },
      );
      setReport(data);
    } catch (loadError) {
      setReport(null);
      setError(
        apiMessage(loadError, "No se pudo cargar el reporte financiero."),
      );
    } finally {
      setLoading(false);
    }
  }, [customIncomplete, range.from, range.to, reloadToken]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="px-4 py-6 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <span>Reportes</span>
            <span className={BRASS_DOT} />
            <span>
              {range.from && range.to
                ? `${range.from} → ${range.to}`
                : "Todo el historial"}
            </span>
          </>
        }
        title="Reportes"
        description="De lo que vendiste: cuánto es ganancia, cuánto corresponde al proveedor y cuánto sigue invertido en inventario."
        actions={
          <button
            type="button"
            onClick={() => setReloadToken((token) => token + 1)}
            className={`h-11 px-4 text-sm ${BTN_GHOST}`}
          >
            <RefreshCw className="h-4 w-4" /> Actualizar
          </button>
        }
      />

      <div className="rounded-[16px] border border-slate-200/80 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={
                preset === key
                  ? "h-9 rounded-full bg-secondary px-4 text-xs font-semibold tracking-wide text-secondary-content"
                  : "h-9 rounded-full border border-secondary/10 px-4 text-xs font-medium text-secondary/70 transition-colors hover:bg-secondary/[0.05] dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
              }
            >
              {PRESET_LABELS[key]}
            </button>
          ))}
        </div>

        {preset === "personalizado" ? (
          <div className="mt-3 flex flex-wrap items-end gap-3">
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
            {customIncomplete ? (
              <p className="pb-2 text-xs text-slate-400">
                Completá desde y hasta para aplicar el filtro.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : error || !report ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-5">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {error ?? "No se pudo cargar el reporte."}
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <ReportCard
              title="Ganancia"
              description="Ventas netas menos costo de lo vendido"
              value={formatMoneyUSD(report.grossProfitUSD)}
              bsValue={formatBsEquivalent(report.grossProfitUSD, rateBcv)}
              sub={`Ventas netas ${formatMoneyUSD(report.netSalesUSD)} · margen ${report.grossMarginPct.toFixed(1)}% · ${report.salesCount} venta${report.salesCount === 1 ? "" : "s"}`}
              icon={TrendingUp}
              tone="profit"
            />
            <ReportCard
              title="Proveedor · lo vendido"
              description="Costo de la mercancía que ya salió"
              value={formatMoneyUSD(report.cogsUSD)}
              bsValue={formatBsEquivalent(report.cogsUSD, rateBcv)}
              sub="Inversión recuperada con las ventas del período"
              icon={Truck}
              tone="supplier"
            />
            <ReportCard
              title="Proveedor · inventario"
              description="Costo del stock que sigue sin vender"
              value={formatMoneyUSD(report.inventoryCostUSD)}
              bsValue={formatBsEquivalent(report.inventoryCostUSD, rateBcv)}
              sub="Inversión que todavía está en el inventario"
              icon={Package}
              tone="inventory"
              badge="Hoy"
            />
            <ReportCard
              title="Por pagar a proveedores"
              description="Saldo pendiente real con proveedores"
              value={formatMoneyUSD(report.suppliersPayableUSD)}
              bsValue={formatBsEquivalent(report.suppliersPayableUSD, rateBcv)}
              sub="Lo que falta pagar a proveedores"
              icon={Banknote}
              tone="payable"
              badge="Hoy"
            />
          </div>

          <div className={`rounded-xl overflow-hidden ${CARD}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 px-5 py-4">
              <div>
                <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                  Productos vendidos
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Unidades netas, ingresos, costo de proveedor y ganancia por
                  producto en el período.
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                {(report.soldProducts ?? []).length} producto
                {(report.soldProducts ?? []).length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium">
                      Producto
                    </th>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                      Vendidos
                    </th>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                      Ingresos
                    </th>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                      Proveedor
                    </th>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                      Ganancia
                    </th>
                    <th scope="col" className="px-3.5 py-2.5.5 font-medium text-right">
                      Margen
                    </th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {(report.soldProducts ?? []).map((row) => {
                    const bsRevenue = formatBsEquivalent(
                      row.revenueUSD,
                      rateBcv,
                    );
                    const bsCost = formatBsEquivalent(row.costUSD, rateBcv);
                    const bsProfit = formatBsEquivalent(
                      row.profitUSD,
                      rateBcv,
                    );
                    return (
                      <tr
                        key={`${row.productId ?? "name"}-${row.productName}`}
                        className={TABLE_ROW}
                      >
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-[#0f0a26] dark:text-slate-100">
                            {row.productName}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          <span className="block font-semibold">
                            {quantityLabel(row.quantitySold)}
                          </span>
                          {row.returnedQuantity > 0 ? (
                            <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                              {quantityLabel(row.returnedQuantity)} devuelto
                              {row.returnedQuantity === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          <span className="block font-semibold text-[#0f0a26] dark:text-slate-100">
                            {formatMoneyUSD(row.revenueUSD)}
                          </span>
                          {bsRevenue ? (
                            <span className="block text-[10px] text-slate-400">
                              ≈ {bsRevenue}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          <span className="block">
                            {formatMoneyUSD(row.costUSD)}
                          </span>
                          {bsCost ? (
                            <span className="block text-[10px] text-slate-400">
                              ≈ {bsCost}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums">
                          <span
                            className={`block font-semibold ${
                              row.profitUSD >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {formatMoneyUSD(row.profitUSD)}
                          </span>
                          {bsProfit ? (
                            <span className="block text-[10px] text-slate-400">
                              ≈ {bsProfit}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {row.marginPct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                  {(report.soldProducts ?? []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        No hay productos vendidos en este período.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <p className="rounded-xl border border-slate-200/80 bg-white/70 px-4 py-3 text-xs text-slate-500 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-400">
            <strong className="font-semibold text-slate-600 dark:text-slate-300">
              Cómo se lee:
            </strong>{" "}
            Ganancia y Proveedor · lo vendido usan las ventas del período
            (netas de devoluciones). Proveedor · inventario y Por pagar a
            proveedores son la foto de hoy. Los servicios sin costo no suman
            inversión en inventario.
          </p>
        </>
      )}
    </div>
  );
}
