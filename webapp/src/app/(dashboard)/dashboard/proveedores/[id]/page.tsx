"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Loader2,
  Mail,
  MapPin,
  PackagePlus,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  StickyNote,
  Trash2,
  User,
  X,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { Tabs } from "@/shared/components/organisms/Tabs";
import type { TabEntry } from "@/shared/components/organisms/Tabs/Tabs.types";
import { ConfirmDialog } from "@/shared/components/molecules/ConfirmDialog";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import { formatMoneyUSD } from "@/shared/lib/format";
import { formatBsEquivalent, useBcvRate } from "@/shared/hooks/useBcvRate";
import {
  BRASS_DOT,
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  GLASS,
  INPUT,
  LABEL_SM,
} from "@/shared/lib/maison-style";
import { SupplierEndpoints } from "@/features/suppliers/services/suppliers.endpoints";
import { SupplierLocationsCard } from "@/features/suppliers/components/SupplierLocationsCard";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import type { Product } from "@/features/products/types/product.type";
import { PurchaseEndpoints } from "@/features/purchases/services/purchases.endpoints";
import { PurchaseReturnModal } from "@/features/purchases/components/PurchaseReturnModal";
import type {
  CreatePurchasePayload,
  Purchase,
} from "@/features/purchases/types/purchase.type";
import type {
  Supplier,
  SupplierBalance,
} from "@/features/suppliers/types/supplier.type";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function IdentityRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="mt-0.5 shrink-0 text-slate-400" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="text-sm text-[#0f0a26] dark:text-slate-100 break-words">
          {value}
        </p>
      </div>
    </div>
  );
}

/**
 * Supplier ficha (makeover S1 + S3): identity, payable balance, map
 * locations and the delete action with confirmation — the backend rejects
 * suppliers with purchases, and that message is surfaced via toast.
 */
type Paged<T> = { list: T[]; total: number };

/** One editable line of the supplier income form. */
interface IncomeLine {
  productId: string;
  quantity: string;
  unitCostUSD: string;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function SupplierDetailPage() {
  const params = useParams();
  const supplierId = params?.id as string | undefined;
  const router = useRouter();
  const { addToast } = useToastStore();

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [balance, setBalance] = useState<SupplierBalance | null>(null);
  const rateBcv = useBcvRate();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [supplied, setSupplied] = useState<Product[]>([]);
  const [candidates, setCandidates] = useState<Product[]>([]);
  const [linkQuery, setLinkQuery] = useState<string>("");
  const [linkSelection, setLinkSelection] = useState<string[]>([]);

  // --- Cuentas por pagar / ingreso de mercancía -----------------------------
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchasesLoading, setPurchasesLoading] = useState<boolean>(false);
  const [showIncomeForm, setShowIncomeForm] = useState<boolean>(false);
  const [incomeLines, setIncomeLines] = useState<IncomeLine[]>([
    { productId: "", quantity: "1", unitCostUSD: "" },
  ]);
  const [incomeDate, setIncomeDate] = useState<string>(todayISO());
  const [incomeNotes, setIncomeNotes] = useState<string>("");
  const [receiveNow, setReceiveNow] = useState<boolean>(true);
  const [incomeSaving, setIncomeSaving] = useState<boolean>(false);
  const [returnTarget, setReturnTarget] = useState<Purchase | null>(null);

  const refreshBalance = useCallback(async () => {
    if (!supplierId) return;
    try {
      const { data: balanceData } = await apiClient.get<SupplierBalance>(
        SupplierEndpoints.balance(supplierId),
      );
      setBalance(balanceData);
    } catch {
      // The card keeps the last known balance.
    }
  }, [supplierId]);

