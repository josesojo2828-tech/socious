"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { Button } from "@/shared/components/atoms/Button";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { INPUT, LABEL_SM } from "@/shared/lib/maison-style";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { ProductEndpoints } from "../services/products.endpoints";
import { parsePresentationSalePrice } from "../lib/presentation-price";
import type { Product } from "../types/product.type";
import type { ProductPackage } from "../types/package.type";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

export interface PackageFormModalProps {
  productId: string;
  product?: Product;
  packageRow?: ProductPackage;
  onClose: () => void;
  onSuccess: () => void;
}

/** Create/edit one presentation package (e.g. Docena = 12 UND). */
export function PackageFormModal({
  productId,
  product,
  packageRow,
  onClose,
  onSuccess,
}: PackageFormModalProps) {
  const { addToast } = useToastStore();
  const { closeModal } = useModalStore();
  const [name, setName] = useState(packageRow?.name ?? "");
  const [unitsPerPackage, setUnitsPerPackage] = useState(
    packageRow ? String(packageRow.unitsPerPackage ?? 1) : "1",
  );
  const [salePrice, setSalePrice] = useState(
    packageRow?.salePriceUSD != null ? String(packageRow.salePriceUSD) : "",
  );
  const [stock, setStock] = useState(
    packageRow ? String(packageRow.stock ?? 0) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    closeModal();
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Poné un nombre a la presentación.");
      return;
    }
    const content = Number(unitsPerPackage);
    if (!Number.isFinite(content) || content <= 0) {
      setError("Las unidades por paquete deben ser mayores que cero.");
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
      setError("Los paquetes deben ser un número mayor o igual a cero.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        unit: product?.unit ?? packageRow?.unit ?? "UND",
        unitsPerPackage: content,
        salePriceUSD,
      };
      if (stockNumber !== null) payload.stock = stockNumber;
      if (!packageRow && stockNumber === null) payload.stock = 0;

      if (packageRow) {
        await apiClient.patch(
          ProductEndpoints.packageDetail(packageRow.id),
          payload,
        );
      } else {
        await apiClient.post(ProductEndpoints.packages(productId), payload);
      }
      addToast({
        type: "success",
        title: "Presentaciones",
        message: packageRow
          ? "Presentación actualizada."
          : "Presentación creada.",
      });
      onSuccess();
      close();
    } catch (submitError) {
      setError(
        apiMessage(
          submitError,
          packageRow
            ? "No se pudo actualizar la presentación."
            : "No se pudo crear la presentación.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        <Package className="h-4 w-4 text-[#ef5f18]" />
        {packageRow ? "Editar presentación" : "Nueva presentación"}
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={`${LABEL_SM} sm:col-span-2`}>
          Nombre *
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Docena, Bolsa 250 g, Caja x 12…"
            className={`mt-1 ${INPUT}`}
          />
        </label>

        <label className={LABEL_SM}>
          Unidades por paquete *
          <DecimalInput
            mode="quantity"
            value={unitsPerPackage}
            onValueChange={setUnitsPerPackage}
            className={`mt-1 font-mono tabular-nums ${INPUT}`}
          />
          <span className="mt-1 block text-[11px] text-slate-400">
            Ej: 12 para una docena, 250 para una bolsa de 250 g.
          </span>
        </label>

        <label className={LABEL_SM}>
          Precio de venta (USD)
          <DecimalInput
            mode="money"
            allowEmpty
            value={salePrice}
            onValueChange={setSalePrice}
            placeholder="Opcional"
            className={`mt-1 font-mono tabular-nums ${INPUT}`}
          />
        </label>

        <label className={LABEL_SM}>
          Paquetes disponibles
          <DecimalInput
            mode="quantity"
            allowEmpty
            value={stock}
            onValueChange={setStock}
            placeholder="0"
            className={`mt-1 font-mono tabular-nums ${INPUT}`}
          />
          <span className="mt-1 block text-[11px] text-slate-400">
            Paquetes cerrados. Después podés distribuirlos a unidades.
          </span>
        </label>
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
          {packageRow ? "Guardar" : "Crear"}
        </Button>
      </div>
    </form>
  );
}
