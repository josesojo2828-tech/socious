"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  LayoutGrid,
  Loader2,
  Package,
  Receipt,
  Search,
  Table2,
  Upload,
  User,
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
  INPUT,
  LABEL_SM,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { SaleImportModal } from "@/features/sales/components/SaleImportModal";
import type {
  SalesReport,
  Sale,
  SaleItem,
  SaleStatus,
} from "@/features/sales/types/sale.type";
import {
  agingTotal,
  buildListParams,
  monthLabel,
  paymentStatusLabel,
  saleNetTotalUSD,
  saleOutstandingUSD,
  salePaidUSD,
  saleReturnedUSD,
} from "@/features/sales/lib/sales-list";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import { ClientEndpoints } from "@/features/clients/services/clients.endpoints";
import { useCollectionMessage } from "@/features/settings/hooks/useCollectionMessage";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import { QueryStatsRow } from "@/shared/components/organisms/QueryBar/QueryBar";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

interface ProductOption {
  id: string;
  name: string;
  sku?: string;
}

interface ClientOption {
  id: string;
  name: string;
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

const BIG_TABLE_HEAD =
  "border-b border-base-300 bg-base-100/50 font-mono text-[12.5px] font-medium uppercase tracking-[0.07em] text-base-content/60";

function formatQuantity(value: string | number): string {
  const quantity = Number(value);
  if (!Number.isFinite(quantity)) return String(value);
  return quantity.toLocaleString("es-VE", { maximumFractionDigits: 2 });
}

function statusBadges(sale: Sale) {
  const paymentLabel = paymentStatusLabel(sale.paymentStatus);
  const returnedUSD = (sale.returns ?? []).reduce(
    (sum, ref) => sum + Number(ref.totalUSD),
    0,
  );
  const returnedFull =
    returnedUSD > 0 && returnedUSD >= Number(sale.totalUSD) - 0.01;

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
      {returnedUSD > 0 ? (
        <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
          {returnedFull ? "Devuelta" : "Devolución parcial"}
        </span>
      ) : null}
    </span>
  );
}

