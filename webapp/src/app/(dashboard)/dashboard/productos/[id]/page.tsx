"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Copy,
  History,
  Layers,
  Loader2,
  Pencil,
  Tag,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useConfirm } from "@/shared/hooks/useConfirm";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import {
  BRASS_DOT,
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  EYEBROW,
  PAGE_TITLE,
} from "@/shared/lib/maison-style";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import type {
  Product,
  ProductStatus,
  StockMovement,
} from "@/features/products/types/product.type";
import { PRODUCT_STATUS_OPTIONS } from "@/features/products/lib/product-form";
import { BarcodePreview } from "@/features/products/components/BarcodePreview";
import { PresentationsCard } from "@/features/products/components/PresentationsCard";
import { ProductPackagesCard } from "@/features/products/components/ProductPackagesCard";
import { ProductImagesCard } from "@/features/products/components/ProductImagesCard";
import { getTenantSettings } from "@/features/settings/services/settings.service";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

/** Tienda visibility (S10): shown only when the plan has CATALOG_ONLINE. */
function visibilityBadge(isPublic: boolean): {
  label: string;
  className: string;
} {
  return isPublic
    ? {
        label: "Público",
        className:
          "rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-700 dark:text-sky-300",
      }
    : {
        label: "Privado",
        className:
          "rounded-full border border-slate-300 dark:border-slate-600 bg-white/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400",
      };
}

function statusBadge(status: ProductStatus): { label: string; className: string } {
  const label =
    PRODUCT_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
    status;
  if (status === "ACTIVE") {
    return {
      label,
      className:
        "rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300",
    };
  }
  if (status === "ON_SALE") {
    return {
      label,
      className:
        "rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300",
    };
  }
  if (status === "OUT_OF_STOCK") {
    return {
      label,
      className:
        "rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-red-700 dark:text-red-300",
    };
  }
  return {
    label,
    className:
      "rounded-full border border-slate-300 dark:border-slate-600 bg-white/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400",
  };
}

const MOVEMENT_LABELS: Record<StockMovement["type"], string> = {
  IN: "Entrada",
  OUT: "Salida",
  ADJUSTMENT: "Ajuste",
  SALE: "Venta",
  PURCHASE: "Compra",
  RETURN: "Devolución",
  PURCHASE_RETURN: "Devolución a proveedor",
};

function money(amount: string | number): string {
  return `$${Number(amount).toFixed(2)}`;
}

