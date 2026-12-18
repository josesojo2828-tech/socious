"use client";

import { useEffect, useState } from "react";
import { Boxes, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/shared/components/atoms/Button";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { INPUT, LABEL_SM } from "@/shared/lib/maison-style";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { ProductEndpoints } from "../services/products.endpoints";
import { parsePresentationSalePrice } from "../lib/presentation-price";
import {
  buildImageUploadForm,
  publicFileUrl,
} from "../lib/product-images";
import type { Product } from "../types/product.type";
import type { ProductPresentation } from "../types/presentation.type";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

export interface PresentationFormModalProps {
  productId: string;
  /** Used to prefill identity fields when creating from the ficha. */
  product?: Product;
  /** When present the modal edits this color instead of creating one. */
  presentation?: ProductPresentation;
  onClose: () => void;
  onSuccess: () => void;
}

/** Create/edit one color variant: color, price, photo and optional quantity. */
export function PresentationFormModal({
  productId,
  product,
  presentation,
  onClose,
  onSuccess,
}: PresentationFormModalProps) {
  const { addToast } = useToastStore();
  const { closeModal } = useModalStore();

  const [colorName, setColorName] = useState(presentation?.name ?? "");
  const [colorHex, setColorHex] = useState(
    HEX_COLOR.test(presentation?.color ?? "") ? (presentation?.color as string) : "#ef5f18",
  );
  const [salePrice, setSalePrice] = useState(
    presentation?.salePriceUSD != null ? String(presentation.salePriceUSD) : "",
  );
  const [stock, setStock] = useState(
    presentation ? String(presentation.stock ?? 0) : "",
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingPhoto = presentation?.images?.[0] ?? null;

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const close = () => {
    closeModal();
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!colorName.trim()) {
      setError("Poné el nombre del color.");
      return;
    }

    const salePriceUSD = parsePresentationSalePrice(salePrice);
    if (salePrice.trim() !== "" && salePriceUSD === null) {
      setError("El precio debe ser un número mayor o igual a cero.");
      return;
    }

    const stockNumber = stock.trim() === "" ? null : Number(stock);
    if (
      stockNumber !== null &&
      (!Number.isFinite(stockNumber) || stockNumber < 0)
    ) {
      setError("La cantidad debe ser un número mayor o igual a cero.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: colorName.trim(),
        color: colorHex,
        unit: product?.unit ?? presentation?.unit ?? "UND",
        salePriceUSD,
      };
      if (stockNumber !== null) payload.stock = stockNumber;
      if (!presentation && stockNumber === null) payload.stock = 0;

      let targetId = presentation?.id ?? "";
      if (presentation) {
        await apiClient.patch(
          ProductEndpoints.presentationDetail(presentation.id),
          payload,
        );
      } else {
        const { data } = await apiClient.post<ProductPresentation>(
          ProductEndpoints.presentations(productId),
          payload,
        );
        targetId = data.id;
      }

      const replacePhoto = removePhoto || Boolean(photoFile);
      if (replacePhoto && presentation?.images?.length) {
        for (const image of presentation.images) {
          try {
            await apiClient.delete(
              ProductEndpoints.presentationImageDetail(image.id),
            );
          } catch {
            // If one old image is already gone, continue with the new one.
          }
        }
      }

      if (photoFile) {
        const { data: uploaded } = await apiClient.post<{ key: string }>(
          ProductEndpoints.fileUpload,
          buildImageUploadForm(photoFile),
          {
            headers: { "Content-Type": "multipart/form-data" },
            timeout: 60_000,
          },
        );
        await apiClient.post(ProductEndpoints.presentationImages(targetId), {
          key: uploaded.key,
        });
      }

      addToast({
        type: "success",
        title: "Colores",
        message: presentation ? "Color actualizado." : "Color creado.",
      });
      onSuccess();
      close();
    } catch (submitError) {
      setError(
        apiMessage(
          submitError,
          presentation
            ? "No se pudo actualizar el color."
            : "No se pudo crear el color.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const previewSrc =
    photoPreview ??
    (!removePhoto && existingPhoto ? publicFileUrl(existingPhoto.key) : null);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        <Boxes className="h-4 w-4 text-[#ef5f18]" />
        {presentation ? "Editar color" : "Nuevo color"}
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${LABEL_SM} sm:col-span-2`}>
          Color *
          <div className="mt-1 flex items-center gap-2">
            <input
              type="color"
              aria-label="Selector de color"
              value={colorHex}
              onChange={(event) => setColorHex(event.target.value)}
              className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#261a66]/15 bg-transparent p-1 dark:border-white/15"
            />
            <input
              required
              value={colorName}
              onChange={(event) => setColorName(event.target.value)}
              placeholder="Rojo, azul, negro…"
              className={INPUT}
            />
          </div>
        </label>

        <label className={LABEL_SM}>
          Precio de venta (USD)
          <DecimalInput
            mode="money"
            allowEmpty
            value={salePrice}
            onValueChange={setSalePrice}
            placeholder="Vacío = hereda el precio del producto"
            className={`mt-1 font-mono tabular-nums ${INPUT}`}
          />
          {product?.salePriceUSD != null ? (
            <span className="mt-1 block text-[11px] text-slate-400">
              Original: ${Number(product.salePriceUSD).toFixed(2)}
            </span>
          ) : null}
        </label>

        <label className={LABEL_SM}>
          Cantidad (opcional)
          <DecimalInput
            mode="quantity"
            allowEmpty
            value={stock}
            onValueChange={setStock}
            placeholder="0"
            className={`mt-1 font-mono tabular-nums ${INPUT}`}
          />
        </label>

        <div className={`${LABEL_SM} sm:col-span-2`}>
          Foto
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {previewSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewSrc}
                alt={`Foto de ${colorName || "color"}`}
                className="h-20 w-20 rounded-xl border border-[#261a66]/10 object-cover dark:border-white/10"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-[#261a66]/20 text-slate-400 dark:border-white/15">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#261a66]/15 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-[#261a66]/[0.04] dark:border-white/15 dark:text-slate-300">
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  setPhotoFile(file);
                  if (file) setRemovePhoto(false);
                }}
              />
              <ImagePlus className="h-4 w-4" />
              {previewSrc ? "Cambiar foto" : "Subir foto"}
            </label>
            {previewSrc ? (
              <button
                type="button"
                onClick={() => {
                  setPhotoFile(null);
                  setRemovePhoto(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-500 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> Quitar foto
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
        <Button variant="ghost" onClick={close} disabled={busy}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          loadingText="Guardando…"
        >
          {presentation ? "Guardar" : "Crear"}
        </Button>
      </div>
    </form>
  );
}
