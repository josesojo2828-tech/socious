"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Package, Pencil, Plus, Split, Trash2, X } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { SectionCard } from "@/shared/components/molecules/SectionCard";
import {
  BTN_GHOST,
  CARD,
  CTA_BRASS,
  TABLE_HEAD,
  TABLE_ROW,
} from "@/shared/lib/maison-style";
import { formatMoneyUSD } from "@/shared/lib/format";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { ProductEndpoints } from "../services/products.endpoints";
import { PackageFormModal } from "./PackageFormModal";
import type { Product } from "../types/product.type";
import type { ProductPackage } from "../types/package.type";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function formatQty(value: string | number | null | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return "0";
  return Number.isInteger(numeric)
    ? String(numeric)
    : numeric.toLocaleString("es-VE", { maximumFractionDigits: 2 });
}

/**
 * Presentaciones/paquetes of one product: a dozen, a 250 g bag, etc. A package
 * can be distributed into units; those units stay grouped under the same
 * presentation in `openUnits`.
 */
export function ProductPackagesCard({
  productId,
  product,
}: {
  productId: string;
  product?: Product;
}) {
  const { addToast } = useToastStore();
  const { confirm, dialog } = useConfirm();
  const { openModal, closeModal } = useModalStore();
  const [rows, setRows] = useState<ProductPackage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [distributeTarget, setDistributeTarget] =
    useState<ProductPackage | null>(null);
  const [distributeQty, setDistributeQty] = useState<string>("1");
  const [busy, setBusy] = useState<boolean>(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<ProductPackage[]>(
        ProductEndpoints.packages(productId),
      );
      setRows(Array.isArray(data) ? data : []);
    } catch (error) {
      addToast({
        type: "error",
        title: "Presentaciones",
        message: apiMessage(error, "No se pudieron cargar las presentaciones."),
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, productId]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const openForm = (packageRow?: ProductPackage) => {
    openModal(
      <PackageFormModal
        productId={productId}
        product={product}
        packageRow={packageRow}
        onClose={closeModal}
        onSuccess={() => void fetchList()}
      />,
      { size: "md" },
    );
  };

  const remove = async (packageRow: ProductPackage) => {
    const confirmed = await confirm({
      title: `¿Eliminar la presentación ${packageRow.name}?`,
      tone: "danger",
      confirmLabel: "Eliminar",
    });
    if (!confirmed) return;
    try {
      await apiClient.delete(ProductEndpoints.packageDetail(packageRow.id));
      void fetchList();
    } catch (error) {
      addToast({
        type: "error",
        title: "Presentaciones",
        message: apiMessage(error, "No se pudo eliminar la presentación."),
      });
    }
  };

  const submitDistribute = async () => {
    if (!distributeTarget) return;
    const quantity = Number(distributeQty);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      addToast({
        type: "warning",
        title: "Distribuir",
        message: "Indicá cuántos paquetes querés distribuir.",
      });
      return;
    }
    setBusy(true);
    try {
      await apiClient.post(
        ProductEndpoints.distributePackage(distributeTarget.id),
        { quantity },
      );
      const units = Math.round(
        quantity * Number(distributeTarget.unitsPerPackage ?? 0) * 100,
      ) / 100;
      addToast({
        type: "success",
        title: "Distribuir",
        message: `${formatQty(quantity)} ${distributeTarget.name} → ${formatQty(units)} unidad(es) agrupadas.`,
      });
      setDistributeTarget(null);
      void fetchList();
    } catch (error) {
      addToast({
        type: "error",
        title: "Distribuir",
        message: apiMessage(error, "No se pudo distribuir la presentación."),
      });
    } finally {
      setBusy(false);
    }
  };

  const distributeUnits =
    distributeTarget
      ? Math.round(
          (Number(distributeQty) || 0) *
            Number(distributeTarget.unitsPerPackage ?? 0) *
            100,
        ) / 100
      : 0;

  return (
    <SectionCard
      icon={<Package className="h-5 w-5" />}
      title="Presentaciones"
      description="Paquetes del producto (docena, bolsa de 250 g) con su contenido. Podés distribuir un paquete en unidades y quedan agrupadas bajo la misma presentación."
    >
      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
        </div>
      ) : (
        <>
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={() => openForm()}
              className={`h-10 px-4 text-sm ${CTA_BRASS}`}
            >
              <Plus className="h-4 w-4" /> Crear presentación
            </button>
          </div>

          {rows.length === 0 ? (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              Todavía no hay presentaciones.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Presentación
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Contenido
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Precio
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Paquetes
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Unidades agrupadas
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className={TABLE_ROW}>
                      <td className="px-3 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
                        {row.name}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatQty(row.unitsPerPackage)} {row.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.salePriceUSD != null
                          ? formatMoneyUSD(row.salePriceUSD)
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatQty(row.stock)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatQty(row.openUnits)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={Number(row.stock) <= 0}
                            onClick={() => {
                              setDistributeTarget(row);
                              setDistributeQty("1");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#261a66]/15 px-2 py-1 text-[11px] font-medium text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] disabled:opacity-40 dark:border-white/15 dark:text-slate-300"
                          >
                            <Split className="h-3.5 w-3.5" /> Distribuir
                          </button>
                          <button
                            type="button"
                            aria-label={`Editar ${row.name}`}
                            onClick={() => openForm(row)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-[#ef5f18]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${row.name}`}
                            onClick={() => void remove(row)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {distributeTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="distribute-package-title"
        >
          <div className={`w-full max-w-md rounded-2xl p-5 ${CARD}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  Distribuir presentación
                </p>
                <h3
                  id="distribute-package-title"
                  className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100"
                >
                  {distributeTarget.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setDistributeTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Hay {formatQty(distributeTarget.stock)} paquete(s). Cada paquete
              trae {formatQty(distributeTarget.unitsPerPackage)}{" "}
              {distributeTarget.unit}.
            </p>
            <label className="mt-4 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Paquetes a distribuir
              <DecimalInput
                mode="quantity"
                value={distributeQty}
                onValueChange={setDistributeQty}
                className="mt-1 w-full rounded-xl border border-[#261a66]/15 bg-white/70 px-3 py-2 font-mono text-sm text-[#0f0a26] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
              />
            </label>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Quedan{" "}
              <span className="font-mono font-semibold tabular-nums">
                {formatQty(distributeUnits)}
              </span>{" "}
              unidad(es) agrupadas en {distributeTarget.name}.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDistributeTarget(null)}
                className={`px-4 py-2 text-sm ${BTN_GHOST}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy || distributeUnits <= 0}
                onClick={() => void submitDistribute()}
                className={`px-4 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Split className="h-4 w-4" />
                )}
                Distribuir
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {dialog}
    </SectionCard>
  );
}
