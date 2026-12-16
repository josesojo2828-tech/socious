"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  Loader2,
  MessageCircle,
  Pencil,
  PlusCircle,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { SectionRow } from "@/shared/components/molecules/SectionCard";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { AmountEquivalents } from "@/shared/components/atoms/AmountEquivalents";
import { CasheaLogo } from "@/shared/components/atoms/CasheaLogo";
import {
  BTN_GHOST,
  CARD,
  CARD_HEADER,
  CTA_BRASS,
  INPUT,
} from "@/shared/lib/maison-style";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import type { Product } from "@/features/products/types/product.type";
import { PaymentMethodEndpoints } from "@/features/payment-method/services/payment-method.endpoints";
import { ClientEndpoints } from "@/features/clients/services/clients.endpoints";
import type { Sale } from "@/features/sales/types/sale.type";
import {
  buildReturnPayload,
  itemReturnBreakdown,
  paymentStatusLabel,
  returnableQuantity,
} from "@/features/sales/lib/sales-list";
import {
  addItemLineTotal,
  buildAddItemsPayload,
  createAddItemLine,
  type AddItemLine,
} from "@/features/sales/lib/sale-items";
import { todayISO } from "@/features/cash/lib/cash-form";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";

interface Paged<T> {
  list: T[];
  total: number;
  totalPages: number;
}

interface PaymentOption {
  code: string;
  label: string;
  currency: "USD" | "VES" | "USDT";
}

interface SaleReturnWithItems {
  items?: { saleItemId?: string | null; quantity: string | number }[];
}

interface ClientOption {
  id: string;
  name: string;
}

/** Pills del cobro, en el lenguaje de borde/tono de las demás listas. */
const PAYMENT_TONE: Record<string, string> = {
  PAID: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
  PARTIAL: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
  UNPAID: "bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400",
};

/** Cuerpo de INPUT para controles en línea (sin el ancho completo). */
const INLINE_INPUT =
  "rounded-xl border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-2 text-sm text-[#0f0a26] dark:text-slate-100";

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

function formatQty(value: number): string {
  return value.toLocaleString("es-VE", { maximumFractionDigits: 2 });
}

const PRODUCT_PAGE_SIZE = 100;
const PRODUCT_FETCH_CAP = 1000;

/** Same catalog endpoint/params the POS uses, paged until it is exhausted. */
async function fetchCatalogProducts(): Promise<Product[]> {
  const all: Product[] = [];
  for (let page = 1; all.length < PRODUCT_FETCH_CAP; page += 1) {
    const { data } = await apiClient.get<{ list: Product[] }>(
      ProductEndpoints.list,
      { params: { limit: PRODUCT_PAGE_SIZE, page } },
    );
    all.push(...data.list);
    if (data.list.length < PRODUCT_PAGE_SIZE) break;
  }
  return all;
}

/**
 * Sale detail (S6/S13) as its own page: loads the sale by id, then shows its
 * payments, cancellation and returns. Every action refetches the sale and its
 * returns so the badges, balance and returnable quantities stay truthful.
 */