/** Product ficha (S1/S3): identity, prices, stock and the delete action. */
export default function ProductDetailPage() {
  const params = useParams();
  const productId = params?.id as string | undefined;
  const { addToast } = useToastStore();
  const { confirm, dialog } = useConfirm();
  const router = useRouter();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const [product, setProduct] = useState<Product | null>(null);
  const [planModules, setPlanModules] = useState<string[]>([]);
  const [imageLimits, setImageLimits] = useState<
    { product: number; variant: number } | null
  >(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const bootstrap = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const [detail, settings, movementsPage] = await Promise.all([
        apiClient.get<Product>(ProductEndpoints.detail(productId)),
        getTenantSettings().catch(() => null),
        apiClient
          .get<{ list: StockMovement[] }>(
            ProductEndpoints.stockMovements(productId),
            { params: { limit: 6 } },
          )
          .catch(() => ({ data: { list: [] as StockMovement[] } })),
      ]);
      setProduct(detail.data);
      setMovements(movementsPage.data.list ?? []);
      setPlanModules(settings?.planModules ?? []);
      setImageLimits(settings?.imageLimits ?? null);
    } catch (error) {
      addToast({
        type: "error",
        title: "Productos",
        message: apiMessage(error, "No se pudo cargar el producto."),
      });
      router.push("/dashboard/productos");
    } finally {
      setLoading(false);
    }
  }, [addToast, productId, router]);

  /** Quiet refetch after an image change: no full-page spinner. */
  const refreshDetail = useCallback(async () => {
    if (!productId) return;
    try {
      const { data } = await apiClient.get<Product>(
        ProductEndpoints.detail(productId),
      );
      setProduct(data);
    } catch (error) {
      addToast({
        type: "error",
        title: "Productos",
        message: apiMessage(error, "No se pudo actualizar el producto."),
      });
    }
  }, [addToast, productId]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleDelete = async (): Promise<void> => {
    if (!product) return;
    const confirmed = await confirm({
      title: `¿Eliminar ${product.name}?`,
      description:
        "Si tiene ventas o compras el backend va a rechazar la eliminación.",
      tone: "danger",
      confirmLabel: "Eliminar",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.delete(ProductEndpoints.detail(product.id));
      addToast({
        type: "success",
        title: "Productos",
        message: "Producto eliminado.",
      });
      router.push("/dashboard/productos");
    } catch (error) {
      addToast({
        type: "error",
        title: "Productos",
        message: apiMessage(error, "No se pudo eliminar."),
      });
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="px-4 py-12 max-w-xl mx-auto text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-semibold text-[#0f0a26] dark:text-slate-100">
          Producto no encontrado
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          El producto solicitado no existe o fue eliminado.
        </p>
        <Link href="/dashboard/productos" className="inline-flex items-center gap-1 text-sm text-[#ef5f18] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver al catálogo
        </Link>
      </div>
    );
  }

  const badge = statusBadge(product.status);
  const catalogOnline = planModules.includes("CATALOG_ONLINE");
  const storeBadge = visibilityBadge(product.isPublic);

  return (
    <div className="px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className={EYEBROW}>
            <span className="truncate max-w-[180px]">
              {activeWorkspace?.name ?? "Socius ERP"}
            </span>
            <span className={BRASS_DOT} />
            <Link
              href="/dashboard/productos"
              className="inline-flex items-center gap-1 hover:text-[#0f0a26] dark:hover:text-slate-100 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" /> Productos
            </Link>
            <span className={BRASS_DOT} />
            <span className={badge.className}>{badge.label}</span>
            {catalogOnline ? (
              <>
                <span className={BRASS_DOT} />
                <span className={storeBadge.className}>{storeBadge.label}</span>
              </>
            ) : null}
          </div>
          <h1 className={PAGE_TITLE}>{product.name}</h1>
          <p className="mt-2 font-mono text-sm text-slate-500 dark:text-slate-400">
            {product.sku}
            {product.isService
              ? ` · servicio · ${product.durationMinutes ?? 30} min`
              : ` · ${product.unit}`}
            {product.color ? (
              <span className="ml-2 inline-flex items-center gap-1.5 align-middle">
                <span
                  aria-hidden
                  className="inline-block h-3 w-3 rounded-full border border-white/70 shadow-sm dark:border-slate-700"
                  style={{ backgroundColor: product.color }}
                />
                <span className="text-xs">{product.color}</span>
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              router.push(`/dashboard/productos/nuevo?from=${product.id}`)
            }
            className={BTN_GHOST}
            title="Crea una copia de este producto como variante nueva"
          >
            <Copy className="h-4 w-4" /> Copiar
          </button>
          <Link
            href={`/dashboard/productos/${product.id}/editar`}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#261a66] hover:bg-[#33237f] text-[#e5e8ef] font-semibold transition-colors h-11 px-5 text-sm"
          >
            <Pencil className="h-4 w-4" /> Editar
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 h-11 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" /> Eliminar
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className={`rounded-2xl ${CARD}`}>
          <div className={CARD_HEADER}>
            <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Identidad
            </h3>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              {product.isPublic ? "en tienda" : "solo mostrador"}
            </span>
          </div>
          <div className="p-5 space-y-3 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                SKU
              </p>
              <p className="mt-1 font-mono text-[#0f0a26] dark:text-slate-100">
                {product.sku}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Código de barras
              </p>
              {product.barcode ? (
                <p className="mt-1 font-mono text-[#0f0a26] dark:text-slate-100">
                  {product.barcode}
                </p>
              ) : (
                <p className="mt-1 text-slate-400">Sin código</p>
              )}
              <BarcodePreview value={product.barcode ?? ""} />
            </div>
          </div>
        </section>

        <section className={`rounded-2xl ${CARD}`}>
          <div className={CARD_HEADER}>
            <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Precios
            </h3>
            <Tag className="h-4 w-4 text-[#ef5f18]" />
          </div>
          <div className="p-5 grid grid-cols-1 gap-3 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Costo</span>
              <span className="font-mono tabular-nums text-lg text-[#0f0a26] dark:text-slate-100">
                {money(product.costPriceUSD)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">
                Venta
              </span>
              <span className="font-mono tabular-nums text-lg font-semibold text-[#ef5f18]">
                {money(product.salePriceUSD)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">
                Mayorista
              </span>
              <span className="font-mono tabular-nums text-lg text-[#0f0a26] dark:text-slate-100">
                {product.wholesalePriceUSD === null ||
                product.wholesalePriceUSD === undefined
                  ? "—"
                  : money(product.wholesalePriceUSD)}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Impuesto {Number(product.taxRate)}%
            </p>
          </div>
        </section>

        <section className={`rounded-2xl ${CARD}`}>
          <div className={CARD_HEADER}>
            <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Stock
            </h3>
            <Layers className="h-4 w-4 text-[#ef5f18]" />
          </div>
          <div className="p-5 space-y-3 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">
                Existencia
              </span>
              <span className="font-mono tabular-nums text-2xl text-[#0f0a26] dark:text-slate-100">
                {Number(product.stock)}
                <span className="ml-1 text-xs text-slate-400">
                  {product.unit}
                </span>
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">
                Mínimo
              </span>
              <span className="font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                {Number(product.minStock)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">
                Estado
              </span>
              <span className={badge.className}>{badge.label}</span>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className={`rounded-2xl ${CARD}`}>
          <div className={CARD_HEADER}>
            <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Clasificación
            </h3>
          </div>
          <div className="p-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Categoría
              </p>
              <p className="mt-1 text-[#0f0a26] dark:text-slate-100">
                {product.category?.name ?? "Sin categoría"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Proveedor
              </p>
              <p className="mt-1 text-[#0f0a26] dark:text-slate-100">
                {product.supplier?.name ?? "Sin proveedor"}
              </p>
            </div>
          </div>
        </section>

        <section className={`rounded-2xl ${CARD}`}>
          <div className={CARD_HEADER}>
            <h3 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              Últimos movimientos
            </h3>
            <History className="h-4 w-4 text-[#ef5f18]" />
          </div>
          {movements.length === 0 ? (
            <p className="p-5 text-sm text-slate-400">
              Sin movimientos de stock todavía.
            </p>
          ) : (
            <ul className="divide-y divide-[#150f2b]/8 dark:divide-white/5">
              {movements.map((movement) => (
                <li
                  key={movement.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium text-[#0f0a26] dark:text-slate-100">
                      {MOVEMENT_LABELS[movement.type] ?? movement.type}
                    </span>
                    <span className="ml-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {Number(movement.quantity) > 0 ? "+" : ""}
                      {Number(movement.quantity)}
                      {product?.unit ? ` ${product.unit}` : ""}
                    </span>
                    {movement.lot?.code ? (
                      <span className="ml-2 font-mono text-[10px] text-[#ef5f18]">
                        {movement.lot.code}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {Number(movement.previousStock)} →{" "}
                      {Number(movement.newStock)}
                    </span>
                    <span className="block text-[11px] text-slate-400">
                      {new Date(movement.createdAt).toLocaleDateString("es-VE", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {imageLimits ? (
        <ProductImagesCard
          productId={product.id}
          images={product.images ?? []}
          limit={imageLimits.product}
          onChanged={() => void refreshDetail()}
        />
      ) : null}

      {planModules.includes("PRESENTATIONS") ? (
        <>
          <PresentationsCard productId={product.id} product={product} />
          <ProductPackagesCard productId={product.id} product={product} />
        </>
      ) : (
        <section className={`rounded-2xl p-5 ${CARD} border-dashed border-[#261a66]/20 dark:border-white/15`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#ef5f18]" /> Colores y Presentaciones
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Los colores y las presentaciones del producto (docenas, bolsas, paquetes) requieren el plan Avanzado o Negocio.
              </p>
            </div>
            <Link
              href="/dashboard/planes"
              className={`text-xs px-3.5 py-2 font-medium shrink-0 text-center ${CTA_BRASS}`}
            >
              Mejorar plan
            </Link>
          </div>
        </section>
      )}

      {dialog}
    </div>
  );
}
