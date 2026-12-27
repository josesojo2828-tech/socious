"use client";

import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  ChartLine,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Settings2,
  ShoppingCart,
  Users,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { OrderEndpoints } from "@/features/orders/services/orders.endpoints";
import { PurchaseEndpoints } from "@/features/purchases/services/purchases.endpoints";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import { periodPresetRange } from "@/features/finanzas/lib/period-range";
import type { TenantSettings } from "@/features/settings/types/tenant-settings.type";
import { StudioEndpoints } from "@/features/studio/services/studio.endpoints";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import {
  buildStudioHeat,
  buildWeekHeat,
  dayEndIso,
  dayStartIso,
  isoDaysAgo,
  localDayKey,
  percentDelta,
  usd,
  type StudioWeekHeat,
  type WeekHeat,
} from "../lib/home-metrics";

/**
 * Panel del dashboard con datos reales (nada de pronósticos): KPIs del día,
 * saldo por cobrar, pedidos y el mapa de calor de ventas por día.
 */

interface PurchasesReportSlice {
  aging: {
    current: number;
    days1_30: number;
    days31_60: number;
    over60: number;
  };
  accrualByMonth: { month: string; totalUSD: number; count: number }[];
  openItems: {
    id: string;
    purchaseNumber: string;
    issueDate: string;
    totalUSD: number;
    daysOverdue: number;
    supplier: { id: string; name: string } | null;
  }[];
}

interface SalesReportSlice {
  issued: { count: number; totalUSD: number };
  collectionsByMonth: { month: string; totalUSD: number; count: number }[];
  recentCollections: {
    id: string;
    saleId: string;
    saleNumber: string;
    clientName: string | null;
    amountUSD: number;
    paymentMethod: string | null;
    paidAt: string;
  }[];
  aging: {
    current: number;
    days1_30: number;
    days31_60: number;
    over60: number;
  };
  openItems: {
    id: string;
    saleNumber: string;
    issueDate: string;
    totalUSD: number;
    daysOverdue: number;
    client: { id: string; name: string } | null;
  }[];
}

interface FinanceReportSlice {
  salesCount: number;
  netSalesUSD: number;
  grossProfitUSD: number;
  grossMarginPct: number;
  inventoryCostUSD: number;
}

interface PagedCount {
  total: number;
}

interface LowStockProduct {
  id: string;
  name: string;
  sku: string;
  stock: string | number;
  minStock: string | number;
  unit: string;
}

interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  totalUSD: string | number;
  status: "PENDING" | "CONFIRMED" | "PREPARING" | "DELIVERED" | "CANCELLED";
  createdAt: string;
}

interface SaleRow {
  id: string;
  issueDate: string;
}

/** Subset of `GET /api/studio/appointments` the heat grid needs. */
interface AppointmentHeatRow {
  startAt: string;
  status?: string;
}

const EMPTY_SALES_REPORT: SalesReportSlice = {
  issued: { count: 0, totalUSD: 0 },
  collectionsByMonth: [],
  recentCollections: [],
  aging: { current: 0, days1_30: 0, days31_60: 0, over60: 0 },
  openItems: [],
};

const EMPTY_PURCHASES_REPORT: PurchasesReportSlice = {
  aging: { current: 0, days1_30: 0, days31_60: 0, over60: 0 },
  accrualByMonth: [],
  openItems: [],
};

const ORDER_STATUS: Record<OrderRow["status"], { label: string; className: string }> = {
  PENDING: {
    label: "Pendiente",
    className: "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:text-amber-300",
  },
  CONFIRMED: {
    label: "Confirmado",
    className: "bg-sky-500/10 text-sky-700 border-sky-500/25 dark:text-sky-300",
  },
  PREPARING: {
    label: "Preparando",
    className: "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:text-indigo-300",
  },
  DELIVERED: {
    label: "Entregado",
    className: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "bg-slate-500/10 text-slate-500 border-slate-500/25 dark:text-slate-400",
  },
};

/** Acento semántico del dinero: verde entra, rojo sale. */
const ACCENT = {
  in: {
    bar: "bg-[#128454]",
    border: "border-[#128454]/30",
    value: "text-[#128454] dark:text-emerald-400",
  },
  out: {
    bar: "bg-[#c63749]",
    border: "border-[#c63749]/30",
    value: "text-[#c63749] dark:text-rose-400",
  },
} as const;

function CardHeader({
  title,
  note,
  action,
}: {
  title: string;
  note: string;
  action?: ReactNode;
}) {
  return (
    <div className="px-5 py-3.5 border-b border-[#150f2b]/12 flex items-baseline justify-between gap-3">
      <h2 className="font-semibold text-[15px] tracking-tight text-[#150f2b] dark:text-slate-100">
        {title}
      </h2>
      <div className="flex items-center gap-2.5">
        <span className="font-mono text-[10px] text-[#150f2b]/65 dark:text-slate-400 uppercase tracking-[0.14em]">
          {note}
        </span>
        {action}
      </div>
    </div>
  );
}