function ProductsCell({ items }: { items?: SaleItem[] }) {
  if (!items || items.length === 0) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="space-y-1">
      {items.slice(0, 2).map((item) => (
        <p
          key={item.id}
          className="max-w-[300px] truncate text-[14px] text-[#0f0a26] dark:text-slate-100"
          title={`${item.productName} · ${formatQuantity(item.quantity)}`}
        >
          {item.productName}{" "}
          <span className="text-xs text-slate-500 dark:text-slate-400">
            × {formatQuantity(item.quantity)}
          </span>
        </p>
      ))}
      {items.length > 2 ? (
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          +{items.length - 2} producto{items.length - 2 === 1 ? "" : "s"} más
        </p>
      ) : null}
    </div>
  );
}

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
  const { ready: collectionReady, copyMessage } = useCollectionMessage();
  const rateBcv = useBcvRate();

  const [rows, setRows] = useState<Sale[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);

  const [q, setQ] = useState<string>("");
  const [status, setStatus] = useState<SaleStatus>(DEFAULT_SALE_STATUS);
  const [paymentStatus, setPaymentStatus] = useState<string>("");
  const [productId, setProductId] = useState<string>("");
  const [clientId, setClientId] = useState<string>("");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [view, setView] = useState<"table" | "grid">("table");

  const [products, setProducts] = useState<ProductOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);

  const [report, setReport] = useState<SalesReport | null>(null);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const [productResponse, clientResponse] = await Promise.all([
        apiClient
          .get<Paged<ProductOption>>(ProductEndpoints.list, {
            params: { page: 1, limit: 100 },
          })
          .catch(() => null),
        apiClient
          .get<Paged<ClientOption>>(ClientEndpoints.list, {
            params: { page: 1, limit: 100 },
          })
          .catch(() => null),
      ]);

      if (cancelled) return;
      setProducts(productResponse?.data?.list ?? []);
      setClients(clientResponse?.data?.list ?? []);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const loadList = useCallback(
    async (
      targetPage = page,
      filters?: {
        q?: string;
        paymentStatus?: string;
        from?: string;
        to?: string;
        status?: SaleStatus;
        productId?: string;
        clientId?: string;
      },
    ) => {
      const { data } = await apiClient.get<Paged<Sale>>(SaleEndpoints.list, {
        params: buildListParams({
          page: targetPage,
          ...(filters ?? {
            q,
            paymentStatus,
            from,
            to,
            status,
            productId,
            clientId,
          }),
        }),
      });
      setRows(data.list);
      setTotal(data.total);
    },
    [page, q, paymentStatus, from, to, status, productId, clientId],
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

  const applyFilters = (
    overrides: Partial<{
      q: string;
      paymentStatus: string;
      from: string;
      to: string;
      status: SaleStatus;
      productId: string;
      clientId: string;
    }> = {},
  ) => {
    const next = {
      q,
      paymentStatus,
      from,
      to,
      status,
      productId,
      clientId,
      ...overrides,
    };
    setPage(1);
    void loadList(1, next).catch(() => undefined);
  };

  const handleSearch = () => {
    applyFilters();
  };

  const changeStatus = (next: SaleStatus) => {
    if (next === status) return;
    setStatus(next);
    applyFilters({ status: next });
  };

  const clearFilters = () => {
    setQ("");
    setPaymentStatus("");
    setProductId("");
    setClientId("");
    setFrom("");
    setTo("");
    applyFilters({
      q: "",
      paymentStatus: "",
      productId: "",
      clientId: "",
      from: "",
      to: "",
    });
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

  const handleCopyCollection = async (sale: Sale) => {
    if (!collectionReady) return;
    if (!sale.client?.name) {
      addToast({
        type: "warning",
        title: "Mensaje de cobro",
        message: "La venta no tiene cliente.",
      });
      return;
    }
    const outstandingUSD = saleOutstandingUSD(sale);
    if (outstandingUSD <= 0) return;

    const ok = await copyMessage(sale.client.name, outstandingUSD);
    addToast({
      type: ok ? "success" : "error",
      title: "Mensaje de cobro",
      message: ok
        ? "Mensaje copiado al portapapeles."
        : "No se pudo copiar el mensaje.",
    });
  };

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
        description="Cada venta guarda sus productos, su cliente, la fecha y la tasa del día."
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

      <div className="rounded-[16px] border border-slate-200/80 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60">
        <QueryStatsRow
          stats={[
            { value: rows.length, label: "en esta página" },
            { value: total, label: "en total" },
          ]}
        />
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Buscar</span>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleSearch();
                }}
                placeholder="Nº de venta, cliente o producto"
                className={`pl-9 pr-3 py-2 ${INPUT}`}
              />
            </div>
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Producto</span>
            <select
              value={productId}
              onChange={(event) => {
                const value = event.target.value;
                setProductId(value);
                applyFilters({ productId: value });
              }}
              className={`min-w-[190px] ${INPUT}`}
            >
              <option value="">Todos los productos</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                  {product.sku ? ` · ${product.sku}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Cliente</span>
            <select
              value={clientId}
              onChange={(event) => {
                const value = event.target.value;
                setClientId(value);
                applyFilters({ clientId: value });
              }}
              className={`min-w-[180px] ${INPUT}`}
            >
              <option value="">Todos los clientes</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Estado de cobro</span>
            <select
              value={paymentStatus}
              onChange={(event) => {
                const value = event.target.value;
                setPaymentStatus(value);
                applyFilters({ paymentStatus: value });
              }}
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
              onChange={(event) => {
                const value = event.target.value;
                setFrom(value);
                applyFilters({ from: value });
              }}
              className={INPUT}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_SM}>Hasta</span>
            <input
              type="date"
              value={to}
              onChange={(event) => {
                const value = event.target.value;
                setTo(value);
                applyFilters({ to: value });
              }}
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
          <button
            type="button"
            onClick={clearFilters}
            className={`px-4 py-2 text-sm ${BTN_GHOST}`}
          >
            Limpiar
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

      <div className="rounded-[22px] border border-slate-200/80 bg-white shadow-[0_18px_45px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/10">
          <div>
            <h2 className="font-semibold text-[18px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Ventas
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {rows.length} en pantalla · {total} en total
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-white/10 dark:bg-slate-950/40"
              role="group"
              aria-label="Vista de ventas"
            >
              <button
                type="button"
                aria-pressed={view === "table"}
                onClick={() => setView("table")}
                className={
                  view === "table"
                    ? "inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-content shadow-sm"
                    : "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-secondary dark:text-slate-300"
                }
              >
                <Table2 className="h-4 w-4" /> Tabla
              </button>
              <button
                type="button"
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
                className={
                  view === "grid"
                    ? "inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-content shadow-sm"
                    : "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-secondary dark:text-slate-300"
                }
              >
                <LayoutGrid className="h-4 w-4" /> Grid
              </button>
            </div>
          </div>
        </div>

        {view === "table" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className={BIG_TABLE_HEAD}>
                  <th scope="col" className="px-4 py-3.5 text-left font-medium">Venta</th>
                  <th scope="col" className="px-4 py-3.5 text-left font-medium">Fecha</th>
                  <th scope="col" className="px-4 py-3.5 text-left font-medium">Cliente</th>
                  <th scope="col" className="px-4 py-3.5 text-left font-medium">Productos</th>
                  <th scope="col" className="px-4 py-3.5 text-right font-medium">Pagado / Total</th>
                  <th scope="col" className="px-4 py-3.5 text-right font-medium">Estado</th>
                  <th scope="col" className="px-4 py-3.5 text-right font-medium">Mensaje</th>
                  <th scope="col" className="px-4 py-3.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((sale) => {
                  const returnedUSD = saleReturnedUSD(sale);
                  const netTotalUSD = saleNetTotalUSD(sale);
                  const paidUSD = salePaidUSD(sale);
                  const outstandingUSD = saleOutstandingUSD(sale);
                  const bsTotal = formatBsEquivalent(netTotalUSD, rateBcv);
                  const canCopy =
                    collectionReady &&
                    Boolean(sale.client) &&
                    outstandingUSD > 0;
                  return (
                    <tr
                      key={sale.id}
                      onClick={() => router.push(`/dashboard/ventas/${sale.id}`)}
                      className={`${TABLE_ROW} cursor-pointer`}
                    >
                      <td className="px-4 py-3.5 align-middle font-mono text-sm tabular-nums font-semibold text-[#0f0a26] dark:text-slate-100">
                        {sale.saleNumber}
                      </td>
                      <td className="px-4 py-3.5 align-middle font-mono text-sm tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(sale.issueDate).toLocaleDateString("es-VE")}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-[15px] text-[#0f0a26] dark:text-slate-100">
                        {sale.client ? (
                          <Link
                            href={`/dashboard/clientes/${sale.client.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className="inline-flex items-center gap-2 hover:text-secondary hover:underline"
                          >
                            <User className="h-4 w-4 shrink-0 text-slate-400" />
                            {sale.client.name}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-slate-400">
                            <User className="h-4 w-4 shrink-0" />
                            Sin cliente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <ProductsCell items={sale.items} />
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right font-mono text-[15px] tabular-nums font-semibold text-[#0f0a26] dark:text-slate-100">
                        <span className="block">
                          ${paidUSD.toFixed(2)} / ${netTotalUSD.toFixed(2)}
                        </span>
                        {bsTotal ? (
                          <span className="block text-[11px] font-normal text-slate-400">
                            ≈ {bsTotal}
                          </span>
                        ) : null}
                        {returnedUSD > 0 ? (
                          <span className="block text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            Devuelto -${returnedUSD.toFixed(2)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right">
                        {statusBadges(sale)}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right">
                        <button
                          type="button"
                          disabled={!canCopy}
                          title={
                            !sale.client
                              ? "La venta no tiene cliente"
                              : outstandingUSD <= 0
                                ? "Sin saldo pendiente"
                                : "Copiar mensaje de cobro"
                          }
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleCopyCollection(sale);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 px-2.5 py-1.5 text-xs font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                        >
                          <Copy className="h-3.5 w-3.5" /> Copiar
                        </button>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            router.push(`/dashboard/ventas/${sale.id}`);
                          }}
                          className="rounded-lg border border-[#261a66]/15 px-3 py-1.5 text-sm font-medium text-[#261a66]/80 hover:bg-[#261a66]/[0.05] transition-colors dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                        >
                          Ver
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-[15px] text-slate-500 dark:text-slate-400">
                      Sin ventas para esos filtros.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            {rows.length === 0 ? (
              <p className="py-10 text-center text-[15px] text-slate-500 dark:text-slate-400">
                Sin ventas para esos filtros.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {rows.map((sale) => {
                  const items = sale.items ?? [];
                  const returnedUSD = saleReturnedUSD(sale);
                  const netTotalUSD = saleNetTotalUSD(sale);
                  const paidUSD = salePaidUSD(sale);
                  const outstandingUSD = saleOutstandingUSD(sale);
                  const bsTotal = formatBsEquivalent(netTotalUSD, rateBcv);
                  const canCopy =
                    collectionReady &&
                    Boolean(sale.client) &&
                    outstandingUSD > 0;
                  return (
                    <div
                      key={sale.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => router.push(`/dashboard/ventas/${sale.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          router.push(`/dashboard/ventas/${sale.id}`);
                        }
                      }}
                      className="group flex min-w-0 cursor-pointer flex-col rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-[0_16px_36px_-28px_rgba(15,23,42,0.4)] transition-all hover:-translate-y-0.5 hover:border-secondary/25 hover:shadow-[0_20px_40px_-26px_rgba(38,26,102,0.35)] dark:border-white/10 dark:bg-slate-900/70"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-sm font-semibold text-[#0f0a26] dark:text-slate-100">
                            {sale.saleNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {new Date(sale.issueDate).toLocaleDateString("es-VE")}
                          </p>
                        </div>
                        {statusBadges(sale)}
                      </div>

                      <div className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <User className="h-4 w-4 shrink-0 text-slate-400" />
                        {sale.client ? (
                          <Link
                            href={`/dashboard/clientes/${sale.client.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className="truncate hover:text-secondary hover:underline"
                          >
                            {sale.client.name}
                          </Link>
                        ) : (
                          <span className="truncate">Sin cliente</span>
                        )}
                      </div>

                      <div className="mt-3 flex-1 rounded-xl bg-slate-50/80 p-3 dark:bg-slate-950/30">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                          <Package className="h-3.5 w-3.5" /> Productos
                        </p>
                        {items.length === 0 ? (
                          <p className="mt-2 text-sm text-slate-400">Sin productos</p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {items.slice(0, 3).map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-3 text-sm"
                              >
                                <span className="truncate text-[#0f0a26] dark:text-slate-100">
                                  {item.productName}
                                </span>
                                <span className="shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                  × {formatQuantity(item.quantity)}
                                </span>
                              </li>
                            ))}
                            {items.length > 3 ? (
                              <li className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                +{items.length - 3} producto{items.length - 3 === 1 ? "" : "s"} más
                              </li>
                            ) : null}
                          </ul>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/10">
                        <div className="min-w-0">
                          <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                            Pagado / Total
                          </span>
                          <span className="block font-mono text-lg font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                            ${paidUSD.toFixed(2)} / ${netTotalUSD.toFixed(2)}
                          </span>
                          {bsTotal ? (
                            <span className="block text-[10px] text-slate-400">
                              ≈ {bsTotal}
                            </span>
                          ) : null}
                          {returnedUSD > 0 ? (
                            <span className="block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              Devuelto -${returnedUSD.toFixed(2)}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canCopy}
                            title={
                              !sale.client
                                ? "La venta no tiene cliente"
                                : outstandingUSD <= 0
                                  ? "Sin saldo pendiente"
                                  : "Copiar mensaje de cobro"
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleCopyCollection(sale);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copiar
                          </button>
                          <span className="text-xs font-semibold text-secondary transition-transform group-hover:translate-x-0.5 dark:text-slate-200">
                            Ver →
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => changePage(page - 1)}
              className="rounded-lg border border-[#261a66]/15 p-2 text-[#261a66]/70 disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => changePage(page + 1)}
              className="rounded-lg border border-[#261a66]/15 p-2 text-[#261a66]/70 disabled:opacity-40 transition-colors dark:border-white/15 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