  const bootstrap = useCallback(async () => {
    if (!supplierId) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<Supplier>(
        SupplierEndpoints.detail(supplierId),
      );
      setSupplier(data);
      await refreshBalance();
    } catch (loadError) {
      setError(apiMessage(loadError, "No se pudo cargar el proveedor."));
    } finally {
      setLoading(false);
    }
  }, [supplierId, refreshBalance]);

  const loadProducts = useCallback(async () => {
    if (!supplierId) return;
    try {
      const [linked, all] = await Promise.all([
        apiClient
          .get<Paged<Product>>(ProductEndpoints.list, {
            params: { supplierId, limit: 200 },
          })
          .then((r) => r.data.list ?? []),
        apiClient
          .get<Paged<Product>>(ProductEndpoints.list, {
            params: { limit: 200 },
          })
          .then((r) => r.data.list ?? []),
      ]);
      setSupplied(linked);
      // Candidatos: todo lo que NO esté ya con este proveedor (cambiar de
      // proveedor es un movimiento legítimo del negocio).
      setCandidates(all.filter((row) => row.supplierId !== supplierId));
    } catch {
      setSupplied([]);
      setCandidates([]);
    }
  }, [supplierId]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const loadPurchases = useCallback(async () => {
    if (!supplierId) return;
    setPurchasesLoading(true);
    try {
      const { data } = await apiClient.get<Paged<Purchase>>(
        PurchaseEndpoints.list,
        { params: { supplierId, limit: 25 } },
      );
      setPurchases(data.list ?? []);
    } catch {
      setPurchases([]);
    } finally {
      setPurchasesLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  const incomeTotal = incomeLines.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    const cost = Number(line.unitCostUSD);
    return Number.isFinite(quantity) && Number.isFinite(cost)
      ? sum + quantity * cost
      : sum;
  }, 0);

  const updateIncomeLine = (index: number, patch: Partial<IncomeLine>) =>
    setIncomeLines((lines) =>
      lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );

  const addIncomeLine = () =>
    setIncomeLines((lines) => [
      ...lines,
      { productId: "", quantity: "1", unitCostUSD: "" },
    ]);

  const removeIncomeLine = (index: number) =>
    setIncomeLines((lines) =>
      lines.length === 1 ? lines : lines.filter((_, i) => i !== index),
    );

  const resetIncomeForm = () => {
    setIncomeLines([{ productId: "", quantity: "1", unitCostUSD: "" }]);
    setIncomeDate(todayISO());
    setIncomeNotes("");
  };

  const submitIncome = () => {
    if (!supplierId) return;
    const items = incomeLines
      .filter((line) => line.productId)
      .map((line) => {
        const product = supplied.find((row) => row.id === line.productId);
        return {
          productId: line.productId,
          productName: product?.name ?? "Producto",
          quantity: Number(line.quantity),
          unitCostUSD: Number(line.unitCostUSD),
        };
      });
    if (items.length === 0) {
      addToast({
        type: "warning",
        title: "Cuentas por pagar",
        message: "Agregá al menos un producto del proveedor.",
      });
      return;
    }
    const invalid = items.find(
      (item) =>
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isFinite(item.unitCostUSD) ||
        item.unitCostUSD < 0,
    );
    if (invalid) {
      addToast({
        type: "warning",
        title: "Cuentas por pagar",
        message: `Revisá la cantidad y el costo de "${invalid.productName}".`,
      });
      return;
    }

    const payload: CreatePurchasePayload = {
      supplierId,
      issueDate: incomeDate || undefined,
      items,
      ...(incomeNotes.trim() ? { notes: incomeNotes.trim() } : {}),
    };

    setIncomeSaving(true);
    void (async () => {
      try {
        const { data: created } = await apiClient.post<Purchase>(
          PurchaseEndpoints.list,
          payload,
        );
        if (receiveNow) {
          await apiClient.post(PurchaseEndpoints.receive(created.id));
        }
        addToast({
          type: "success",
          title: "Cuentas por pagar",
          message: receiveNow
            ? "Ingreso registrado y mercancía sumada al inventario."
            : "Cuenta por pagar registrada. La mercancía queda pendiente de recibir.",
        });
        resetIncomeForm();
        setShowIncomeForm(false);
        await Promise.all([
          loadPurchases(),
          receiveNow ? bootstrap() : Promise.resolve(),
          receiveNow ? loadProducts() : Promise.resolve(),
        ]);
      } catch (error) {
        addToast({
          type: "error",
          title: "Cuentas por pagar",
          message: apiMessage(error, "No se pudo registrar el ingreso."),
        });
      } finally {
        setIncomeSaving(false);
      }
    })();
  };

  const linkProducts = (productIds: string[]) => {
    if (!supplierId || productIds.length === 0) return;
    setBusy(true);
    void (async () => {
      try {
        const { data } = await apiClient.post<Product[]>(
          SupplierEndpoints.suppliedProducts(supplierId),
          { productIds },
        );
        setSupplied(data);
        setCandidates((rows) =>
          rows.filter((row) => !productIds.includes(row.id)),
        );
        setLinkSelection([]);
        addToast({
          type: "success",
          title: "Proveedores",
          message:
            productIds.length === 1
              ? "Producto vinculado."
              : `${productIds.length} productos vinculados.`,
        });
      } catch (linkError) {
        addToast({
          type: "error",
          title: "Proveedores",
          message: apiMessage(linkError, "No se pudo vincular el producto."),
        });
      } finally {
        setBusy(false);
      }
    })();
  };

  const unlinkProduct = (productId: string) => {
    if (!supplierId) return;
    setBusy(true);
    void (async () => {
      try {
        await apiClient.delete(
          SupplierEndpoints.suppliedProduct(supplierId, productId),
        );
        await loadProducts();
        addToast({
          type: "success",
          title: "Proveedores",
          message: "Producto desvinculado.",
        });
      } catch (unlinkError) {
        addToast({
          type: "error",
          title: "Proveedores",
          message: apiMessage(unlinkError, "No se pudo desvincular."),
        });
      } finally {
        setBusy(false);
      }
    })();
  };

  const handleDelete = () => {
    if (!supplier) return;
    setBusy(true);
    void (async () => {
      try {
        await apiClient.delete(SupplierEndpoints.detail(supplier.id));
        addToast({
          type: "success",
          title: "Proveedores",
          message: "Proveedor eliminado.",
        });
        router.push("/dashboard/proveedores");
      } catch (deleteError) {
        addToast({
          type: "error",
          title: "Proveedores",
          message: apiMessage(deleteError, "No se pudo eliminar."),
        });
      } finally {
        setBusy(false);
        setConfirmDelete(false);
      }
    })();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="max-w-2xl mx-auto my-12 space-y-4 text-center">
        <div className="flex justify-center text-red-500">
          <AlertCircle size={48} />
        </div>
        <h3 className="text-lg font-bold text-red-800 dark:text-red-300">
          No se pudo cargar el proveedor
        </h3>
        <p className="text-red-600 dark:text-red-400">
          {error || "Proveedor no encontrado."}
        </p>
        <InternalLink
          href="/dashboard/proveedores"
          variant="hover"
          className="text-sm text-slate-500 hover:text-[#0f0a26] dark:hover:text-slate-100 inline-flex items-center gap-1.5"
        >
          <ArrowLeft size={16} />
          Volver a proveedores
        </InternalLink>
      </div>
    );
  }

  const addressLine = [supplier.address, supplier.city, supplier.state]
    .filter(Boolean)
    .join(" · ");

  const tabItems: TabEntry[] = [
    {
      label: "Resumen",
      value: "resumen",
      icon: User,
      content: (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className={`rounded-xl ${CARD}`}>
              <div className={CARD_HEADER}>
                <h3 className="font-semibold text-[15px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                  Datos de contacto
                </h3>
              </div>
              <div className="px-5 py-2 divide-y divide-[#261a66]/8 dark:divide-white/5">
                <IdentityRow
                  icon={<User className="h-4 w-4" />}
                  label="Contacto"
                  value={supplier.contactName ?? "—"}
                />
                <IdentityRow
                  icon={<Mail className="h-4 w-4" />}
                  label="Correo"
                  value={supplier.email ?? "—"}
                />
                <IdentityRow
                  icon={<Phone className="h-4 w-4" />}
                  label="Teléfono"
                  value={supplier.phone ?? "—"}
                />
                <IdentityRow
                  icon={<MapPin className="h-4 w-4" />}
                  label="Dirección"
                  value={addressLine || "—"}
                />
              </div>
              {supplier.notes ? (
                <div className="px-5 py-3 border-t border-[#150f2b]/12 dark:border-white/10">
                  <IdentityRow
                    icon={<StickyNote className="h-4 w-4" />}
                    label="Notas"
                    value={supplier.notes}
                  />
                </div>
              ) : null}
            </div>

            <div className={`rounded-xl ${CARD}`}>
              <div className={CARD_HEADER}>
                <h3 className="font-semibold text-[15px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                  Cuenta por pagar
                </h3>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  USD
                </span>
              </div>
              {balance ? (
                <div className="px-5 py-3 space-y-2 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-slate-500 dark:text-slate-400">
                      Pagado / Total
                    </span>
                    <span className="text-right font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                      {formatMoneyUSD(Number(balance.paidUSD))} /{" "}
                      {formatMoneyUSD(Number(balance.totalUSD))}
                    </span>
                  </div>
                  {Number(balance.returnedUSD ?? 0) > 0 ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">
                        Devuelto
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMoneyUSD(Number(balance.returnedUSD))}
                      </span>
                    </div>
                  ) : null}
                  {Number(balance.creditUSD ?? 0) > 0 ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">
                        Saldo a favor
                      </span>
                      <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatMoneyUSD(Number(balance.creditUSD))}
                      </span>
                    </div>
                  ) : null}
                  {formatBsEquivalent(Number(balance.totalUSD), rateBcv) ? (
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">
                        Total en Bs
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        ≈ {formatBsEquivalent(Number(balance.totalUSD), rateBcv)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-3 border-t border-[#261a66]/10 dark:border-white/10 pt-2">
                    <span className="font-medium text-[#0f0a26] dark:text-slate-100">
                      Pendiente
                    </span>
                    <div className="text-right">
                      <span className="block font-mono tabular-nums text-base font-semibold text-amber-600 dark:text-amber-400">
                        {formatMoneyUSD(Number(balance.currentBalanceUSD))}
                      </span>
                      {formatBsEquivalent(
                        Number(balance.currentBalanceUSD),
                        rateBcv,
                      ) ? (
                        <span className="block font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          ≈{" "}
                          {formatBsEquivalent(
                            Number(balance.currentBalanceUSD),
                            rateBcv,
                          )}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">
                  Sin saldo cargado.
                </p>
              )}
            </div>
          </div>

          <SupplierLocationsCard supplierId={supplier.id} />

          <div className={`rounded-3xl px-5 py-4 ${GLASS}`}>
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Las compras de este proveedor viven en la pestaña Cuentas por
              pagar · la deuda se calcula desde sus facturas y pagos
            </p>
          </div>
        </div>
      ),
    },
    {
      label: "Productos",
      value: "productos",
      icon: PackagePlus,
      content: (
        <div className={`rounded-3xl p-6 ${GLASS}`}>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-50">
              Productos que provee
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              {supplied.length} vinculados
            </span>
          </div>

          {supplied.length === 0 ? (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
              Todavía no hay productos vinculados con este proveedor. Elegí
              del catálogo de abajo los que te provee.
            </p>
          ) : (
            <ul className="mb-4 divide-y divide-[#150f2b]/10 dark:divide-white/10">
              {supplied.map((product) => (
                <li
                  key={product.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0f0a26] dark:text-slate-100 truncate">
                      {product.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {product.sku} · stock {Number(product.stock)}{" "}
                      {product.unit}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => unlinkProduct(product.id)}
                    className="text-xs font-semibold text-red-500 hover:underline shrink-0"
                  >
                    Desvincular
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-[#261a66]/10 dark:border-white/10 pt-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-[#0f0a26] dark:text-slate-100">
                Productos del catálogo
              </p>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                {linkSelection.length} elegido(s)
              </span>
            </div>

            {candidates.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Todos los productos del catálogo ya están vinculados a un
                proveedor.
              </p>
            ) : (
              <>
                <input
                  type="search"
                  value={linkQuery}
                  onChange={(event) => setLinkQuery(event.target.value)}
                  placeholder="Buscar producto por nombre o SKU…"
                  className={`${INPUT}`}
                />
                <ul className="max-h-64 overflow-y-auto rounded-xl border border-[#261a66]/10 dark:border-white/10 divide-y divide-[#150f2b]/8 dark:divide-white/5">
                  {candidates
                    .filter((product) => {
                      const term = linkQuery.trim().toLowerCase();
                      if (!term) return true;
                      return `${product.name} ${product.sku}`
                        .toLowerCase()
                        .includes(term);
                    })
                    .map((product) => (
                      <li
                        key={product.id}
                        className="flex items-center gap-3 px-3 py-2"
                      >
                        <input
                          type="checkbox"
                          className="accent-[#ef5f18]"
                          checked={linkSelection.includes(product.id)}
                          onChange={(event) =>
                            setLinkSelection((current) =>
                              event.target.checked
                                ? [...current, product.id]
                                : current.filter((id) => id !== product.id),
                            )
                          }
                        />
                        <span className="flex-1 min-w-0 text-sm text-[#0f0a26] dark:text-slate-100 truncate">
                          {product.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {product.sku}
                        </span>
                        <span className="hidden sm:inline font-mono text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                          {Number(product.stock)} {product.unit}
                        </span>
                      </li>
                    ))}
                </ul>
                <button
                  type="button"
                  disabled={busy || linkSelection.length === 0}
                  onClick={() => linkProducts(linkSelection)}
                  className={`px-4 py-2 text-sm ${CTA_BRASS}`}
                >
                  <Check className="h-4 w-4" />
                  Vincular seleccionados
                </button>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      label: "Cuentas por pagar",
      value: "compras",
      icon: Receipt,
      content: (
        <div className="space-y-6">
          <div className={`rounded-2xl p-5 space-y-4 ${CARD}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0f0a26] dark:text-slate-100">
                  Registrar ingreso
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  Cargá los productos que llegaron del proveedor. Se crea la
                  cuenta por pagar y, si querés, se suma el stock.
                </p>
              </div>
              {!showIncomeForm ? (
                <button
                  type="button"
                  onClick={() => setShowIncomeForm(true)}
                  className={`px-4 py-2 text-sm ${CTA_BRASS}`}
                >
                  <PackagePlus className="h-4 w-4" /> Registrar ingreso
                </button>
              ) : null}
            </div>

            {showIncomeForm ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <label className={`${LABEL_SM} font-medium`}>
                    Fecha
                    <input
                      type="date"
                      value={incomeDate}
                      onChange={(event) => setIncomeDate(event.target.value)}
                      className={`mt-1 ${INPUT}`}
                    />
                  </label>
                  <label className={`${LABEL_SM} font-medium`}>
                    Notas (opcional)
                    <input
                      type="text"
                      value={incomeNotes}
                      onChange={(event) => setIncomeNotes(event.target.value)}
                      placeholder="Factura, remisión, observaciones…"
                      className={`mt-1 ${INPUT}`}
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  {incomeLines.map((line, index) => (
                    <div
                      key={index}
                      className="grid items-end gap-2 sm:grid-cols-[1fr_100px_140px_auto]"
                    >
                      <label className={`${LABEL_SM} font-medium`}>
                        Producto
                        <select
                          value={line.productId}
                          onChange={(event) => {
                            const productId = event.target.value;
                            const product = supplied.find(
                              (row) => row.id === productId,
                            );
                            updateIncomeLine(index, {
                              productId,
                              ...(product && !line.unitCostUSD
                                ? { unitCostUSD: String(product.costPriceUSD) }
                                : {}),
                            });
                          }}
                          className={`mt-1 ${INPUT}`}
                        >
                          <option value="">Elegí un producto…</option>
                          {supplied.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} ({product.sku})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={`${LABEL_SM} font-medium`}>
                        Cantidad
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.quantity}
                          onChange={(event) =>
                            updateIncomeLine(index, {
                              quantity: event.target.value,
                            })
                          }
                          className={`mt-1 ${INPUT}`}
                        />
                      </label>
                      <label className={`${LABEL_SM} font-medium`}>
                        Costo USD
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitCostUSD}
                          onChange={(event) =>
                            updateIncomeLine(index, {
                              unitCostUSD: event.target.value,
                            })
                          }
                          placeholder="0.00"
                          className={`mt-1 ${INPUT}`}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => removeIncomeLine(index)}
                        disabled={incomeLines.length === 1}
                        className="mb-0.5 inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-red-500/20 text-red-500 transition-colors hover:bg-red-500/10 disabled:opacity-30"
                        title="Quitar línea"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addIncomeLine}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c24a10] hover:underline dark:text-[#ffb594]"
                  >
                    <Plus className="h-4 w-4" /> Agregar línea
                  </button>
                </div>

                {supplied.length === 0 ? (
                  <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    Primero vinculá productos en la pestaña Productos.
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#261a66]/10 dark:border-white/10 pt-3">
                  <label className="flex items-center gap-2 text-sm text-[#0f0a26] dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={receiveNow}
                      onChange={(event) => setReceiveNow(event.target.checked)}
                      className="h-4 w-4 rounded border-[#261a66]/30"
                    />
                    Sumar al inventario ahora
                  </label>
                  <p className="font-mono text-base font-semibold text-[#0f0a26] dark:text-slate-100">
                    Total: {formatMoneyUSD(incomeTotal)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={submitIncome}
                    disabled={incomeSaving || supplied.length === 0}
                    className={`px-4 py-2 text-sm ${CTA_BRASS}`}
                  >
                    {incomeSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    Guardar ingreso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowIncomeForm(false);
                      resetIncomeForm();
                    }}
                    className={BTN_GHOST}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className={`rounded-2xl overflow-hidden ${CARD}`}>
            <div className={CARD_HEADER}>
              <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
                Compras e ingresos
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                {purchases.length} registro(s)
              </span>
            </div>
            {purchasesLoading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
              </div>
            ) : purchases.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400">
                Todavía no hay compras registradas con este proveedor.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="h-9 font-mono text-[12px] font-medium uppercase tracking-[0.07em] text-base-content/55 border-b border-base-300">
                      <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                        Número
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                        Fecha
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                        Pagado / Total
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                        Estado
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                        Pago
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchases.map((purchase) => (
                      <tr
                        key={purchase.id}
                        className="border-b border-base-300/70 last:border-0 hover:bg-secondary/[0.02] transition-colors"
                      >
                        <td className="px-3.5 py-2.5 font-medium text-[#0f0a26] dark:text-slate-100">
                          {purchase.purchaseNumber}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {new Date(purchase.issueDate).toLocaleDateString(
                            "es-VE",
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                          <span className="block">
                            {formatMoneyUSD(Number(purchase.paidUSD ?? 0))} /{" "}
                            {formatMoneyUSD(Number(purchase.totalUSD))}
                          </span>
                          {formatBsEquivalent(
                            Number(purchase.totalUSD),
                            rateBcv,
                          ) ? (
                            <span className="block text-[10px] text-slate-400">
                              ≈{" "}
                              {formatBsEquivalent(
                                Number(purchase.totalUSD),
                                rateBcv,
                              )}
                            </span>
                          ) : null}
                          {Number(purchase.returnedUSD ?? 0) > 0 ? (
                            <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                              Devuelto{" "}
                              {formatMoneyUSD(Number(purchase.returnedUSD))}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                              purchase.status === "RECEIVED"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : purchase.status === "CANCELLED"
                                  ? "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {purchase.status === "RECEIVED"
                              ? "Recibida"
                              : purchase.status === "CANCELLED"
                                ? "Cancelada"
                                : "Pendiente"}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                          {purchase.paymentStatus === "PAID"
                            ? "Pagada"
                            : purchase.paymentStatus === "PARTIAL"
                              ? "Parcial"
                              : "Sin pagar"}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {purchase.status === "RECEIVED" ? (
                            <button
                              type="button"
                              onClick={() => setReturnTarget(purchase)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 px-2.5 py-1.5 text-xs font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Devolver
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <PageHeader
        eyebrow={
          <>
            <span>Proveedores</span>
            <span className={BRASS_DOT} aria-hidden />
            <span>Ficha</span>
            <span className={BRASS_DOT} aria-hidden />
            <span
              className={
                supplier.isActive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-400"
              }
            >
              {supplier.isActive ? "Activo" : "Inactivo"}
            </span>
          </>
        }
        title={supplier.name}
        description={
          supplier.taxId ? (
            <span className="font-mono">
              RIF / Documento: {supplier.taxId}
            </span>
          ) : undefined
        }
        back={{ href: "/dashboard/proveedores", label: "Volver a proveedores" }}
        actions={
          <>
            <InternalLink
              href={`/dashboard/proveedores/${supplier.id}/editar`}
              className={`${BTN_GHOST} no-underline`}
            >
              <Pencil className="h-4 w-4" /> Editar
            </InternalLink>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-300/70 dark:border-red-500/30 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" /> Eliminar
            </button>
          </>
        }
      />

      <Tabs items={tabItems} defaultValue="resumen" variant="lifted" />

      {returnTarget ? (
        <PurchaseReturnModal
          purchaseId={returnTarget.id}
          purchaseNumber={returnTarget.purchaseNumber}
          onClose={() => setReturnTarget(null)}
          onReturned={() => {
            setReturnTarget(null);
            void loadPurchases();
            void refreshBalance();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        title={`¿Eliminar ${supplier.name}?`}
        description="Si el proveedor tiene compras, el backend va a rechazar la eliminación."
        confirmLabel="Eliminar"
        tone="danger"
        loading={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
