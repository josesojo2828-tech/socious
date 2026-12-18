"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Palette, Pencil, Plus, Trash2 } from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { SectionCard } from "@/shared/components/molecules/SectionCard";
import { CTA_BRASS, TABLE_HEAD, TABLE_ROW } from "@/shared/lib/maison-style";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { ProductEndpoints } from "../services/products.endpoints";
import { presentationPriceLabel } from "../lib/presentation-price";
import { publicFileUrl } from "../lib/product-images";
import { PresentationFormModal } from "./PresentationFormModal";
import type { Product } from "../types/product.type";
import type { ProductPresentation } from "../types/presentation.type";

export type { ProductPresentation } from "../types/presentation.type";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Colores of one product: a small CRUD with color, price, photo and optional
 * quantity. The internal entity is still ProductPresentation so POS sales,
 * stock and returns keep working.
 */
export function PresentationsCard({
  productId,
  product,
}: {
  productId: string;
  product?: Product;
}) {
  const { addToast } = useToastStore();
  const { confirm, dialog } = useConfirm();
  const { openModal, closeModal } = useModalStore();
  const [rows, setRows] = useState<ProductPresentation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<ProductPresentation[]>(
        ProductEndpoints.presentations(productId),
      );
      setRows(Array.isArray(data) ? data : []);
    } catch (error) {
      addToast({
        type: "error",
        title: "Colores",
        message: apiMessage(error, "No se pudieron cargar los colores."),
      });
    } finally {
      setLoading(false);
    }
  }, [addToast, productId]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const openForm = (presentation?: ProductPresentation) => {
    openModal(
      <PresentationFormModal
        productId={productId}
        product={product}
        presentation={presentation}
        onClose={closeModal}
        onSuccess={() => void fetchList()}
      />,
      { size: "md" },
    );
  };

  const remove = async (presentation: ProductPresentation) => {
    const confirmed = await confirm({
      title: `¿Eliminar el color ${presentation.name}?`,
      tone: "danger",
      confirmLabel: "Eliminar",
    });
    if (!confirmed) return;
    try {
      await apiClient.delete(
        ProductEndpoints.presentationDetail(presentation.id),
      );
      void fetchList();
    } catch (error) {
      addToast({
        type: "error",
        title: "Colores",
        message: apiMessage(error, "No se pudo eliminar el color."),
      });
    }
  };

  return (
    <SectionCard
      icon={<Palette className="h-5 w-5" />}
      title="Colores"
      description="Colores del producto con su precio, foto y cantidad opcional. El POS los vende con su propio stock."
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
              <Plus className="h-4 w-4" /> Crear color
            </button>
          </div>

          {rows.length === 0 ? (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              Todavía no hay colores.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Color
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Foto
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Precio
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Cantidad
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const image = row.images?.[0] ?? null;
                    return (
                      <tr key={row.id} className={TABLE_ROW}>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-2">
                            <span
                              aria-hidden
                              className="inline-block h-4 w-4 rounded-full border border-black/10 dark:border-white/20"
                              style={{
                                backgroundColor: HEX_COLOR.test(row.color ?? "")
                                  ? (row.color as string)
                                  : "transparent",
                              }}
                            />
                            <span className="font-medium text-[#0f0a26] dark:text-slate-100">
                              {row.name}
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={publicFileUrl(image.key)}
                              alt={`Foto de ${row.name}`}
                              className="h-10 w-10 rounded-lg border border-[#150f2b]/10 object-cover dark:border-white/10"
                            />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {presentationPriceLabel(
                            row.salePriceUSD,
                            product?.salePriceUSD,
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {Number(row.stock) > 0
                            ? `${Number(row.stock)} ${row.unit}`
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1">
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {dialog}
    </SectionCard>
  );
}