export function SaleDetailView({ saleId }: { saleId?: string }) {
  const { addToast } = useToastStore();

  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const [methods, setMethods] = useState<PaymentOption[]>([]);

  const [payAmount, setPayAmount] = useState<string>("");
  const [payMethod, setPayMethod] = useState<string>("");
  const [payCurrency, setPayCurrency] = useState<"USD" | "VES" | "USDT">("USD");
  const [payDate, setPayDate] = useState<string>(() => todayISO());

  const [returning, setReturning] = useState<boolean>(false);
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState<string>("");
  const [returnReasons, setReturnReasons] = useState<string[]>([]);
  const [reasonChoice, setReasonChoice] = useState<string>("");
  const [returnable, setReturnable] = useState<Record<string, number>>({});

  const [cancelOpen, setCancelOpen] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>("");

  const [clientModalOpen, setClientModalOpen] = useState<boolean>(false);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [clientsLoading, setClientsLoading] = useState<boolean>(false);
  const [clientQuery, setClientQuery] = useState<string>("");
  const [selectedClientId, setSelectedClientId] = useState<string>("");

  /** Condonar el saldo pendiente (no es un cobro). */
  const [waiveOpen, setWaiveOpen] = useState<boolean>(false);
  const [waiveConcept, setWaiveConcept] = useState<string>("");
  const [waiveBusy, setWaiveBusy] = useState<boolean>(false);

  /** Add products to an active sale (POST /api/sales/:id/items). */
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [productQuery, setProductQuery] = useState<string>("");
  const [addLines, setAddLines] = useState<AddItemLine[]>([]);

  /**
   * Current rate snapshot. An abono is valued with the rate in force the day
   * it happens, so the pending balance and the client-side guard quote with
   * these, not with the rate frozen on the sale.
   */
  const [liveRates, setLiveRates] = useState<{
    rateBcv: number;
    rateUsdt: number;
  } | null>(null);
  /** Which currency equivalents the tenant chose to show. */
  const [currencies, setCurrencies] = useState<{
    showUSD: boolean;
    showVES: boolean;
    showUSDT: boolean;
    showBCV: boolean;
  }>({ showUSD: true, showVES: true, showUSDT: true, showBCV: true });

  /** What has been collected and what is still owed, in USD. */
  const paidUSD = (sale?.payments ?? []).reduce(
    (sum, payment) => sum + Number(payment.amountUSD),
    0,
  );
  const returnedTotalUSD =
    Math.round(
      (sale?.returns ?? []).reduce(
        (sum, ref) => sum + Number(ref.totalUSD || 0),
        0,
      ) * 100,
    ) / 100;
  const remainingUSD = sale
    ? Math.max(
        0,
        Math.round(
          (Number(sale.totalUSD) -
            paidUSD -
            Number(sale.waivedUSD ?? 0) -
            returnedTotalUSD) *
            100,
        ) / 100,
      )
    : 0;

  useEffect(() => {
    let alive = true;
    void apiClient
      .get<{ rateBcv: number | string; rateUsdt: number | string }>(
        ExchangeEndpoints.latest,
      )
      .then(({ data }) => {
        if (!alive) return;
        const rateBcv = Number(data?.rateBcv) || 0;
        const rateUsdt = Number(data?.rateUsdt) || 0;
        if (rateBcv > 0) setLiveRates({ rateBcv, rateUsdt: rateUsdt || 1 });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void getTenantSettings()
      .then((current) => {
        setReturnReasons(current.returns?.reasons ?? []);
        setCurrencies({
          showUSD: current.currencies?.showUSD !== false,
          showVES: current.currencies?.showVES !== false,
          showUSDT: current.currencies?.showUSDT !== false,
          showBCV: current.currencies?.showBCV !== false,
        });
      })
      .catch(() => setReturnReasons([]));
  }, []);

  useEffect(() => {
    void apiClient
      .get<PaymentOption[]>(PaymentMethodEndpoints.options)
      .then(({ data }) => {
        setMethods(data);
        if (data[0]) {
          setPayMethod(data[0].code);
          setPayCurrency(data[0].currency);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!clientModalOpen) return;
    let alive = true;
    setClientsLoading(true);
    void apiClient
      .get<Paged<ClientOption>>(ClientEndpoints.list, {
        params: { page: 1, limit: 100 },
      })
      .then(({ data }) => {
        if (alive) setClients(data.list ?? []);
      })
      .catch(() => {
        if (alive) {
          setClients([]);
          addToast({
            type: "error",
            title: "Cliente",
            message: "No se pudieron cargar los clientes.",
          });
        }
      })
      .finally(() => {
        if (alive) setClientsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [clientModalOpen, addToast]);

  const filteredClients = useMemo(() => {
    const term = clientQuery.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter((client) =>
      client.name.toLowerCase().includes(term),
    );
  }, [clients, clientQuery]);

  /** Sale lines already returned, summed by sale item id (S13). */
  const fetchReturnedByLine = useCallback(
    async (id: string): Promise<Record<string, number>> => {
      const returnPage = await apiClient
        .get<Paged<SaleReturnWithItems>>(SaleEndpoints.returnsOfSale(id))
        .catch(() => ({
          data: { list: [], total: 0, totalPages: 1 } as Paged<SaleReturnWithItems>,
        }));

      const returnedByLine: Record<string, number> = {};
      for (const saleReturn of returnPage.data.list) {
        for (const item of saleReturn.items ?? []) {
          if (!item.saleItemId) continue;
          returnedByLine[item.saleItemId] =
            (returnedByLine[item.saleItemId] ?? 0) + Number(item.quantity);
        }
      }
      return returnedByLine;
    },
    [],
  );

  const reload = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!saleId) {
        setLoading(false);
        setError("Venta no encontrada.");
        return;
      }
      if (!options?.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [detail, returnedByLine] = await Promise.all([
          apiClient
            .get<Sale>(SaleEndpoints.detail(saleId))
            .then((response) => response.data),
          fetchReturnedByLine(saleId),
        ]);
        setSale(detail);
        const remaining: Record<string, number> = {};
        for (const line of detail.items ?? []) {
          remaining[line.id] = returnableQuantity(line, returnedByLine);
        }
        setReturnable(remaining);
      } catch (loadError) {
        const message = apiMessage(loadError, "No se pudo abrir la venta.");
        if (options?.silent) {
          addToast({ type: "error", title: "Venta", message });
        } else {
          setError(message);
        }
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [saleId, fetchReturnedByLine, addToast],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  // Only an active (COMPLETED) sale can receive new products.
  useEffect(() => {
    if (sale?.status !== "COMPLETED") return;
    let alive = true;
    setCatalogLoading(true);
    void fetchCatalogProducts()
      .then((list) => {
        if (alive) setCatalog(list);
      })
      .catch(() => {
        if (alive) {
          addToast({
            type: "error",
            title: "Agregar productos",
            message: "No se pudieron cargar los productos.",
          });
        }
      })
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [sale?.status, addToast]);

  const filteredCatalog = useMemo(() => {
    const term = productQuery.trim().toLowerCase();
    if (!term) return catalog;
    return catalog.filter((product) =>
      [product.name, product.sku, product.barcode ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [catalog, productQuery]);

  const addLinesTotal = useMemo(
    () => addLines.reduce((sum, line) => sum + addItemLineTotal(line), 0),
    [addLines],
  );

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const openReturns = useCallback(async () => {
    if (!saleId) return;
    await reload({ silent: true });
    setReturnQtys({});
    setReturnReason("");
    setReasonChoice("");
    setReturning(true);
  }, [saleId, reload]);

  const handleAddPayment = () =>
    run(async () => {
      if (!sale) return;
      if (sale.status === "CANCELLED") {
        addToast({
          type: "warning",
          title: "Abono",
          message: "Esta venta está anulada: no se puede abonar.",
        });
        return;
      }
      const amount = Number(payAmount);
      if (!payMethod || !Number.isFinite(amount) || amount <= 0) {
        addToast({
          type: "warning",
          title: "Abono",
          message: "Revisá el monto y el medio de cobro.",
        });
        return;
      }

      // Same converted-USD math the backend applies, so an overpayment is
      // caught before the request and named with the real remaining balance.
      const saleBcv = liveRates?.rateBcv || Number(sale.rateBcv) || 1;
      const saleUsdt = liveRates?.rateUsdt || Number(sale.rateUsdt) || 1;
      const amountUSD =
        payCurrency === "USD"
          ? amount
          : payCurrency === "VES"
            ? amount / saleBcv
            : (amount * saleUsdt) / saleBcv;
      if (amountUSD > remainingUSD + 0.01) {
        addToast({
          type: "warning",
          title: "Abono",
          message: `El abono supera lo que resta de la venta ($${remainingUSD.toFixed(2)}).`,
        });
        return;
      }

      try {
        await apiClient.post(SaleEndpoints.payments(sale.id), {
          amountOriginal: amount,
          currency: payCurrency,
          paymentMethod: payMethod,
          paidAt: new Date(`${payDate}T12:00:00`).toISOString(),
        });
        addToast({ type: "success", title: "Abono", message: "Abono registrado." });
        setPayAmount("");
        await reload({ silent: true });
      } catch (paymentError) {
        addToast({
          type: "error",
          title: "Abono",
          message: apiMessage(paymentError, "No se pudo registrar el abono."),
        });
      }
    });

  const handleWaive = () => {
    if (!sale || remainingUSD <= 0) return;
    setWaiveBusy(true);
    void (async () => {
      try {
        await apiClient.post(SaleEndpoints.waive(sale.id), {
          ...(waiveConcept.trim() ? { concept: waiveConcept.trim() } : {}),
        });
        addToast({
          type: "success",
          title: "Exoneración",
          message: `Se exoneraron $${remainingUSD.toFixed(2)} de ${sale.saleNumber}.`,
        });
        setWaiveOpen(false);
        setWaiveConcept("");
        await reload({ silent: true });
      } catch (waiveError) {
        addToast({
          type: "error",
          title: "Exoneración",
          message: apiMessage(waiveError, "No se pudo exonerar el saldo."),
        });
      } finally {
        setWaiveBusy(false);
      }
    })();
  };

  const handleChangeClient = () =>
    run(async () => {
      if (!sale) return;
      if (!selectedClientId) {
        addToast({
          type: "warning",
          title: "Cliente",
          message: "Seleccioná un cliente.",
        });
        return;
      }
      if (selectedClientId === sale.clientId) {
        setClientModalOpen(false);
        return;
      }

      try {
        await apiClient.patch(SaleEndpoints.updateClient(sale.id), {
          clientId: selectedClientId,
        });
        addToast({
          type: "success",
          title: "Cliente",
          message: "Cliente actualizado.",
        });
        setClientModalOpen(false);
        await reload({ silent: true });
      } catch (changeError) {
        addToast({
          type: "error",
          title: "Cliente",
          message: apiMessage(
            changeError,
            "No se pudo cambiar el cliente de la venta.",
          ),
        });
      }
    });

  const handleCancel = () =>
    run(async () => {
      if (!sale) return;
      const reason = cancelReason.trim();
      if (!reason) {
        addToast({
          type: "warning",
          title: "Anular",
          message: "Indicá el motivo de la anulación.",
        });
        return;
      }

      try {
        await apiClient.post(SaleEndpoints.cancel(sale.id), { reason });
        addToast({
          type: "success",
          title: "Venta anulada",
          message: `${sale.saleNumber} fue anulada.`,
        });
        setCancelOpen(false);
        setCancelReason("");
        await reload({ silent: true });
      } catch (cancelError) {
        addToast({
          type: "error",
          title: "Anular",
          message: apiMessage(cancelError, "No se pudo anular la venta."),
        });
      }
    });

  const handleCreateReturn = () =>
    run(async () => {
      if (!sale) return;

      const selections = Object.entries(returnQtys)
        .map(([saleItemId, quantity]) => ({ saleItemId, quantity }))
        .filter((item) => item.quantity > 0);

      if (selections.length === 0) {
        addToast({
          type: "warning",
          title: "Devolución",
          message: "Marcá la cantidad a devolver.",
        });
        return;
      }

      try {
        const { data } = await apiClient.post<{ returnNumber: string }>(
          SaleEndpoints.createReturn(sale.id),
          buildReturnPayload(
            selections,
            reasonChoice === "__other__" ? returnReason : reasonChoice,
          ),
        );
        addToast({
          type: "success",
          title: "Devolución",
          message: `${data.returnNumber} registrada. El stock y el saldo se ajustaron.`,
        });
        await openReturns();
      } catch (returnError) {
        addToast({
          type: "error",
          title: "Devolución",
          message: apiMessage(returnError, "No se pudo registrar la devolución."),
        });
      }
    });

  const addProduct = (product: Product) => {
    setAddLines((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (existing) {
        return current.map((line) =>
          line.productId === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [...current, createAddItemLine(product)];
    });
  };

  const updateAddLine = (productId: string, patch: Partial<AddItemLine>) => {
    setAddLines((current) =>
      current.map((line) =>
        line.productId === productId ? { ...line, ...patch } : line,
      ),
    );
  };

  const removeAddLine = (productId: string) => {
    setAddLines((current) =>
      current.filter((line) => line.productId !== productId),
    );
  };

  const handleAddItems = () =>
    run(async () => {
      if (!sale || sale.status !== "COMPLETED") return;
      const payload = buildAddItemsPayload(addLines);
      if (payload.items.length === 0) {
        addToast({
          type: "warning",
          title: "Agregar productos",
          message: "Agregá al menos un producto.",
        });
        return;
      }

      try {
        await apiClient.post(SaleEndpoints.items(sale.id), payload);
        addToast({
          type: "success",
          title: "Agregar productos",
          message: `${payload.items.length} artículo(s) agregado(s) a ${sale.saleNumber}.`,
        });
        setAddLines([]);
        setProductQuery("");
        await reload({ silent: true });
      } catch (addError) {
        addToast({
          type: "error",
          title: "Agregar productos",
          message: apiMessage(addError, "No se pudieron agregar los productos."),
        });
      }
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="max-w-2xl mx-auto my-12 space-y-4 text-center">
        <div className="flex justify-center text-red-500">
          <AlertCircle size={48} />
        </div>
        <h3 className="text-lg font-bold text-red-800 dark:text-red-300">
          No se pudo abrir la venta
        </h3>
        <p className="text-red-600 dark:text-red-400">
          {error ?? "Venta no encontrada."}
        </p>
        <InternalLink
          href="/dashboard/ventas"
          variant="hover"
          className="text-sm text-slate-500 hover:text-[#0f0a26] dark:hover:text-slate-100 inline-flex items-center gap-1.5"
        >
          <ArrowLeft size={16} />
          Volver a ventas
        </InternalLink>
      </div>
    );
  }

  const itemBreakdowns = (sale.items ?? []).map((item) => ({
    item,
    ...itemReturnBreakdown(item, sale.returns ?? []),
  }));
  const activeItems = itemBreakdowns.filter((row) => row.remainingQty > 0);
  const returnedItems = itemBreakdowns.filter((row) => row.returnedQty > 0);
  const netTotalUSD = Math.max(
    0,
    Math.round((Number(sale.totalUSD) - returnedTotalUSD) * 100) / 100,
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <InternalLink
        href="/dashboard/ventas"
        variant="hover"
        className="text-sm text-slate-500 dark:text-slate-400 hover:text-[#0f0a26] dark:hover:text-slate-100 flex items-center gap-1.5 no-underline hover:underline w-fit"
      >
        <ArrowLeft size={16} />
        Volver a ventas
      </InternalLink>

      <div className={`rounded-2xl overflow-hidden ${CARD}`}>
        <div className={CARD_HEADER}>
          <div className="min-w-0">
            <h2 className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              {sale.saleNumber} · {new Date(sale.issueDate).toLocaleDateString("es-VE")}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {sale.client?.name
                  ? `Cliente: ${sale.client.name}`
                  : "Venta sin cliente"}
              </p>
              <button
                type="button"
                disabled={sale.status === "CANCELLED"}
                onClick={() => {
                  setSelectedClientId(sale.clientId ?? "");
                  setClientQuery("");
                  setClientModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#261a66]/15 px-2 py-0.5 text-[11px] font-semibold text-[#261a66]/80 transition-colors hover:bg-[#261a66]/[0.05] disabled:opacity-40 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5"
              >
                <Pencil className="h-3 w-3" /> Cambiar
              </button>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {sale.client?.phone ? (
              <a
                href={`https://wa.me/${sale.client.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                  `Hola ${sale.client.name}, te comparto el resumen de ${sale.saleNumber}: total $${Number(sale.totalUSD).toFixed(2)}, abonado $${paidUSD.toFixed(2)}, resta $${remainingUSD.toFixed(2)}.`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#25D366]/40 bg-[#25D366]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#128C4A] transition-colors hover:bg-[#25D366]/20 dark:text-[#4ade80]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            ) : null}
            <span
              className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                PAYMENT_TONE[sale.paymentStatus] ?? PAYMENT_TONE.UNPAID
              }`}
            >
              {paymentStatusLabel(sale.paymentStatus).text}
            </span>
          </div>
        </div>
        <div className="p-5">
          {sale.status === "CANCELLED" ? (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm">
              <p className="font-medium text-red-700 dark:text-red-300">
                Venta anulada
              </p>
              {sale.cancelReason ? (
                <p className="text-xs text-red-700/80 dark:text-red-300/80">
                  Motivo: {sale.cancelReason}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1 mb-4">
            {activeItems.map(({ item, returnedQty, remainingQty, remainingUSD }) => (
              <SectionRow
                key={item.id}
                label={`${formatQty(remainingQty)}${item.product?.unit ? ` ${item.product.unit}` : ""} × ${item.productName}${item.lot?.code ? ` (${item.lot.code})` : ""}`}
                hint={
                  returnedQty > 0
                    ? `$${Number(item.unitPriceUSD).toFixed(2)} · ${formatQty(returnedQty)} devuelto(s)`
                    : `$${Number(item.unitPriceUSD).toFixed(2)}`
                }
              >
                <span className="text-sm font-medium font-mono tabular-nums">
                  ${remainingUSD.toFixed(2)}
                </span>
              </SectionRow>
            ))}
            {activeItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                Todos los productos de esta venta fueron devueltos.
              </p>
            ) : null}

            {returnedItems.length > 0 ? (
              <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
                <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
                  <RotateCcw className="h-3.5 w-3.5" /> Devueltos
                </p>
                {returnedItems.map(({ item, returnedQty, returnedUSD }) => (
                  <SectionRow
                    key={`returned-${item.id}`}
                    label={`${formatQty(returnedQty)}${item.product?.unit ? ` ${item.product.unit}` : ""} × ${item.productName}`}
                    hint="Devuelto"
                  >
                    <span className="text-sm font-medium font-mono tabular-nums text-amber-700 dark:text-amber-300">
                      -${returnedUSD.toFixed(2)}
                    </span>
                  </SectionRow>
                ))}
              </div>
            ) : null}

            <div className="border-t border-[#150f2b]/12 pt-2 dark:border-white/10">
              <SectionRow
                label={returnedTotalUSD > 0 ? "Total neto" : "Total"}
                hint={[
                  currencies.showBCV
                    ? `BCV ${Number(sale.rateBcv).toFixed(2)}`
                    : null,
                  currencies.showUSDT
                    ? `USDT ${Number(sale.rateUsdt).toFixed(2)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                <div className="text-right">
                  <span className="text-base font-semibold font-mono tabular-nums">
                    ${netTotalUSD.toFixed(2)}
                  </span>
                  {returnedTotalUSD > 0 ? (
                    <p className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Original ${Number(sale.totalUSD).toFixed(2)} · devuelto
                      -${returnedTotalUSD.toFixed(2)}
                    </p>
                  ) : null}
                </div>
              </SectionRow>
            </div>
          </div>

          {sale.casheaFinancedUSD != null ? (
            <div className="mb-4 rounded-xl border border-[#ef5f18]/40 bg-[#ef5f18]/8 p-3">
              <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#c24a10]">
                <CasheaLogo size="sm" />
                Cashea · lo financia Cashea, no el cliente
              </p>
              <div className="mt-1 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Inicial
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    ${Number(sale.casheaInitialUSD ?? 0).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Financiado
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    ${Number(sale.casheaFinancedUSD).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">
                    Cuotas
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {sale.casheaInstallmentCount ?? 0} × $
                    {Number(sale.casheaInstallmentUSD ?? 0).toFixed(2)}
                  </span>
                </div>
              </div>
              {sale.casheaFirstDueDate ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Primera cuota{" "}
                  {new Date(sale.casheaFirstDueDate).toLocaleDateString(
                    "es-VE",
                  )}{" "}
                  · después cada 14 días.
                </p>
              ) : null}
            </div>
          ) : null}

          {(sale.payments ?? []).length > 0 ? (
            <div className="mb-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 mb-1">
                Cobros
              </p>
              {(sale.payments ?? []).map((payment) => {
                const paidUSDFromPayment = Number(payment.amountUSD);
                // The payment froze its own BCV/USDT snapshot: use the stored
                // VES amount instead of re-deriving it from the rounded USD
                // (which drifted, e.g. 100 VES showing as Bs 98,44).
                const paymentVes = Number(payment.amountVES);
                const paymentUsdtRate = Number(payment.rateUsdt) || 1;
                const paymentUsdt = paymentVes / paymentUsdtRate;
                return (
                  <SectionRow
                    key={payment.id}
                    label={
                      <span className="flex items-center gap-1.5">
                        {payment.paymentMethod === "CASHEA" ? (
                          <CasheaLogo size="sm" />
                        ) : null}
                        {payment.paymentMethod} · {payment.currency}
                      </span>
                    }
                    hint={[
                      new Date(payment.paidAt).toLocaleDateString("es-VE"),
                      currencies.showUSD
                        ? `≈ $${paidUSDFromPayment.toFixed(2)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <span className="block text-right">
                      <span className="block text-sm font-mono tabular-nums">
                        {Number(payment.amountOriginal).toFixed(2)}{" "}
                        {payment.currency}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {currencies.showVES
                          ? `Bs ${paymentVes.toLocaleString("es-VE", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : null}
                        {currencies.showVES && currencies.showUSDT ? " · " : null}
                        {currencies.showUSDT
                          ? `USDT ${paymentUsdt.toFixed(2)}`
                          : null}
                      </span>
                    </span>
                  </SectionRow>
                );
              })}
            </div>
          ) : (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Todavía sin cobros.</p>
          )}

          {sale.status === "CANCELLED" ? (
            <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
              Venta anulada: no se puede abonar.
            </p>
          ) : sale.paymentStatus === "PAID" ? (
            <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-600 dark:text-emerald-400">
              {Number(sale.waivedUSD ?? 0) > 0
                ? `Venta saldada: se exoneraron $${Number(
                    sale.waivedUSD,
                  ).toFixed(2)}${sale.waiveReason ? ` · ${sale.waiveReason}` : ""}.`
                : "Venta saldada: no hay nada por abonar."}
            </p>
          ) : (
          <div className="rounded-xl border border-[#150f2b]/12 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-950/40">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Abono
              </p>
              <p className="text-sm font-semibold text-[#0f0a26] dark:text-slate-100">
                Resta{" "}
                <span className="font-mono tabular-nums">
                  ${remainingUSD.toFixed(2)}
                </span>
                <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  {currencies.showVES
                    ? `≈ BCV Bs ${(
                        remainingUSD *
                        (liveRates?.rateBcv || Number(sale.rateBcv) || 1)
                      ).toLocaleString("es-VE", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`
                    : null}
                  {currencies.showVES && currencies.showUSDT ? " · " : null}
                  {currencies.showUSDT
                    ? `USDT ${(
                        (remainingUSD *
                          (liveRates?.rateBcv || Number(sale.rateBcv) || 1)) /
                        (liveRates?.rateUsdt || Number(sale.rateUsdt) || 1)
                      ).toFixed(2)}`
                    : null}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <DecimalInput
                mode="money"
                allowEmpty
                value={payAmount}
                onValueChange={setPayAmount}
                placeholder="Monto"
                className={`w-28 font-mono tabular-nums ${INLINE_INPUT}`}
              />
              <span className="inline-flex h-9 items-center rounded-xl border border-[#150f2b]/12 px-3 text-xs font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400">
                {payCurrency}
              </span>
              <select
                value={payMethod}
                onChange={(event) => {
                  const code = event.target.value;
                  setPayMethod(code);
                  const method = methods.find((item) => item.code === code);
                  if (method) setPayCurrency(method.currency);
                }}
                className={INLINE_INPUT}
              >
                {methods.map((method) => (
                  <option key={method.code} value={method.code}>
                    {method.label} ({method.currency})
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
                className={INLINE_INPUT}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddPayment()}
                className={`px-3 py-2 text-sm ${CTA_BRASS}`}
              >
                <PlusCircle className="h-4 w-4" /> Abonar
              </button>
            </div>
            <AmountEquivalents
              amount={Number(payAmount)}
              currency={payCurrency}
              rates={liveRates}
              className="mt-1 text-xs text-slate-500 dark:text-slate-400"
            />
            <p className="mt-2 text-xs text-slate-400">
              La fecha es la del cobro real: un cobro de mayo sobre una venta de
              enero sigue siendo cobro de mayo.
            </p>

            <div className="mt-2 border-t border-[#150f2b]/12 pt-2 dark:border-white/10">
              {waiveOpen ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-2">
                  <input
                    value={waiveConcept}
                    onChange={(event) => setWaiveConcept(event.target.value)}
                    placeholder="Concepto (opcional)"
                    maxLength={500}
                    className={`flex-1 min-w-[180px] ${INLINE_INPUT}`}
                  />
                  <button
                    type="button"
                    disabled={waiveBusy}
                    onClick={handleWaive}
                    className={`px-3 py-2 text-sm ${CTA_BRASS}`}
                  >
                    {waiveBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : null}
                    Exonerar ${remainingUSD.toFixed(2)}
                  </button>
                  <button
                    type="button"
                    disabled={waiveBusy}
                    onClick={() => {
                      setWaiveOpen(false);
                      setWaiveConcept("");
                    }}
                    className={BTN_GHOST}
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setWaiveOpen(true)}
                  className="text-xs font-semibold text-[#c24a10] hover:underline dark:text-[#ffb594]"
                >
                  Exonerar saldo (${remainingUSD.toFixed(2)})
                </button>
              )}
            </div>
          </div>
          )}

          {sale.status === "COMPLETED" ? (
            <div className="mt-4 rounded-xl border border-[#150f2b]/12 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-950/40">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  Agregar productos
                </p>
                <p className="text-[11px] text-slate-400">
                  Sumá artículos a esta venta activa.
                </p>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={productQuery}
                  onChange={(event) => setProductQuery(event.target.value)}
                  placeholder="Buscar producto por nombre, SKU o código"
                  className={`w-full pl-9 pr-3 py-2 ${INPUT}`}
                />
              </div>

              <div className="mt-2 max-h-56 overflow-y-auto">
                {catalogLoading ? (
                  <p className="py-2 text-xs text-slate-400">
                    Cargando productos…
                  </p>
                ) : filteredCatalog.length === 0 ? (
                  <p className="py-2 text-xs text-slate-400">
                    Sin productos para esa búsqueda.
                  </p>
                ) : (
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {filteredCatalog.map((product) => {
                      const stockLabel = product.isService
                        ? "Servicio"
                        : product.madeToOrder
                          ? "Bajo pedido"
                          : `Stock ${Number(product.stock)}${product.unit ? ` ${product.unit}` : ""}`;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => addProduct(product)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#150f2b]/10 bg-white/60 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[#261a66]/[0.05] dark:border-white/10 dark:bg-slate-900/40 dark:hover:bg-white/5"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-[#0f0a26] dark:text-slate-100">
                              {product.name}
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {stockLabel}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                            ${Number(product.salePriceUSD).toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {addLines.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {addLines.map((line) => (
                    <div
                      key={line.productId}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-[#150f2b]/10 bg-white/60 px-2.5 py-2 dark:border-white/10 dark:bg-slate-900/40"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-[#0f0a26] dark:text-slate-100">
                        {line.productName}
                      </span>
                      <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Cant.
                        <DecimalInput
                          mode="quantity"
                          value={line.quantity}
                          onValueChange={(text) =>
                            updateAddLine(line.productId, {
                              quantity: Math.max(0, Number(text) || 0),
                            })
                          }
                          aria-label={`Cantidad de ${line.productName}`}
                          className={`w-14 font-mono tabular-nums ${INLINE_INPUT}`}
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Precio
                        <DecimalInput
                          mode="money"
                          allowEmpty
                          value={line.unitPriceUSD}
                          onValueChange={(text) =>
                            updateAddLine(line.productId, {
                              unitPriceUSD: Math.max(0, Number(text) || 0),
                            })
                          }
                          aria-label={`Precio de ${line.productName}`}
                          className={`w-20 font-mono tabular-nums ${INLINE_INPUT}`}
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Desc.
                        <DecimalInput
                          mode="money"
                          allowEmpty
                          value={line.discountUSD}
                          onValueChange={(text) =>
                            updateAddLine(line.productId, {
                              discountUSD: Math.max(0, Number(text) || 0),
                            })
                          }
                          aria-label={`Descuento de ${line.productName}`}
                          className={`w-16 font-mono tabular-nums ${INLINE_INPUT}`}
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        IVA %
                        <DecimalInput
                          mode="quantity"
                          value={line.taxRate}
                          onValueChange={(text) =>
                            updateAddLine(line.productId, {
                              taxRate: Math.max(0, Number(text) || 0),
                            })
                          }
                          aria-label={`IVA de ${line.productName}`}
                          className={`w-14 font-mono tabular-nums ${INLINE_INPUT}`}
                        />
                      </label>
                      <span className="w-20 text-right font-mono text-xs font-medium tabular-nums text-[#0f0a26] dark:text-slate-100">
                        ${addItemLineTotal(line).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Quitar ${line.productName}`}
                        onClick={() => removeAddLine(line.productId)}
                        className="rounded p-1 text-slate-400 transition-colors hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-sm text-slate-600 dark:text-slate-300">
                      Subtotal a agregar:{" "}
                      <span className="font-mono font-semibold tabular-nums text-[#0f0a26] dark:text-slate-100">
                        ${addLinesTotal.toFixed(2)}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAddItems()}
                      className={`px-3 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
                    >
                      <PlusCircle className="h-4 w-4" /> Agregar a la venta
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {sale.returns && sale.returns.length > 0 ? (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
              <p className="font-medium text-amber-700 dark:text-amber-300">
                Devoluciones ({sale.returns.length})
              </p>
              {sale.returns.map((ref) => (
                <p key={ref.id ?? ref.returnNumber} className="text-xs text-amber-700/80 dark:text-amber-300/80">
                  {ref.returnNumber} · <span className="font-mono tabular-nums">${Number(ref.totalUSD).toFixed(2)}</span>
                  {ref.reason ? ` · ${ref.reason}` : ""}
                </p>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || sale.status === "CANCELLED"}
              onClick={() => void openReturns()}
              className={`px-3 py-2 text-sm disabled:opacity-40 ${BTN_GHOST}`}
            >
              <RotateCcw className="h-4 w-4" /> Devolver
            </button>
            <button
              type="button"
              disabled={busy || sale.status === "CANCELLED"}
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40 transition-colors dark:text-red-400"
            >
              <Ban className="h-4 w-4" /> Anular
            </button>
          </div>

          {returning ? (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
              <p className="text-[10px] uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300 mb-2">
                Devolución
              </p>
              <div className="space-y-2">
                {(sale.items ?? []).map((item) => {
                  const max = returnable[item.id] ?? 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-sm">
                        {item.productName}{" "}
                        <span className="text-xs text-slate-400">
                          (máx. {max})
                        </span>
                      </span>
                      <DecimalInput
                        value={returnQtys[item.id] ?? 0}
                        decimals={2}
                        disabled={max <= 0}
                        onValueChange={(text) =>
                          setReturnQtys((current) => ({
                            ...current,
                            [item.id]: Math.max(
                              0,
                              Math.min(max, Number(text) || 0),
                            ),
                          }))
                        }
                        className={`w-20 font-mono tabular-nums disabled:opacity-40 ${INLINE_INPUT}`}
                      />
                    </div>
                  );
                })}
                {returnReasons.length > 0 ? (
                  <select
                    value={reasonChoice}
                    onChange={(event) => {
                      setReasonChoice(event.target.value);
                      if (event.target.value !== "__other__") {
                        setReturnReason(event.target.value);
                      } else {
                        setReturnReason("");
                      }
                    }}
                    className={`w-full ${INPUT}`}
                  >
                    <option value="">Motivo (opcional)</option>
                    {returnReasons.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                    <option value="__other__">Otro…</option>
                  </select>
                ) : null}
                {returnReasons.length === 0 || reasonChoice === "__other__" ? (
                  <input
                    type="text"
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    placeholder="Motivo (opcional)"
                    className={`w-full ${INPUT}`}
                  />
                ) : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateReturn()}
                    className={`px-3 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
                  >
                    Confirmar devolución
                  </button>
                  <button
                    type="button"
                    onClick={() => setReturning(false)}
                    className={`px-3 py-2 text-sm ${BTN_GHOST}`}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {clientModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-client-title"
        >
          <div className={`w-full max-w-lg rounded-2xl p-5 ${CARD}`}>
            <h2
              id="change-client-title"
              className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100"
            >
              Cambiar cliente
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Seleccioná el cliente que va a quedar asociado a{" "}
              {sale.saleNumber}.
            </p>

            <div className="relative mt-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={clientQuery}
                onChange={(event) => setClientQuery(event.target.value)}
                placeholder="Buscar cliente por nombre…"
                className={`pl-9 ${INPUT}`}
              />
            </div>

            <div className="mt-3 max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10">
              {clientsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                </div>
              ) : filteredClients.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No se encontraron clientes.
                </p>
              ) : (
                filteredClients.map((client) => {
                  const isSelected = selectedClientId === client.id;
                  const isCurrent = sale.clientId === client.id;
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => setSelectedClientId(client.id)}
                      className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left text-sm transition-colors last:border-b-0 ${
                        isSelected
                          ? "bg-secondary/[0.08] text-secondary dark:bg-white/10 dark:text-white"
                          : "text-[#0f0a26] hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-white/5"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {client.name}
                        </span>
                        {isCurrent ? (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Cliente actual
                          </span>
                        ) : null}
                      </span>
                      {isSelected ? (
                        <Check className="h-4 w-4 shrink-0" />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className={`px-3 py-2 text-sm ${BTN_GHOST}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  !selectedClientId ||
                  selectedClientId === sale.clientId
                }
                onClick={() => void handleChangeClient()}
                className={`px-4 py-2 text-sm disabled:opacity-50 ${CTA_BRASS}`}
              >
                Guardar cliente
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {cancelOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-sale-title"
        >
          <div className={`w-full max-w-md rounded-2xl p-5 ${CARD}`}>
            <h2
              id="cancel-sale-title"
              className="font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100"
            >
              Anular {sale.saleNumber}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              El stock vuelve al inventario. Indicá el motivo de la anulación.
            </p>
            <label className="mt-4 block">
              <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Motivo
              </span>
              <textarea
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Motivo de la anulación"
                className={`w-full resize-none ${INPUT}`}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason("");
                }}
                className={`px-3 py-2 text-sm ${BTN_GHOST}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy || cancelReason.trim().length === 0}
                onClick={() => void handleCancel()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-40 transition-colors dark:text-red-400"
              >
                <Ban className="h-4 w-4" /> Anular venta
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
