"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { TablePagination } from "@/shared/components/molecules/TablePagination";
import {
  BRASS_DOT,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  EYEBROW,
  GLASS,
  INPUT,
  PAGE_TITLE,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { OfferEndpoints } from "@/features/offers/services/offers.endpoints";
import { OffersLockedState } from "@/features/offers/components/OffersLockedState";
import { useOffersPlan } from "@/features/offers/hooks/useOffersPlan";
import {
  formatOfferDate,
  offerStatus,
} from "@/features/offers/lib/offer-form";
import { buildListParams } from "@/features/offers/lib/offer-list";
import type { Offer, OfferStatus } from "@/features/offers/types/offer.type";
import { QueryBar, QuerySearch } from "@/shared/components/organisms/QueryBar/QueryBar";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

const STATUS_TONE: Record<OfferStatus, string> = {
  Activa: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  Inactiva: "bg-slate-500/10 text-slate-500 border-slate-500/20",
  Vencida: "bg-red-500/10 text-red-600 border-red-500/20",
};

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

/**
 * Offer register (S9): Maison table + summary strip, dedicated routes for
 * create (/ofertas/nueva) and edit (/ofertas/[id]/editar), row-level delete
 * with confirmation. The whole screen is plan-gated — without the OFFERS
 * module it shows the honest Avanzado empty state instead of rows or CTA.
 * The list pages on the server (`page`+`limit:25`) like productos/compras.
 */
export default function OffersPage() {
  const router = useRouter();
  const { addToast } = useToastStore();
  const { confirm, dialog } = useConfirm();
  const { checking, allowed } = useOffersPlan();

  const [rows, setRows] = useState<Offer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  /** Real pagination: the backend pages with `page`+`limit:25` (25 per page). */
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  /** `searchInput` paints the box instantly; `query` commits after 300ms. */
  const [searchInput, setSearchInput] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  /** Bumped after a mutation so the current page reloads without a full boot. */
  const [reloadToken, setReloadToken] = useState<number>(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Debounce the search term; every commit restarts the list at page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Server-side list: page + q travel in the request, not in a useMemo.
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await apiClient.get<Paged<Offer>>(
          OfferEndpoints.list,
          { params: buildListParams({ page, q: query }) },
        );
        if (cancelled) return;
        setRows(data.list ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(Math.max(1, data.totalPages ?? 1));
      } catch (error) {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Ofertas",
            message: apiMessage(error, "No se pudieron cargar las ofertas."),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addToast, allowed, page, query, reloadToken]);

  const removeOffer = async (offer: Offer) => {
    const confirmed = await confirm({
      title: `¿Eliminar la oferta "${offer.name}"?`,
      description: "Esta acción no se puede deshacer.",
      tone: "danger",
      confirmLabel: "Eliminar",
    });
    if (!confirmed) return;
    setDeletingId(offer.id);
    try {
      await apiClient.delete(OfferEndpoints.detail(offer.id));
      addToast({
        type: "success",
        title: "Ofertas",
        message: "Oferta eliminada.",
      });
      setReloadToken((token) => token + 1);
    } catch (error) {
      addToast({
        type: "error",
        title: "Ofertas",
        message: apiMessage(error, "No se pudo eliminar la oferta."),
      });
    } finally {
      setDeletingId(null);
    }
  };

  // One `now` per render for the badges and the strip, so a row never flips
  // mid-render.
  const now = new Date();
  // Summary strip aggregates, computed only from the rows on this page.
  const activeCount = rows.filter(
    (offer) => offerStatus(offer, now) === "Activa",
  ).length;
  const expiredCount = rows.filter(
    (offer) => offerStatus(offer, now) === "Vencida",
  ).length;

  if (checking || (allowed && loading)) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="px-4 py-6 space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className={EYEBROW}>
              <span>Ofertas</span>
              <span className={BRASS_DOT} aria-hidden />
              <span>Promociones con fecha</span>
            </div>
            <h1 className={PAGE_TITLE}>Ofertas</h1>
          </div>
        </header>
        <OffersLockedState />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className={EYEBROW}>
            <span>Ofertas</span>
            <span className={BRASS_DOT} aria-hidden />
            <span>Promociones con fecha</span>
            <span className={BRASS_DOT} aria-hidden />
            <span className="font-mono">{total} en total</span>
          </div>
          <h1 className={PAGE_TITLE}>Ofertas</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Crea promociones con banner, productos y una fecha de vencimiento.
          </p>
        </div>
        <Link
          href="/dashboard/ofertas/nueva"
          className={`px-4 py-2.5 text-sm ${CTA_BRASS}`}
        >
          <Plus className="h-4 w-4" /> Crear
        </Link>
      </header>

      {/* Summary strip: real aggregates from the rows of THIS page. */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`rounded-2xl px-5 py-4 ${GLASS}`}>
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Ofertas en página
          </p>
          <p className="mt-1 font-mono text-2xl tabular-nums font-semibold text-[#0f0a26] dark:text-slate-100">
            {rows.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            de {total} en tu catálogo
          </p>
        </div>
        <div className={`rounded-2xl px-5 py-4 ${GLASS}`}>
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Activas en página
          </p>
          <p className="mt-1 font-mono text-2xl tabular-nums font-semibold text-[#0f0a26] dark:text-slate-100">
            {activeCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            vigentes hoy
          </p>
        </div>
        <div className={`rounded-2xl px-5 py-4 ${GLASS}`}>
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Vencidas en página
          </p>
          <p className="mt-1 font-mono text-2xl tabular-nums font-semibold text-[#0f0a26] dark:text-slate-100">
            {expiredCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            pasaron su fecha
          </p>
        </div>
      </div>

      <QueryBar
        stats={[
          { value: rows.length, label: "en esta página" },
          { value: total, label: "en total" },
        ]}
      >
        <QuerySearch
          className="max-w-sm"
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Buscar por nombre o lema…"
        />
      </QueryBar>

      <div className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
            Promociones
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            {rows.length} de {total}
          </span>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            {total === 0 && !query
              ? "Todavía no hay ofertas. Crea la primera con el botón “Crear”."
              : "Ninguna oferta coincide con la búsqueda."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Nombre</th>
                  <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Slogan</th>
                  <th scope="col" className="px-3.5 py-2.5.5 text-left font-medium">Vence</th>
                  <th scope="col" className="px-3.5 py-2.5.5 text-right font-medium">
                    Productos
                  </th>
                  <th scope="col" className="px-3.5 py-2.5.5 text-right font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((offer) => {
                  const status = offerStatus(offer, now);
                  return (
                    <tr key={offer.id} className={TABLE_ROW}>
                      <td className="px-3.5 py-2.5.5 font-medium text-[#0f0a26] dark:text-slate-100">
                        <span className="inline-flex items-center gap-2">
                          {offer.name}
                          {(offer.discountPercent ?? 0) > 0 ? (
                            <span className="rounded-full bg-[#ef5f18]/15 border border-[#ef5f18]/40 px-2 py-0.5 text-[10px] font-bold text-[#c24a10] dark:text-[#ffb594]">
                              −{offer.discountPercent}%
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="max-w-[220px] truncate px-3.5 py-2.5.5 text-slate-500 dark:text-slate-400">
                        {offer.slogan || "—"}
                      </td>
                      <td className="px-3.5 py-2.5.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {formatOfferDate(offer.expiresAt)}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[status]}`}
                          >
                            {status}
                          </span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5.5 text-right font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                        {offer.items.length}
                      </td>
                      <td className="px-3.5 py-2.5.5">
                        <span className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            title="Editar oferta"
                            onClick={() =>
                              router.push(`/dashboard/ofertas/${offer.id}/editar`)
                            }
                            className="rounded-lg border border-[#261a66]/15 p-1.5 text-[#261a66]/70 hover:bg-[#261a66]/[0.05] dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Eliminar oferta"
                            disabled={deletingId === offer.id}
                            onClick={() => void removeOffer(offer)}
                            className="rounded-lg border border-[#261a66]/15 p-1.5 text-[#261a66]/70 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:border-white/15 dark:text-slate-300 dark:hover:bg-red-950/40"
                          >
                            {deletingId === offer.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={setPage}
        />
      </div>
      {dialog}
    </div>
  );
}
