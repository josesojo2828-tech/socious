"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, Loader2, Plus, Search, X } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { TablePagination } from "@/shared/components/molecules/TablePagination";
import { ClientEndpoints } from "@/features/clients/services/clients.endpoints";
import type { Client } from "@/features/clients/types/client.type";
import {
  balanceState,
  portfolioSummary,
} from "@/features/clients/lib/client-form";
import { buildListParams } from "@/features/clients/lib/client-list";
import { ClientAbonoCard } from "@/features/clients/components/ClientAbonoCard";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import {
  BRASS_DOT,
  CTA_BRASS,
  CARD,
  CARD_HEADER,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { QueryBar, QuerySearch } from "@/shared/components/organisms/QueryBar/QueryBar";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

const TONE_CLASS: Record<string, string> = {
  ok: "text-emerald-600 dark:text-emerald-400",
  attention: "text-amber-600 dark:text-amber-400",
  over: "text-red-600 dark:text-red-400",
};

/** Client CRM list (S1 + S3): Maison table, page-scoped summary, search. */
export default function ClientsPage() {
  const { addToast } = useToastStore();
  const rateBcv = useBcvRate();

  const [rows, setRows] = useState<Client[]>([]);
  const [abonoClient, setAbonoClient] = useState<Client | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  /** Real pagination: the backend pages with `page`+`limit:25`. */
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  /** `searchInput` paints the box instantly; `query` commits after 300ms. */
  const [searchInput, setSearchInput] = useState<string>("");
  const [query, setQuery] = useState<string>("");

  // Debounce the search term; every commit restarts the list at page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Server-side list: the `q` search travels in the request, not a useMemo.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await apiClient.get<Paged<Client>>(
          ClientEndpoints.list,
          { params: buildListParams({ page, q: query }) },
        );
        if (cancelled) return;
        setRows(data.list ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(Math.max(1, data.totalPages ?? 1));
      } catch {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Clientes",
            message: "No se pudo cargar la cartera.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addToast, page, query, reloadToken]);

  // Summary strip aggregates, computed only from the rows on this page.
  const summary = portfolioSummary(rows);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 space-y-6">
      {/* Encabezado Maison: eyebrow + título + CTA */}
      <PageHeader
        eyebrow={
          <>
            <span className="truncate max-w-[180px]">Comercial</span>
            <span className={BRASS_DOT} />
            <span>Clientes</span>
            <span className={BRASS_DOT} />
            <span className="truncate">{total} en cartera</span>
          </>
        }
        title="Clientes"
        description="Los saldos salen de sus ventas; el detalle vive en cada ficha."
        actions={
          <Link
            href="/dashboard/clientes/nuevo"
            className={`${CTA_BRASS} h-11 px-5 text-sm`}
          >
            <Plus className="h-4 w-4" /> Crear
          </Link>
        }
      />

      {/* Agregados de las filas de ESTA página (S1), como metadata del query bar */}
      <QueryBar
        stats={[
          { value: summary.total, label: "en esta página" },
          { value: summary.active, label: "activos" },
          { value: summary.withBalance, label: "con saldo" },
        ]}
      >
        <QuerySearch
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Buscar por nombre, documento, correo o teléfono"
        />
      </QueryBar>

      <div className={`rounded-xl ${CARD}`}>
        <div className={CARD_HEADER}>
          <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Cartera
          </h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {rows.length} de {total}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className={TABLE_HEAD}>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium">Cliente</th>
                <th scope="col" className="px-3.5 py-2.5.5 font-medium">Contacto</th>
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
              {rows.map((client) => {
                const currentBalanceUSD = Number(client.currentBalanceUSD);
                const state = balanceState(
                  currentBalanceUSD,
                  Number(client.creditLimitUSD),
                );
                const paidUSD = Number(client.paidUSD ?? 0);
                const totalUSD = Number(client.totalUSD ?? 0);
                const bsTotal = formatBsEquivalent(totalUSD, rateBcv);
                const bsBalance = formatBsEquivalent(
                  currentBalanceUSD,
                  rateBcv,
                );
                return (
                  <tr key={client.id} className={TABLE_ROW}>
                    <td className="px-3.5 py-2.5">
                      <Link
                        href={`/dashboard/clientes/${client.id}`}
                        className="block min-w-0"
                      >
                        <p className="font-medium text-[#0f0a26] dark:text-slate-100 truncate">
                          {client.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                          {client.taxId ?? "sin documento"}
                          {!client.isActive ? " · inactivo" : ""}
                        </p>
                      </Link>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                      <p className="max-w-[190px] truncate">{client.email ?? "—"}</p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {client.phone ?? "—"}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      <span className="block">
                        ${paidUSD.toFixed(2)} / ${totalUSD.toFixed(2)}
                      </span>
                      {bsTotal ? (
                        <span className="block text-[10px] text-slate-400">
                          ≈ {bsTotal}
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono text-xs tabular-nums ${TONE_CLASS[state.tone]}`}
                      title={state.label}
                    >
                      <span className="block text-sm font-semibold">
                        ${currentBalanceUSD.toFixed(2)}
                      </span>
                      {bsBalance ? (
                        <span className="block text-[10px] font-normal text-slate-400">
                          ≈ {bsBalance}
                        </span>
                      ) : null}
                      <span className="block text-[10px]">{state.label}</span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={currentBalanceUSD <= 0}
                        title={
                          currentBalanceUSD <= 0
                            ? "Sin saldo pendiente"
                            : "Registrar abono"
                        }
                        onClick={() => setAbonoClient(client)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 px-2.5 py-1.5 text-xs font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Abonar
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    {query.trim()
                      ? "Sin clientes para esa búsqueda."
                      : "Todavía no hay clientes: creá el primero con “Crear”."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={setPage}
        />
      </div>

      {abonoClient ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-abono-modal-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-base-200 shadow-2xl">
            <div className={`flex items-center justify-between gap-3 px-5 py-4 ${CARD_HEADER}`}>
              <div className="min-w-0">
                <h2
                  id="client-abono-modal-title"
                  className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100"
                >
                  Abonar a {abonoClient.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Se reparte FIFO entre sus ventas abiertas.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setAbonoClient(null)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-base-300 hover:text-base-900 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3">
              <ClientAbonoCard
                clientId={abonoClient.id}
                onPaid={() => {
                  setAbonoClient(null);
                  setReloadToken((token) => token + 1);
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
