"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Receipt,
  Search,
  Upload,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { SectionRow } from "@/shared/components/molecules/SectionCard";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import {
  BRASS_DOT,
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  GLASS,
  INPUT,
  LABEL_SM,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { SaleImportModal } from "@/features/sales/components/SaleImportModal";
import type { SalesReport, Sale, SaleStatus } from "@/features/sales/types/sale.type";
import {
  agingTotal,
  buildListParams,
  monthLabel,
  paymentStatusLabel,
} from "@/features/sales/lib/sales-list";
import { QueryStatsRow } from "@/shared/components/organisms/QueryBar/QueryBar";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

const PAYMENT_STATUS_OPTIONS = [
  { value: "", label: "Todos los estados" },
  { value: "UNPAID", label: "Impagas" },
  { value: "PARTIAL", label: "Parciales" },
  { value: "PAID", label: "Pagadas" },
] as const;

/** Sale-state tabs: the list shows active sales or, separately, voided ones. */
const DEFAULT_SALE_STATUS: SaleStatus = "COMPLETED";
const SALE_TABS: { value: SaleStatus; label: string }[] = [
  { value: "COMPLETED", label: "Ventas" },
  { value: "CANCELLED", label: "Anuladas" },
];

/** Pills del cobro, en el lenguaje de borde/tono de las demás listas. */
const PAYMENT_TONE: Record<string, string> = {
  PAID: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
  PARTIAL: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
  UNPAID: "bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400",
};

/**
 * Sales ledger (S6): list with filters plus the accrual-vs-collections report.
 * The sale detail (payments, cancellation and returns, S13) lives in its own
 * route (`/dashboard/ventas/[id]`).
 */
export default function SalesPage() {
  const router = useRouter();
  const { addToast } = useToastStore();
  const { openModal, closeModal } = useModalStore();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const [rows, setRows] = useState<Sale[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);

  const [q, setQ] = useState<string>("");
  const [status, setStatus] = useState<SaleStatus>(DEFAULT_SALE_STATUS);
  const [paymentStatus, setPaymentStatus] = useState<string>("");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");

  const [report, setReport] = useState<SalesReport | null>(null);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  const loadList = useCallback(
    async (
      targetPage = page,
      filters?: {
        q?: string;
        paymentStatus?: string;
        from?: string;
        to?: string;
        status?: SaleStatus;
      },
    ) => {
      const { data } = await apiClient.get<Paged<Sale>>(SaleEndpoints.list, {
        params: buildListParams({
          page: targetPage,
          ...(filters ?? { q, paymentStatus, from, to, status }),
        }),
      });
      setRows(data.list);
      setTotal(data.total);
    },
    [page, q, paymentStatus, from, to, status],
  );

  const bootstrap = useCallback(
    async (targetStatus: SaleStatus) => {
      setLoading(true);
      try {
        const salePage = await apiClient.get<Paged<Sale>>(SaleEndpoints.list, {
          params: buildListParams({ page: 1, status: targetStatus }),
        });
        setRows(salePage.data.list);
        setTotal(salePage.data.total);
      } catch {
        addToast({
          type: "error",
          title: "Ventas",
          message: "No se pudo cargar el listado de ventas.",
        });
      } finally {
        setLoading(false);
      }
    },
    [addToast],
  );

  useEffect(() => {
    void bootstrap(DEFAULT_SALE_STATUS);
  }, [bootstrap]);

  const loadReport = useCallback(async () => {
    const { data } = await apiClient.get<SalesReport>(SaleEndpoints.report);
    setReport(data);
  }, []);

  const handleSearch = () => {
    setPage(1);
    void loadList(1).catch(() => undefined);
  };

  const changeStatus = (next: SaleStatus) => {
    if (next === status) return;
    setStatus(next);
    setPage(1);
    void loadList(1, { q, paymentStatus, from, to, status: next }).catch(
      () => undefined,
    );
  };

  const changePage = (next: number) => {
    if (next < 1 || next > Math.max(1, Math.ceil(total / 10))) return;
    setPage(next);
    void loadList(next).catch(() => undefined);
  };

  const totalPages = Math.max(1, Math.ceil(total / 10));

  const agingSum = useMemo(
    () => (report ? agingTotal(report.aging) : 0),
    [report],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <span className="truncate max-w-[180px]">
              {activeWorkspace?.name ?? "Socius ERP"}
            </span>
            <span className={BRASS_DOT} aria-hidden />
            <span>Ventas</span>
            <span className={BRASS_DOT} aria-hidden />
            <span className="truncate">
              {PAYMENT_STATUS_OPTIONS.find((option) => option.value === paymentStatus)
                ?.label ?? "Todos los estados"}
            </span>
          </>
        }
        title="Ventas"
        meta={<>{total} en total</>}
        description="Cada cobro guarda su fecha y la tasa del día."
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                openModal(
                  <SaleImportModal
                    onClose={closeModal}
                    onSuccess={() => void loadList().catch(() => undefined)}
                  />,
                  { size: "lg" },
                )
              }
              className={`px-3 py-2 text-sm ${BTN_GHOST}`}
            >
              <Upload className="h-4 w-4" /> Importar
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !reportOpen;
                setReportOpen(next);
                if (next && !report) void loadReport().catch(() => undefined);
              }}
              className={`px-3 py-2 text-sm ${BTN_GHOST}`}
            >
              <Receipt className="h-4 w-4" />{" "}
              {reportOpen ? "Ocultar reporte" : "Ver reporte"}
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {SALE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={status === tab.value}
            onClick={() => changeStatus(tab.value)}
            className={
              status === tab.value
                ? "rounded-full bg-[#261a66] px-3.5 py-1.5 text-xs font-semibold text-[#e5e8ef] transition-colors"
                : "rounded-full border border-[#261a66]/15 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-[#261a66]/5 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-md border border-base-300 bg-base-100 p-3">
        <QueryStatsRow
          stats={[
            { value: rows.length, label: "en esta página" },
            { value: total, label: "en total" },
          ]}
        />
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Buscar</span>
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleSearch();
                }}
                placeholder="Nº de venta o cliente"
                className={`pl-9 pr-3 py-2 ${INPUT}`}
              />
            </div>
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Estado de cobro</span>
            <select
              value={paymentStatus}
              onChange={(event) => setPaymentStatus(event.target.value)}
              className={INPUT}
            >
              {PAYMENT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Desde</span>
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={INPUT}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Hasta</span>
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={INPUT}
            />
          </label>
          <button
            type="button"
            onClick={handleSearch}
            className={`px-4 py-2 text-sm ${CTA_BRASS}`}
          >
            Buscar
          </button>
        </div>
      </div>

      {reportOpen && report ? (
        <div className={`rounded-2xl overflow-hidden ${CARD}`}>
          <div className={CARD_HEADER}>
            <div>
              <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                Devengo vs cobro
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Lo facturado por mes contra lo cobrado por mes, y la deuda vencida.
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              reporte
            </span>
          </div>
          <div className="p-5">
            <div className="grid sm:grid-cols-4 gap-4 mb-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Facturado</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                  ${report.issued.totalUSD.toFixed(2)}
                </p>
                <p className="text-xs text-slate-400">{report.issued.count} venta(s)</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Por cobrar</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  ${agingSum.toFixed(2)}
                </p>
                <p className="text-xs text-slate-400">
                  {report.openItems.length} factura(s) abierta(s)
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Vencida 60+ días</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-red-600 dark:text-red-400">
                  ${report.aging.over60.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Corriente</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  ${report.aging.current.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                  Facturado (por emisión)
                </p>
                {report.accrualByMonth.map((row) => (
                  <SectionRow key={`a-${row.month}`} label={monthLabel(row.month)}>
                    <span className="text-sm font-mono tabular-nums">
                      ${row.totalUSD.toFixed(2)} · {row.count}
                    </span>
                  </SectionRow>
                ))}
                {report.accrualByMonth.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">Sin movimientos.</p>
                ) : null}
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                  Cobrado (por cobro)
                </p>
                {report.collectionsByMonth.map((row) => (
                  <SectionRow key={`c-${row.month}`} label={monthLabel(row.month)}>
                    <span className="text-sm font-mono tabular-nums">
                      ${row.totalUSD.toFixed(2)} · {row.count}
                    </span>
                  </SectionRow>
                ))}
                {report.collectionsByMonth.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">Sin cobros.</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Ventas
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {rows.length} en pantalla
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={TABLE_HEAD}>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Venta</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Fecha</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Cliente</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-right font-medium">Total USD</th>
                <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Cobro</th>
                <th scope="col" className="px-3.5 py-2.5.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((sale) => {
                const paymentLabel = paymentStatusLabel(sale.paymentStatus);
                return (
                  <tr key={sale.id} className={TABLE_ROW}>
                    <td className="px-3.5 py-2.5.5 font-mono text-xs tabular-nums font-medium text-[#0f0a26] dark:text-slate-100">
                      {sale.saleNumber}
                    </td>
                    <td className="px-3.5 py-2.5.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(sale.issueDate).toLocaleDateString("es-VE")}
                    </td>
                    <td className="px-3.5 py-2.5.5 text-[#0f0a26] dark:text-slate-100">
                      {sale.client?.name ?? "—"}
                    </td>
                    <td className="px-3.5 py-2.5.5 text-right font-mono tabular-nums font-medium text-[#0f0a26] dark:text-slate-100">
                      ${Number(sale.totalUSD).toFixed(2)}
                    </td>
                    <td className="px-3.5 py-2.5.5">
                      <span className="inline-flex items-center gap-1.5">
                        {sale.status === "CANCELLED" ? (
                          <span className="inline-flex rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            Anulada
                          </span>
                        ) : (
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${
                              PAYMENT_TONE[sale.paymentStatus] ?? PAYMENT_TONE.UNPAID
                            }`}
                          >
                            {paymentLabel.text}
                          </span>
                        )}
                        {sale.returns && sale.returns.length > 0 ? (
                          (() => {
                            const returnedUSD = sale.returns!.reduce(
                              (sum, ref) => sum + Number(ref.totalUSD),
                              0,
                            );
                            const full = returnedUSD >= Number(sale.totalUSD) - 0.01;
                            return (
                              <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                                {full ? "Devuelta" : "Devolución parcial"}
                              </span>
                            );
                          })()
                        ) : null}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5.5 text-right">
                      <button
                        type="button"
                        onClick={() => router.push(`/dashboard/ventas/${sale.id}`)}
                        className="rounded-lg border border-[#261a66]/15 px-2.5 py-1 text-xs font-medium text-[#261a66]/80 hover:bg-[#261a66]/[0.05] transition-colors dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                      >
                        Ver
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Sin ventas para esos filtros.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#150f2b]/12 px-4 py-2.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => changePage(page - 1)}
              className="rounded-lg border border-[#261a66]/15 p-1.5 text-[#261a66]/70 disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => changePage(page + 1)}
              className="rounded-lg border border-[#261a66]/15 p-1.5 text-[#261a66]/70 disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
