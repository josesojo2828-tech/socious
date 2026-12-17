"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, RotateCcw, X } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { formatMoneyUSD } from "@/shared/lib/format";
import { BTN_GHOST, CARD, CTA_BRASS } from "@/shared/lib/maison-style";
import { PurchaseEndpoints } from "../services/purchases.endpoints";
import type { Purchase } from "../types/purchase.type";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatDate(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString("es-VE") : "—";
}

export interface PurchaseReturnModalProps {
  purchaseId: string;
  purchaseNumber?: string;
  onClose: () => void;
  onReturned?: (result: {
    purchaseId: string;
    returnNumber: string;
  }) => void;
}

/**
 * Supplier return form: lets the merchant send back any quantity of a received
 * purchase, up to what was bought minus what was already returned.
 */
export function PurchaseReturnModal({
  purchaseId,
  purchaseNumber,
  onClose,
  onReturned,
}: PurchaseReturnModalProps) {
  const { addToast } = useToastStore();
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    void apiClient
      .get<Purchase>(PurchaseEndpoints.detail(purchaseId))
      .then(({ data }) => {
        if (!alive) return;
        setPurchase(data);
      })
      .catch((error) => {
        if (!alive) return;
        setLoadError(apiMessage(error, "No se pudo abrir la compra."));
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [purchaseId]);

  const returnedByItem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const purchaseReturn of purchase?.returns ?? []) {
      for (const item of purchaseReturn.items ?? []) {
        if (!item.purchaseItemId) continue;
        map[item.purchaseItemId] =
          (map[item.purchaseItemId] ?? 0) + Number(item.quantity ?? 0);
      }
    }
    return map;
  }, [purchase]);

  const lines = useMemo(
    () =>
      (purchase?.items ?? []).map((item) => {
        const purchased = Number(item.quantity ?? 0);
        const returned = Math.min(
          purchased,
          Math.max(0, returnedByItem[item.id] ?? 0),
        );
        return {
          item,
          purchased,
          returned,
          available: round2(Math.max(0, purchased - returned)),
        };
      }),
    [purchase, returnedByItem],
  );

  const selected = lines
    .map((line) => ({
      purchaseItemId: line.item.id,
      quantity: Number(quantities[line.item.id]) || 0,
      available: line.available,
      unitCostUSD: Number(line.item.unitCostUSD ?? 0),
    }))
    .filter((row) => row.quantity > 0);

  const estimatedTotal = round2(
    selected.reduce(
      (sum, row) => sum + Math.min(row.quantity, row.available) * row.unitCostUSD,
      0,
    ),
  );
  const hasOverLimit = selected.some(
    (row) => row.quantity > row.available + 0.0001,
  );
  const canSubmit = !busy && selected.length > 0 && !hasOverLimit;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const { data } = await apiClient.post<{ returnNumber?: string }>(
        PurchaseEndpoints.returns(purchaseId),
        {
          items: selected.map((row) => ({
            purchaseItemId: row.purchaseItemId,
            quantity: round2(Math.min(row.quantity, row.available)),
          })),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      );
      const returnNumber = data?.returnNumber ?? "Devolución";
      addToast({
        type: "success",
        title: "Devolución a proveedor",
        message: `${returnNumber} registrada. El stock y la deuda con el proveedor se ajustaron.`,
      });
      onReturned?.({ purchaseId, returnNumber });
    } catch (error) {
      addToast({
        type: "error",
        title: "Devolución a proveedor",
        message: apiMessage(
          error,
          "No se pudo registrar la devolución al proveedor.",
        ),
      });
    } finally {
      setBusy(false);
    }
  };

  const displayNumber = purchase?.purchaseNumber ?? purchaseNumber ?? "Compra";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-return-title"
    >
      <div
        className={`max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 ${CARD}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              Devolución a proveedor
            </p>
            <h2
              id="purchase-return-title"
              className="font-semibold text-[19px] tracking-tight text-[#0f0a26] dark:text-slate-100"
            >
              Devolver productos · {displayNumber}
            </h2>
            {purchase ? (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {purchase.supplier?.name ?? "Sin proveedor"} ·{" "}
                {formatDate(purchase.issueDate)}
              </p>
            ) : null}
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

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : loadError || !purchase ? (
          <div className="mt-5 space-y-3">
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
              {loadError ?? "No se pudo abrir la compra."}
            </p>
            <button type="button" onClick={onClose} className={BTN_GHOST}>
              Cerrar
            </button>
          </div>
        ) : purchase.status !== "RECEIVED" ? (
          <div className="mt-5 space-y-3">
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              Solo se pueden devolver productos de compras recibidas. Esta compra
              está{" "}
              {purchase.status === "PENDING"
                ? "pendiente de recibir"
                : "cancelada"}
              .
            </p>
            <button type="button" onClick={onClose} className={BTN_GHOST}>
              Cerrar
            </button>
          </div>
        ) : (
          <>
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Indicá cuánto querés devolver de cada producto. El stock y la
              cuenta por pagar del proveedor se ajustan al confirmar.
            </p>

            <div className="mt-4 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 dark:divide-white/10 dark:border-white/10">
              {lines.map((line) => (
                <div
                  key={line.item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-[#0f0a26] dark:text-slate-100">
                      {line.item.productName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Comprado {line.purchased} · devuelto {line.returned} ·
                      disponible {line.available} ·{" "}
                      {formatMoneyUSD(line.item.unitCostUSD)} c/u
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Devolver</span>
                    <DecimalInput
                      mode="quantity"
                      allowEmpty
                      disabled={line.available <= 0 || busy}
                      value={quantities[line.item.id] ?? ""}
                      onValueChange={(text) =>
                        setQuantities((current) => ({
                          ...current,
                          [line.item.id]: text,
                        }))
                      }
                      aria-label={`Cantidad a devolver de ${line.item.productName}`}
                      placeholder="0"
                      className="w-24 rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 font-mono text-sm text-[#0f0a26] disabled:opacity-40 dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
                    />
                  </label>
                </div>
              ))}
            </div>

            {hasOverLimit ? (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                Una cantidad supera lo disponible para devolver.
              </p>
            ) : null}

            <label className="mt-4 block">
              <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Motivo (opcional)
              </span>
              <input
                type="text"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Producto defectuoso, vencido, equivocado…"
                className="w-full rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 text-sm text-[#0f0a26] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
              />
            </label>

            {purchase.returns && purchase.returns.length > 0 ? (
              <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                <p className="font-medium text-amber-700 dark:text-amber-300">
                  Devoluciones anteriores ({purchase.returns.length})
                </p>
                {purchase.returns.map((purchaseReturn) => (
                  <p
                    key={purchaseReturn.id}
                    className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/80"
                  >
                    {purchaseReturn.returnNumber} ·{" "}
                    {formatDate(purchaseReturn.issueDate)} ·{" "}
                    <span className="font-mono tabular-nums">
                      {formatMoneyUSD(purchaseReturn.totalUSD)}
                    </span>
                    {purchaseReturn.reason
                      ? ` · ${purchaseReturn.reason}`
                      : ""}
                  </p>
                ))}
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  Total a devolver
                </p>
                <p className="font-mono text-base font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                  {formatMoneyUSD(estimatedTotal)}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className={`px-4 py-2 text-sm ${BTN_GHOST}`}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void submit()}
                  className={`px-4 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Confirmar devolución
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