/** Atajos del panel: las cuatro pantallas de trabajo diario. */
const SHORTCUTS = [
  { href: "/dashboard/compras", label: "Compras", icon: ShoppingCart },
  { href: "/dashboard/pos", label: "Punto de venta", icon: Calculator },
  { href: "/dashboard/clientes", label: "Clientes", icon: Users },
  { href: "/dashboard/configuracion", label: "Configuración", icon: Settings2 },
] as const;

export default function HomeDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const [todayUSD, setTodayUSD] = useState(0);
  const [deltaPct, setDeltaPct] = useState<number | null>(null);
  const [arTotalUSD, setArTotalUSD] = useState(0);
  const [openItems, setOpenItems] = useState<SalesReportSlice["openItems"]>([]);
  const [pendingOrders, setPendingOrders] = useState(0);
  const [recentOrders, setRecentOrders] = useState<OrderRow[]>([]);
  const [apItems, setApItems] = useState<PurchasesReportSlice["openItems"]>(
    [],
  );
  const [apTotalUSD, setApTotalUSD] = useState(0);
  const [pendingPurchasesCount, setPendingPurchasesCount] = useState(0);
  const [monthPurchasesUSD, setMonthPurchasesUSD] = useState(0);
  const [monthPurchasesCount, setMonthPurchasesCount] = useState(0);
  const [monthProfitUSD, setMonthProfitUSD] = useState(0);
  const [monthMarginPct, setMonthMarginPct] = useState(0);
  const [monthSalesNetUSD, setMonthSalesNetUSD] = useState(0);
  const [monthSalesCount, setMonthSalesCount] = useState(0);
  const [debtClientsCount, setDebtClientsCount] = useState(0);
  const [todayAppointmentsCount, setTodayAppointmentsCount] = useState(0);
  const [recentCollections, setRecentCollections] = useState<
    SalesReportSlice["recentCollections"]
  >([]);
  const [lowStockItems, setLowStockItems] = useState<LowStockProduct[]>([]);
  const [heat, setHeat] = useState<WeekHeat | null>(null);
  const [studioHeat, setStudioHeat] = useState<StudioWeekHeat | null>(null);
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [salesView, setSalesView] = useState<"grid" | "line">("grid");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("socius-dashboard-sales-view");
      if (saved === "line" || saved === "grid") setSalesView(saved);
    } catch {
      // localStorage can be unavailable in private mode: keep the grid.
    }
  }, []);

  const changeSalesView = (next: "grid" | "line") => {
    setSalesView(next);
    try {
      window.localStorage.setItem("socius-dashboard-sales-view", next);
    } catch {
      // Ignore storage failures; the view still changes for this session.
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = localDayKey(new Date());
      const yesterday = isoDaysAgo(1);
      const monthKey = today.slice(0, 7);
      const monthRange = periodPresetRange("mes-actual") ?? {
        from: today,
        to: today,
      };
      // Whole local days: a bare date on both edges only matches midnight.
      const todayRange = `from=${dayStartIso(today)}&to=${dayEndIso(today)}`;
      const yesterdayRange = `from=${dayStartIso(yesterday)}&to=${dayEndIso(yesterday)}`;

      // The plan decides which widgets exist: Básico has no ORDERS tray and
      // only STUDIO paints the agenda half of the heat grid.
      const tenantSettings = await getTenantSettings().catch(() => null);
      const planModules = tenantSettings?.planModules ?? [];
      const hasOrders = planModules.includes("ORDERS");
      const hasAgenda = planModules.includes("AGENDA");

      const [
        todayReport,
        yesterdayReport,
        arReport,
        apReport,
        pendingRes,
        ordersRes,
        pendingPurchasesRes,
        financeMonthRes,
        lowStockRes,
      ] = await Promise.all([
        apiClient
          .get<SalesReportSlice>(
            `${SaleEndpoints.report}?${todayRange}`,
          )
          .then((r) => r.data)
          .catch(() => EMPTY_SALES_REPORT),
        apiClient
          .get<SalesReportSlice>(
            `${SaleEndpoints.report}?${yesterdayRange}`,
          )
          .then((r) => r.data)
          .catch(() => EMPTY_SALES_REPORT),
        apiClient
          .get<SalesReportSlice>(SaleEndpoints.report)
          .then((r) => r.data)
          .catch(() => EMPTY_SALES_REPORT),
        apiClient
          .get<PurchasesReportSlice>(PurchaseEndpoints.report)
          .then((r) => r.data)
          .catch(() => EMPTY_PURCHASES_REPORT),
        hasOrders
          ? apiClient
              .get<{ total: number }>(OrderEndpoints.list, {
                params: { status: "PENDING", limit: 1 },
              })
              .then((r) => r.data)
          : Promise.resolve({ total: 0 }),
        hasOrders
          ? apiClient
              .get<{ list: OrderRow[] }>(OrderEndpoints.list, {
                params: { limit: 5 },
              })
              .then((r) => r.data)
          : Promise.resolve({ list: [] as OrderRow[] }),
        apiClient
          .get<PagedCount>(PurchaseEndpoints.list, {
            params: { status: "PENDING", limit: 1 },
          })
          .then((r) => r.data)
          .catch(() => ({ total: 0 })),
        apiClient
          .get<FinanceReportSlice>("/api/reports/finance", {
            params: { from: monthRange.from, to: monthRange.to },
          })
          .then((r) => r.data)
          .catch(() => null),
        apiClient
          .get<{ list: LowStockProduct[]; total: number }>(ProductEndpoints.list, {
            params: { lowStock: true, limit: 5 },
          })
          .then((r) => r.data)
          .catch(() => ({ list: [] as LowStockProduct[], total: 0 })),
      ]);

      // Heat: hasta500 ventas de las últimas4 semanas (5 páginas de100).
      const from = isoDaysAgo(27);
      const firstPage = await apiClient
        .get<{ list: SaleRow[]; totalPages: number }>(SaleEndpoints.list, {
          params: { from, limit: 100, page: 1 },
        })
        .then((r) => r.data)
        .catch(() => ({ list: [] as SaleRow[], totalPages: 0 }));
      const extraPages = Math.min(Math.max(firstPage.totalPages - 1, 0), 4);
      const restPages =
        extraPages > 0
          ? await Promise.all(
              Array.from({ length: extraPages }, (_, i) =>
                apiClient
                  .get<{ list: SaleRow[] }>(SaleEndpoints.list, {
                    params: { from, limit: 100, page: i + 2 },
                  })
                  .then((r) => r.data),
              ),
            )
          : [];
      const saleRows: SaleRow[] = [
        ...firstPage.list,
        ...restPages.flatMap((page) => page.list),
      ];

      // Agendas: the STUDIO heat needs the appointment counts of the same
      // four weeks. A failed read degrades to a sales-only grid.
      if (hasAgenda) {
        const agendaRaw = await apiClient
          .get<AppointmentHeatRow[]>(StudioEndpoints.appointments, {
            params: { from: dayStartIso(from), to: dayEndIso(today) },
          })
          .then((r) => (Array.isArray(r.data) ? r.data : []))
          .catch(() => [] as AppointmentHeatRow[]);
        const agendaRows = agendaRaw.map((row) => ({
          issueDate: row.startAt,
        }));
        setTodayAppointmentsCount(
          agendaRaw.filter(
            (row) =>
              row.status !== "CANCELED" &&
              localDayKey(new Date(row.startAt)) === today,
          ).length,
        );
        setStudioHeat(buildStudioHeat(saleRows, agendaRows, 4));
      } else {
        setStudioHeat(null);
        setTodayAppointmentsCount(0);
      }

      const aging = arReport.aging;
      setTodayCount(todayReport.issued.count);
      setTodayUSD(todayReport.issued.totalUSD);
      setDeltaPct(
        percentDelta(todayReport.issued.totalUSD, yesterdayReport.issued.totalUSD),
      );
      setArTotalUSD(
        aging.current + aging.days1_30 + aging.days31_60 + aging.over60,
      );
      setOpenItems(
        [...arReport.openItems].sort(
          (a, b) =>
            new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime(),
        ),
      );
      setApItems(
        [...apReport.openItems].sort(
          (a, b) =>
            new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime(),
        ),
      );
      const apAging = apReport.aging;
      setApTotalUSD(
        apAging.current + apAging.days1_30 + apAging.days31_60 + apAging.over60,
      );
      setPendingOrders(pendingRes.total);
      setRecentOrders(ordersRes.list ?? []);

      const monthPurchases = (apReport.accrualByMonth ?? []).find(
        (row) => row.month === monthKey,
      );
      setPendingPurchasesCount(Number(pendingPurchasesRes.total ?? 0));
      setMonthPurchasesUSD(Number(monthPurchases?.totalUSD ?? 0));
      setMonthPurchasesCount(Number(monthPurchases?.count ?? 0));

      setMonthProfitUSD(Number(financeMonthRes?.grossProfitUSD ?? 0));
      setMonthMarginPct(Number(financeMonthRes?.grossMarginPct ?? 0));
      setMonthSalesNetUSD(Number(financeMonthRes?.netSalesUSD ?? 0));
      setMonthSalesCount(Number(financeMonthRes?.salesCount ?? 0));
      setRecentCollections(todayReport.recentCollections ?? []);
      setLowStockItems(lowStockRes.list ?? []);
      setDebtClientsCount(
        new Set(
          arReport.openItems
            .map((item) => item.client?.id)
            .filter((id): id is string => Boolean(id)),
        ).size,
      );

      setHeat(buildWeekHeat(saleRows, 4));
      setSettings(tenantSettings);
    } catch {
      setError("No se pudieron cargar los datos del panel.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-center">
        <AlertCircle className="h-8 w-8 text-red-400" />
        <p className="text-sm text-slate-500">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white dark:border-slate-600 dark:text-slate-300"
        >
          <RefreshCw className="h-4 w-4" /> Reintentar
        </button>
      </div>
    );
  }

  // Básico has no ORDERS module: its dashboard never shows the tray nor the
  // "Pedidos pendientes" KPI. AGENDA is a STUDIO-plan module; the agenda card
  // is not fetched or rendered without it.
  const planModules = settings?.planModules ?? [];
  const hasOrders = planModules.includes("ORDERS");
  const hasAgenda = planModules.includes("AGENDA");

  type KpiCard = {
    label: string;
    value: string;
    sub: string;
    deltaPct?: number | null;
    /**
     * Hero card: painted with the structural indigo like `.sales` in the
     * reference design. Exactly ONE card per screen carries it — emphasis by
     * exception, not by repetition.
     */
    hero?: boolean;
    /**
     * Money direction: `in` paints the receivable card green (cash coming in)
     * and `out` paints the payable card rose (cash going out). The colour is
     * the whole signal — the card keeps the neutral surface.
     */
    accent?: "in" | "out";
  };

  const primaryKpis: KpiCard[] = [
    {
      label: "Ventas hoy",
      value: usd(todayUSD),
      sub: `${todayCount} venta${todayCount === 1 ? "" : "s"} · vs ayer`,
      deltaPct,
      hero: true,
    },
    {
      label: "Cuentas por cobrar",
      value: usd(arTotalUSD),
      sub: `${openItems.length} factura${openItems.length === 1 ? "" : "s"} abierta${openItems.length === 1 ? "" : "s"}`,
      accent: "in",
    },
    {
      label: "Cuentas por pagar",
      value: usd(apTotalUSD),
      sub: `${apItems.length} factura${apItems.length === 1 ? "" : "s"} pendiente${apItems.length === 1 ? "" : "s"}`,
      accent: "out",
    },
    ...(hasOrders
      ? [
          {
            label: "Pedidos pendientes",
            value: String(pendingOrders),
            sub: "En la bandeja",
          },
        ]
      : []),
    {
      label: "Compras por recibir",
      value: String(pendingPurchasesCount),
      sub: `Compras este mes: ${usd(monthPurchasesUSD)} · ${monthPurchasesCount}`,
    },
    {
      label: "Ganancia del mes",
      value: usd(monthProfitUSD),
      sub: `Ventas netas ${usd(monthSalesNetUSD)} · margen ${monthMarginPct.toFixed(1)}%`,
      accent: "in",
    },
  ];

  const secondaryKpis: KpiCard[] = [
    {
      label: "Ventas del mes",
      value: usd(monthSalesNetUSD),
      sub: `${monthSalesCount} venta${monthSalesCount === 1 ? "" : "s"} neta${monthSalesCount === 1 ? "" : "s"}`,
    },
    {
      label: "Clientes con deuda",
      value: String(debtClientsCount),
      sub: `${openItems.length} factura${openItems.length === 1 ? "" : "s"} abierta${openItems.length === 1 ? "" : "s"}`,
    },
    ...(hasAgenda
      ? [
          {
            label: "Citas de hoy",
            value: String(todayAppointmentsCount),
            sub: "En la agenda de hoy",
          },
        ]
      : []),
  ];

  const arTop = openItems.slice(0, 5);
  const apTop = apItems.slice(0, 5);
  const salesCells = studioHeat ? studioHeat.sales : (heat?.cells ?? []);
  const salesSeries = salesCells.flatMap((row) =>
    row.filter((value): value is number => value !== null),
  );
  const salesWeekLabels = studioHeat
    ? studioHeat.labels
    : (heat?.labels ?? []);

  const renderKpiCard = (kpi: KpiCard) => {
    const showDelta = kpi.deltaPct !== null && kpi.deltaPct !== undefined;
    const up = (kpi.deltaPct ?? 0) >= 0;
    const accent = kpi.accent ? ACCENT[kpi.accent] : null;
    return (
      <div
        key={kpi.label}
        className={
          kpi.hero
            ? "rounded-xl border border-transparent bg-secondary p-5 text-secondary-content"
            : accent
              ? `relative overflow-hidden rounded-xl bg-white dark:bg-slate-900 border ${accent.border} shadow-[0_1px_2px_rgba(27,29,33,0.05)] p-5`
              : "rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] p-5"
        }
      >
        {accent ? (
          <span
            aria-hidden
            className={`absolute inset-y-0 left-0 w-[3px] ${accent.bar}`}
          />
        ) : null}
        <p
          className={
            kpi.hero
              ? "font-mono text-[10px] tracking-[0.18em] uppercase text-secondary-content/70"
              : "font-mono text-[10px] tracking-[0.18em] uppercase text-[#150f2b]/65 dark:text-slate-400"
          }
        >
          {kpi.label}
        </p>
        <div className="mt-4 flex items-end justify-between gap-2">
          <span
            className={
              kpi.hero
                ? "font-mono text-[28px] sm:text-[34px] leading-none font-semibold tnum text-secondary-content"
                : accent
                  ? `font-mono text-[28px] sm:text-[34px] leading-none font-semibold tnum ${accent.value}`
                  : "font-mono text-[28px] sm:text-[32px] leading-none font-medium tnum text-[#150f2b] dark:text-slate-50"
            }
          >
            {kpi.value}
          </span>
          {showDelta ? (
            <span
              className={`font-mono text-[12px] tnum mb-1 flex items-center gap-0.5 ${
                kpi.hero
                  ? up
                    ? "text-emerald-300"
                    : "text-rose-300"
                  : up
                    ? "text-[#128454]"
                    : "text-[#c63749]"
              }`}
            >
              {up ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {up ? "+" : ""}
              {kpi.deltaPct!.toFixed(1)}%
            </span>
          ) : null}
        </div>
        <p
          className={
            kpi.hero
              ? "mt-2 text-xs text-secondary-content/75"
              : "mt-2 text-xs text-[#150f2b]/55 dark:text-slate-400"
          }
        >
          {kpi.sub}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <>
            DATOS EN VIVO · SOCIUS ERP
            <span className="mx-2 opacity-40">·</span>
            {new Date().toLocaleDateString("es-VE", {
              weekday: "long",
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </>
        }
        title="Dashboard"
        actions={
          <nav
            aria-label="Accesos directos"
            className="flex flex-wrap items-center gap-1.5"
          >
            {SHORTCUTS.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="group inline-flex items-center gap-1.5 rounded-md border border-base-300 bg-base-100 px-2.5 py-1.5 text-[13px] font-medium text-base-content transition-colors hover:border-secondary hover:bg-secondary hover:text-secondary-content focus-visible:outline-2 focus-visible:outline-secondary focus-visible:-outline-offset-2"
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0 text-primary transition-colors group-hover:text-secondary-content"
                  strokeWidth={1.9}
                />
                <span className="underline-offset-4 group-hover:underline">
                  {label}
                </span>
                <ArrowUpRight
                  className="h-3 w-3 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
                  aria-hidden
                />
              </Link>
            ))}
          </nav>
        }
      />

      {/* KPIs: grilla de cuatro columnas desde `xl`. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {primaryKpis.map(renderKpiCard)}
        {secondaryKpis.map(renderKpiCard)}
      </div>

      {/* Cuerpo: heat + tablas, cada uno en su card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 space-y-6">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
            <CardHeader
              title={studioHeat ? "Ventas y agenda por día" : "Ventas por día"}
              note="últimas 4 semanas"
              action={
                <div
                  className="flex items-center gap-0.5 rounded-lg border border-[#150f2b]/12 p-0.5 dark:border-white/10"
                  role="group"
                  aria-label="Cambiar visualización de ventas"
                >
                  <button
                    type="button"
                    onClick={() => changeSalesView("grid")}
                    aria-label="Ver en cuadritos"
                    aria-pressed={salesView === "grid"}
                    title="Cuadritos"
                    className={`rounded-md p-1.5 transition-colors ${
                      salesView === "grid"
                        ? "bg-[#261a66] text-[#e5e8ef]"
                        : "text-[#150f2b]/55 hover:bg-[#150f2b]/5 dark:text-slate-400 dark:hover:bg-white/5"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeSalesView("line")}
                    aria-label="Ver gráfico lineal"
                    aria-pressed={salesView === "line"}
                    title="Gráfico lineal"
                    className={`rounded-md p-1.5 transition-colors ${
                      salesView === "line"
                        ? "bg-[#261a66] text-[#e5e8ef]"
                        : "text-[#150f2b]/55 hover:bg-[#150f2b]/5 dark:text-slate-400 dark:hover:bg-white/5"
                    }`}
                  >
                    <ChartLine className="h-3.5 w-3.5" />
                  </button>
                </div>
              }
            />
            <div className="p-5">
              {salesView === "line" ? (
                salesSeries.length > 0 ? (
                  <SalesLineChart
                    values={salesSeries}
                    weekLabels={salesWeekLabels}
                  />
                ) : (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    Sin datos de ventas.
                  </p>
                )
              ) : studioHeat ? (
                <DualHeatGrid heat={studioHeat} />
              ) : heat ? (
                <>
                  <div className="overflow-x-auto">
                    <div className="min-w-[420px]">
                      <div
                        className="grid gap-1"
                        style={{
                          gridTemplateColumns: "64px repeat(7, minmax(0,1fr))",
                        }}
                      >
                        <span />
                        {heat.weekdays.map((day) => (
                          <span
                            key={day}
                            className="text-center font-mono text-[10px] text-[#150f2b]/55 dark:text-slate-400 pb-1"
                          >
                            {day}
                          </span>
                        ))}
                        {heat.cells.map((row, weekIdx) => (
                          <Fragment key={heat.labels[weekIdx]}>
                            <span className="flex items-center justify-end pr-2 font-mono text-[10px] text-[#150f2b]/55 dark:text-slate-400">
                              {heat.labels[weekIdx]}
                            </span>
                            {row.map((count, dayIdx) => {
                              if (count === null) {
                                return (
                                  <div
                                    key={dayIdx}
                                    className="h-9 rounded-[3px] border border-dashed border-[#150f2b]/10 dark:border-white/10"
                                  />
                                );
                              }
                              const ratio = count / heat.max;
                              const opacity =
                                count === 0 ? 0.04 : 0.18 + ratio * 0.74;
                              return (
                                <div
                                  key={dayIdx}
                                  title={`${count} venta${count === 1 ? "" : "s"}`}
                                  className="h-9 rounded-[3px] flex items-center justify-center font-mono text-[11px] tnum"
                                  style={{
                                    backgroundColor: `rgba(79,70,229,${opacity})`,
                                    color:
                                      count > 0 && ratio > 0.55
                                        ? "rgba(255,255,255,0.95)"
                                        : "rgba(27,29,33,0.55)",
                                  }}
                                >
                                  {count}
                                </div>
                              );
                            })}
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#150f2b]/12 dark:border-white/10 flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#150f2b]/65 dark:text-slate-400">
                      Ventas
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[#150f2b]/65 dark:text-slate-400">
                        0
                      </span>
                      <div className="flex">
                        {[0.08, 0.25, 0.45, 0.68, 0.9].map((opacity) => (
                          <div
                            key={opacity}
                            className="w-6 h-3"
                            style={{
                              backgroundColor: `rgba(79,70,229,${opacity})`,
                            }}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-[10px] text-[#150f2b]/65 dark:text-slate-400">
                        {heat.max}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Sin datos de ventas.
                </p>
              )}
            </div>
          </div>
          {/* Cuentas por pagar — misma estructura que las demás tablas */}
          <section>
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
              <CardHeader
                title="Cuentas por pagar"
                note="proveedores · recientes"
              />
              {apTop.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[#150f2b]/55 dark:text-slate-400 text-center">
                  Sin deudas con proveedores.
                </p>
              ) : (
                <ul className="divide-y divide-[#150f2b]/12 dark:divide-white/10">
                  {apTop.map((item) => (
                    <li
                      key={item.id}
                      className="px-5 py-3 flex items-center gap-3"
                    >
                      <span className="font-mono text-[12px] tnum text-[#150f2b]/75 dark:text-slate-300 w-24 shrink-0">
                        {item.purchaseNumber}
                      </span>
                      <span className="flex-1 min-w-0 text-[13px] truncate text-[#150f2b] dark:text-slate-100">
                        {item.supplier?.name ?? "Sin proveedor"}
                      </span>
                      <span
                        className={`font-mono text-[11px] tnum ${
                          item.daysOverdue > 0
                            ? "text-[#c63749]"
                            : "text-[#150f2b]/55 dark:text-slate-400"
                        }`}
                      >
                        {item.daysOverdue > 0 ? `${item.daysOverdue}d` : "al día"}
                      </span>
                      <span className="font-mono text-[12px] tnum font-medium text-right w-20">
                        {usd(item.totalUSD)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Stock crítico — primeros 5 productos en mínimo/agotados */}
          <section>
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
              <CardHeader title="Stock crítico" note="primeros 5" />
              {lowStockItems.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[#150f2b]/55 dark:text-slate-400 text-center">
                  Ningún producto bajo el mínimo.
                </p>
              ) : (
                <ul className="divide-y divide-[#150f2b]/12 dark:divide-white/10">
                  {lowStockItems.slice(0, 5).map((product) => (
                    <li key={product.id} className="px-5 py-3 flex items-center gap-3">
                      <span className="flex-1 min-w-0 text-[13px] truncate text-[#150f2b] dark:text-slate-100">
                        {product.name}
                        <span className="ml-2 font-mono text-[10px] text-[#150f2b]/45 dark:text-slate-500">
                          {product.sku}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tnum text-[#150f2b]/55 dark:text-slate-400">
                        mín. {Number(product.minStock)} {product.unit}
                      </span>
                      <span
                        className={`font-mono text-[12px] tnum font-medium text-right w-24 ${
                          Number(product.stock) <= 0
                            ? "text-[#c63749]"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {Number(product.stock)} {product.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </section>

        <section className="xl:col-span-5 space-y-6">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
            <CardHeader title="Cuentas por cobrar" note="más recientes" />
            {arTop.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#150f2b]/55 dark:text-slate-400 text-center">
                Todo cobrado: no hay cuentas abiertas.
              </p>
            ) : (
              <ul className="divide-y divide-[#150f2b]/12 dark:divide-white/10">
                {arTop.map((item) => (
                  <li key={item.id} className="px-5 py-3 flex items-center gap-3">
                    <span className="font-mono text-[12px] tnum text-[#150f2b]/75 dark:text-slate-300 w-24 shrink-0">
                      {item.saleNumber}
                    </span>
                    <span className="flex-1 min-w-0 text-[13px] truncate text-[#150f2b] dark:text-slate-100">
                      {item.client?.name ?? "Sin cliente"}
                    </span>
                    <span
                      className={`font-mono text-[11px] tnum ${
                        item.daysOverdue > 0
                          ? "text-[#c63749]"
                          : "text-[#150f2b]/55 dark:text-slate-400"
                      }`}
                    >
                      {item.daysOverdue > 0 ? `${item.daysOverdue}d` : "al día"}
                    </span>
                    <span className="font-mono text-[12px] tnum font-medium text-right w-20 text-[#150f2b] dark:text-slate-100">
                      {usd(item.totalUSD)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Cobrado hoy — primeros 5 cobros del día */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
            <CardHeader title="Cobrado hoy" note="primeros 5" />
            {recentCollections.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#150f2b]/55 dark:text-slate-400 text-center">
                Sin cobros hoy.
              </p>
            ) : (
              <ul className="divide-y divide-[#150f2b]/12 dark:divide-white/10">
                {recentCollections.slice(0, 5).map((payment) => (
                  <li key={payment.id} className="px-5 py-3 flex items-center gap-3">
                    <span className="font-mono text-[12px] tnum text-[#150f2b]/75 dark:text-slate-300 w-24 shrink-0">
                      {payment.saleNumber}
                    </span>
                    <span className="flex-1 min-w-0 text-[13px] truncate text-[#150f2b] dark:text-slate-100">
                      {payment.clientName ?? "Sin cliente"}
                    </span>
                    <span className="font-mono text-[11px] tnum text-[#150f2b]/55 dark:text-slate-400">
                      {new Date(payment.paidAt).toLocaleTimeString("es-VE", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="font-mono text-[12px] tnum font-medium text-right w-20 text-[#128454] dark:text-emerald-400">
                      {usd(payment.amountUSD)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hasOrders ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#150f2b]/12 dark:border-white/10 shadow-[0_1px_2px_rgba(27,29,33,0.05)] overflow-hidden">
            <CardHeader title="Pedidos" note="recientes" />
            {recentOrders.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#150f2b]/55 dark:text-slate-400 text-center">
                Sin pedidos todavía.
              </p>
            ) : (
              <ul className="divide-y divide-[#150f2b]/12 dark:divide-white/10">
                {recentOrders.map((order) => {
                  const status =
                    ORDER_STATUS[order.status] ?? ORDER_STATUS.PENDING;
                  return (
                    <li
                      key={order.id}
                      className="px-5 py-3 flex items-center gap-3"
                    >
                      <span className="font-mono text-[12px] tnum text-[#150f2b]/75 dark:text-slate-300 w-24 shrink-0">
                        {order.orderNumber}
                      </span>
                      <span className="flex-1 min-w-0 text-[13px] truncate text-[#150f2b] dark:text-slate-100">
                        {order.customerName}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${status.className}`}
                      >
                        {status.label}
                      </span>
                      <span className="font-mono text-[12px] tnum font-medium text-right w-20 text-[#150f2b] dark:text-slate-100">
                        {usd(Number(order.totalUSD))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

/**
 * STUDIO heat: one grid, two series. A day with sales only is blue; agenda
 * only is violet; both are split diagonally, each half carrying its own
 * intensity. Future days keep the dashed placeholder of the sales grid.
 */
function SalesLineChart({
  values,
  weekLabels,
}: {
  values: number[];
  weekLabels: string[];
}) {
  const width = 560;
  const height = 190;
  const left = 28;
  const right = 12;
  const top = 14;
  const bottom = 26;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? plotW / (values.length - 1) : 0;
  const points = values.map((value, index) => ({
    x: left + index * stepX,
    y: top + (1 - value / max) * plotH,
    value,
  }));
  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${(left + plotW).toFixed(1)} ${(top + plotH).toFixed(1)} L ${left} ${(top + plotH).toFixed(1)} Z`;
  const gridValues = [max, Math.round(max / 2), 0];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Ventas por día en las últimas 4 semanas"
        className="h-auto w-full overflow-visible"
      >
        <defs>
          <linearGradient id="sales-line-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridValues.map((gridValue) => {
          const y = top + (1 - gridValue / max) * plotH;
          return (
            <g key={gridValue}>
              <line
                x1={left}
                x2={width - right}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-[#150f2b]/10 dark:text-white/10"
                strokeDasharray="3 4"
              />
              <text
                x={left - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#150f2b]/50 font-mono text-[9px] dark:fill-slate-500"
              >
                {gridValue}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#sales-line-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#4F46E5"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {points.map((point, index) => (
          <circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={point.value > 0 ? 3 : 2}
            fill={point.value > 0 ? "#4F46E5" : "transparent"}
            stroke="#4F46E5"
            strokeWidth="1.2"
          >
            <title>{`${point.value} venta${point.value === 1 ? "" : "s"}`}</title>
          </circle>
        ))}
      </svg>
      {weekLabels.length > 0 ? (
        <div className="mt-1 flex items-center justify-between px-7 font-mono text-[10px] uppercase tracking-[0.12em] text-[#150f2b]/50 dark:text-slate-500">
          {weekLabels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DualHeatGrid({ heat }: { heat: StudioWeekHeat }) {
  return (
    <>
      <div className="overflow-x-auto">
        <div className="min-w-[420px]">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: "64px repeat(7, minmax(0,1fr))" }}
          >
            <span />
            {heat.weekdays.map((day) => (
              <span
                key={day}
                className="text-center font-mono text-[10px] text-[#150f2b]/55 dark:text-slate-400 pb-1"
              >
                {day}
              </span>
            ))}
            {heat.sales.map((row, weekIdx) => (
              <Fragment key={heat.labels[weekIdx]}>
                <span className="flex items-center justify-end pr-2 font-mono text-[10px] text-[#150f2b]/55 dark:text-slate-400">
                  {heat.labels[weekIdx]}
                </span>
                {row.map((salesCount, dayIdx) => {
                  const agendaCount = heat.agenda[weekIdx][dayIdx];
                  if (salesCount === null) {
                    return (
                      <div
                        key={dayIdx}
                        className="h-9 rounded-[3px] border border-dashed border-[#150f2b]/10 dark:border-white/10"
                      />
                    );
                  }
                  const s = salesCount ?? 0;
                  const a = agendaCount ?? 0;
                  const hasS = s > 0;
                  const hasA = a > 0;
                  const sOpacity = hasS ? 0.18 + (s / heat.maxSales) * 0.74 : 0;
                  const aOpacity = hasA ? 0.18 + (a / heat.maxAgenda) * 0.74 : 0;
                  const background =
                    hasS && hasA
                      ? `linear-gradient(135deg, rgba(79,70,229,${sOpacity}) 0 50%, rgba(139,92,246,${aOpacity}) 50% 100%)`
                      : hasS
                        ? `rgba(79,70,229,${sOpacity})`
                        : hasA
                          ? `rgba(139,92,246,${aOpacity})`
                          : "rgba(27,29,33,0.04)";
                  const single = hasS !== hasA;
                  const ratio = hasS && !hasA
                    ? s / heat.maxSales
                    : a / heat.maxAgenda;
                  return (
                    <div
                      key={dayIdx}
                      title={`Ventas: ${s} · Citas: ${a}`}
                      className="h-9 rounded-[3px] flex items-center justify-center font-mono text-[11px] tnum"
                      style={{
                        background,
                        color:
                          single && ratio > 0.55
                            ? "rgba(255,255,255,0.95)"
                            : "rgba(27,29,33,0.55)",
                      }}
                    >
                      {hasS && hasA ? "" : hasS ? s : hasA ? a : ""}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-[#150f2b]/12 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <HeatLegend color="79,70,229" label="Ventas" max={heat.maxSales} />
          <HeatLegend color="139,92,246" label="Agenda" max={heat.maxAgenda} />
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#150f2b]/55 dark:text-slate-400">
          mitad azul + mitad violeta = ambas
        </span>
      </div>
    </>
  );
}

function HeatLegend({
  color,
  label,
  max,
}: {
  color: string;
  label: string;
  max: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#150f2b]/65 dark:text-slate-400">
        {label}
      </span>
      <div className="flex">
        {[0.08, 0.25, 0.45, 0.68, 0.9].map((opacity) => (
          <div
            key={opacity}
            className="w-5 h-3"
            style={{ backgroundColor: `rgba(${color},${opacity})` }}
          />
        ))}
      </div>
      <span className="font-mono text-[10px] text-[#150f2b]/65 dark:text-slate-400">
        {max}
      </span>
    </div>
  );
}
