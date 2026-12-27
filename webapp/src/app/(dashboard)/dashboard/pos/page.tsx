"use client";

// POS catalog filters + public invoice link share (rebuild trigger).

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Coins,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Minus,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { useToastStore } from "@/shared/store/ui/useToastStore";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { DecimalInput } from "@/shared/components/atoms/DecimalInput";
import { AmountEquivalents } from "@/shared/components/atoms/AmountEquivalents";
import { GLASS } from "@/shared/lib/maison-style";
import { PageHeader } from "@/shared/components/organisms/PageShell";
import { CasheaLogo } from "@/shared/components/atoms/CasheaLogo";
import { resolveUnitDecimals, isMeatOrWeight } from "@/features/units/lib/unit-decimals";
import { useWorkspaceStore } from "@/shared/store/workspace/useWorkspaceStore";
import { ProductEndpoints } from "@/features/products/services/products.endpoints";
import type { Category, Product } from "@/features/products/types/product.type";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import type { Sale } from "@/features/sales/types/sale.type";
import { CategoryEndpoints } from "@/features/categories/services/categories.endpoints";
import {
  PRODUCT_KIND_LABELS,
  PRODUCT_KIND_NOUN,
  PRODUCT_STOCK_LABELS,
  filterPosProducts,
  flattenCategoryTree,
  kindParams,
  type FlatCategory,
  type ProductKindFilter,
  type ProductStockFilter,
} from "@/features/sales/lib/pos-filters";
import {
  buildInvoiceDataFromSale,
  buildSaleInvoiceExcelFile,
  downloadSaleInvoiceExcelFile,
} from "@/features/sales/lib/sale-invoice-excel";
import { OrderEndpoints } from "@/features/orders/services/orders.endpoints";
import { ClientEndpoints } from "@/features/clients/services/clients.endpoints";
import { ClientQuickCreateModal } from "@/features/clients/components/ClientQuickCreateModal";
import type { Client } from "@/features/clients/types/client.type";
import { TenantPaymentMethodEndpoints } from "@/features/tenant-payment-methods/services/tenant-payment-methods.endpoints";
import { creditSchedule } from "@/features/sales/lib/credit-schedule";
import {
  buildCasheaPlan,
  casheaPreview,
  defaultCasheaFirstDueDate,
  validateCashea,
} from "@/features/sales/lib/cashea";
import { publicFileUrl } from "@/features/products/lib/product-images";
import { CREDIT_CADENCE_LABELS, type TenantSettings } from "@/features/settings/types/tenant-settings.type";
import { ExchangeEndpoints } from "@/features/exchange/services/exchange.endpoints";
import { CashEndpoints } from "@/features/cash/services/cash.endpoints";
import type { CashShift } from "@/features/cash/types/cash.type";
import { getTenantSettings } from "@/features/settings/services/settings.service";
import {
  addToCart,
  buildPosPayload,
  cartTotals,
  changeQuantity,
  creditInitialPayment,
  creditRequiresClient,
  lineTotal,
  normalizeQuantity,
  resetPosState,
  resolveUnitPrice,
  removeFromCart,
  suggestedAmount,
  type CartLine,
} from "@/features/sales/lib/pos-form";

interface PaymentOption {
  code: string;
  label: string;
  currency: "USD" | "VES" | "USDT";
  details?: string;
}

interface RateSnapshot {
  rateBcv: number;
  rateUsdt: number;
}

type Paged<T> = { list: T[]; total: number };

const PRODUCT_PAGE_SIZE = 100;
const PRODUCT_FETCH_CAP = 1000;

/** Every page of the selected kind, so a >100 catalog is not silently cut. */
async function fetchProductsByKind(kind: ProductKindFilter): Promise<Product[]> {
  const all: Product[] = [];

  for (let page = 1; all.length < PRODUCT_FETCH_CAP; page += 1) {
    const { data } = await apiClient.get<Paged<Product>>(ProductEndpoints.list, {
      params: { ...kindParams(kind), limit: PRODUCT_PAGE_SIZE, page },
    });
    all.push(...data.list);
    if (data.list.length < PRODUCT_PAGE_SIZE) break;
  }

  return all;
}

function apiMessage(error: unknown, fallback: string): string {
  const maybe = error as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message || fallback;
}

/** Panel de cristal — lenguaje visual del mockup Maison Lévrier. */
const DOT = (
  <span
    aria-hidden
    className="inline-block w-[3px] h-[3px] rounded-full bg-[#ef5f18] mx-2.5 align-middle"
  />
);

/**
 * Point of sale (S6): pick products, take the payment and post the sale.
 * The turn is attached only when one is open — with `cash.shiftControl` off
 * the backend refuses an explicit shift, and there will not be one to send.
 */
export default function PosPage() {
  const { addToast } = useToastStore();
  const { openModal } = useModalStore();

  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [methods, setMethods] = useState<PaymentOption[]>([]);
  const [rates, setRates] = useState<RateSnapshot | null>(null);
  const [shift, setShift] = useState<CashShift | null>(null);
  const [shiftControl, setShiftControl] = useState<boolean>(true);

  const [query, setQuery] = useState<string>("");
  const [kind, setKind] = useState<ProductKindFilter>("todos");
  const [stockFilter, setStockFilter] = useState<ProductStockFilter>("todos");
  const [categoryId, setCategoryId] = useState<string>("todos");
  const [categories, setCategories] = useState<FlatCategory[]>([]);
  const [productsLoading, setProductsLoading] = useState<boolean>(true);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [clientId, setClientId] = useState<string>("");
  const [methodCode, setMethodCode] = useState<string>("");
  const [currency, setCurrency] = useState<"USD" | "VES" | "USDT">("USD");
  const [mode, setMode] = useState<"now" | "credit" | "order">("now");
  const { activeWorkspace } = useWorkspaceStore();
  const [creditCadence, setCreditCadence] =
    useState<TenantSettings["credit"]["cadence"]>("QUINCENAL");
  const [creditInitial, setCreditInitial] = useState<string>("");
  /** Cashea (BNPL): initial at the counter + equal installments every 14 days. */
  const [isCashea, setIsCashea] = useState<boolean>(false);
  const [casheaCount, setCasheaCount] = useState<number>(3);
  const [casheaFirstDueDate, setCasheaFirstDueDate] = useState<string>(() =>
    defaultCasheaFirstDueDate(),
  );
  const [casheaInitialAmount, setCasheaInitialAmount] = useState<string>("");
  const [casheaDownPercent, setCasheaDownPercent] = useState<number>(40);
  const [casheaInitialMethodCode, setCasheaInitialMethodCode] =
    useState<string>("CASH_USD");
  const [creditDays, setCreditDays] = useState<number>(15);
  const [creditMonthlyDay, setCreditMonthlyDay] = useState<number>(1);
  const [pickProduct, setPickProduct] = useState<Product | null>(null);
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  /** Cliente mayorista (S3): el precio por cantidad se aplica solo. */
  const wholesaler = Boolean(settings?.wholesaler);
  const [pickPresentations, setPickPresentations] = useState<
    {
      id: string;
      name: string;
      stock?: string | number;
      salePriceUSD?: string | number | null;
    }[]
  >([]);
  const [amount, setAmount] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [completedSale, setCompletedSale] = useState<{
    saleNumber: string;
    publicId: string | null;
    link: string | null;
    excelFile: File | null;
    excelStored: boolean;
  } | null>(null);

  // Reloj vivo para el chip del encabezado.
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const totals = useMemo(() => cartTotals(cart), [cart]);

  const loadProducts = useCallback(async (nextKind: ProductKindFilter) => {
    setProducts(await fetchProductsByKind(nextKind));
  }, []);

  // The type filter is server-side: refetch whenever it changes.
  useEffect(() => {
    let cancelled = false;
    setProductsLoading(true);

    void (async () => {
      try {
        const list = await fetchProductsByKind(kind);
        if (!cancelled) setProducts(list);
      } catch {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Punto de venta",
            message: "No se pudieron cargar los productos.",
          });
        }
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [kind, addToast]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [
          clientPage,
          optionList,
          rateView,
          currentShift,
          settings,
          categoryRes,
        ] = await Promise.all([
          apiClient.get<Paged<Client>>(ClientEndpoints.list, {
            params: { limit: 100 },
          }),
          apiClient.get<PaymentOption[]>(TenantPaymentMethodEndpoints.posOptions),
          apiClient
            .get<RateSnapshot>(ExchangeEndpoints.latest)
            .catch(() => ({ data: null as RateSnapshot | null })),
          apiClient
            .get<CashShift | null>(CashEndpoints.currentShift)
            .then((response) => response.data),
          getTenantSettings(),
          apiClient
            .get<Category[]>(CategoryEndpoints.mine)
            .catch(() => ({ data: [] as Category[] })),
        ]);

        if (cancelled) return;
        setClients(clientPage.data.list);
        setMethods(optionList.data);
        setRates(rateView.data);
        setShift(currentShift);
        setShiftControl(settings.cash.shiftControl);
        setSettings(settings);
        setCategories(flattenCategoryTree(categoryRes.data));
        setCreditCadence(settings.credit?.cadence ?? "QUINCENAL");
        setCreditDays(settings.credit?.everyNDays ?? 15);
        setCreditMonthlyDay(settings.credit?.monthlyDay ?? 1);

        const firstMethod = optionList.data[0];
        if (firstMethod) {
          setMethodCode(firstMethod.code);
          setCurrency(firstMethod.currency);
        }
      } catch {
        if (!cancelled) {
          addToast({
            type: "error",
            title: "Punto de venta",
            message: "No se pudieron cargar los datos del POS.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [addToast]);

  // The suggested amount follows the selected currency and today's rates; the
  // cashier can still type the real figure received.
  useEffect(() => {
    setAmount(String(suggestedAmount(currency, totals.totalUSD, rates)));
  }, [currency, totals.totalUSD, rates]);

  // Credit initial follows the configured percent until the cashier types.
  useEffect(() => {
    if (mode !== "credit" || !settings) return;
    const pct = settings.credit?.initialPercent ?? 0;
    const initial = Math.round(totals.totalUSD * pct) / 100;
    setCreditInitial(pct > 0 ? initial.toFixed(2) : "");
  }, [mode, settings, totals.totalUSD]);

  const schedule = useMemo(
    () =>
      creditSchedule({
        totalUSD: totals.totalUSD,
        initialUSD: Number(creditInitial) || 0,
        cadence: creditCadence,
        everyNDays: creditDays,
        monthlyDay: creditMonthlyDay,
        count: 4,
      }),
    [
      totals.totalUSD,
      creditInitial,
      creditCadence,
      creditDays,
      creditMonthlyDay,
    ],
  );

  // Cashea calendar: initial at the counter, equal installments every 14 days.
  const casheaEntries = useMemo(
    () =>
      isCashea
        ? casheaPreview(totals.totalUSD, {
            initialUSD: Number(creditInitial) || 0,
            installmentCount: casheaCount,
            firstDueDate: casheaFirstDueDate,
          })
        : [],
    [
      isCashea,
      totals.totalUSD,
      creditInitial,
      casheaCount,
      casheaFirstDueDate,
    ],
  );

  // Configuración de Cashea del comercio
  const casheaConfig = useMemo(() => {
    return (
      settings?.cashea ?? {
        enabled: true,
        allianceType: "BASE" as const,
        baseCommissionPercent: 5.0,
        expressCommissionPercent: 3.0,
        defaultDownPaymentPercent: 40,
        defaultInstallments: 3,
        settlementDayOfWeek: 2,
      }
    );
  }, [settings?.cashea]);

  // Sincronizar inicial de Cashea cuando cambia el total o preset
  useEffect(() => {
    if (methodCode === "CASHEA" && totals.totalUSD > 0) {
      const pct =
        casheaDownPercent || casheaConfig.defaultDownPaymentPercent || 40;
      const initialVal =
        Math.round(totals.totalUSD * (pct / 100) * 100) / 100;
      setCasheaInitialAmount(initialVal.toFixed(2));
    }
  }, [
    methodCode,
    totals.totalUSD,
    casheaDownPercent,
    casheaConfig.defaultDownPaymentPercent,
  ]);

  const casheaFinancedTotal = useMemo(() => {
    return Math.max(
      0,
      totals.totalUSD - (Number(casheaInitialAmount) || 0),
    );
  }, [totals.totalUSD, casheaInitialAmount]);

  const currentMethodDetail = useMemo(() => {
    return (
      methods.find((m) => m.code === methodCode)?.details ||
      settings?.payments?.details?.[methodCode] ||
      ""
    );
  }, [methods, methodCode, settings?.payments?.details]);

  const activeCasheaCount =
    casheaCount || casheaConfig.defaultInstallments || 3;
  const casheaInstallmentRaw =
    activeCasheaCount > 0 ? casheaFinancedTotal / activeCasheaCount : 0;

  const casheaBaseSchedule = useMemo(() => {
    if (casheaFinancedTotal <= 0) return [];
    const entries = [];
    const baseCommPct = casheaConfig.baseCommissionPercent || 5.0;
    const baseDate = new Date();
    for (let i = 1; i <= activeCasheaCount; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i * 14);
      const gross = Math.round(casheaInstallmentRaw * 100) / 100;
      const fee = Math.round(gross * (baseCommPct / 100) * 100) / 100;
      const net = Math.round((gross - fee) * 100) / 100;
      entries.push({
        installmentNumber: i,
        days: i * 14,
        date: d,
        gross,
        fee,
        net,
      });
    }
    return entries;
  }, [
    casheaConfig.baseCommissionPercent,
    casheaFinancedTotal,
    activeCasheaCount,
    casheaInstallmentRaw,
  ]);

  const casheaExpressSchedule = useMemo(() => {
    if (casheaFinancedTotal <= 0) return null;
    const baseCommPct = casheaConfig.baseCommissionPercent || 5.0;
    const expCommPct = casheaConfig.expressCommissionPercent || 3.0;
    const totalCommPct = baseCommPct + expCommPct;
    const fee =
      Math.round(casheaFinancedTotal * (totalCommPct / 100) * 100) / 100;
    const net = Math.round((casheaFinancedTotal - fee) * 100) / 100;

    const targetDay = casheaConfig.settlementDayOfWeek || 2;
    const nextDate = new Date();
    const currentDay = nextDate.getDay() === 0 ? 7 : nextDate.getDay();
    let diff = targetDay - currentDay;
    if (diff <= 0) diff += 7;
    nextDate.setDate(nextDate.getDate() + diff);

    return {
      settlementDate: nextDate,
      gross: casheaFinancedTotal,
      baseCommPct,
      expCommPct,
      totalCommPct,
      fee,
      net,
    };
  }, [casheaConfig, casheaFinancedTotal]);

  const filtered = useMemo(
    () =>
      filterPosProducts(products, {
        kind,
        stock: stockFilter,
        categoryId,
        query,
      }),
    [products, kind, stockFilter, categoryId, query],
  );

  const hasActiveFilters =
    kind !== "todos" ||
    stockFilter !== "todos" ||
    categoryId !== "todos" ||
    query.trim() !== "";

  const clearFilters = () => {
    setKind("todos");
    setStockFilter("todos");
    setCategoryId("todos");
    setQuery("");
  };

  /**
   * Units already in the cart per product, across presentations. The catalog
   * card shows it so the cashier sees what is already loaded without reading
   * the ticket.
   */
  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart]);

  const handleMethodChange = (code: string) => {
    setMethodCode(code);
    const method = methods.find((option) => option.code === code);
    if (method) setCurrency(method.currency);
    if (code === "CASHEA") {
      const defaultDown = casheaConfig.defaultDownPaymentPercent || 40;
      setCasheaDownPercent(defaultDown);
      const initialVal =
        Math.round(totals.totalUSD * (defaultDown / 100) * 100) / 100;
      setCasheaInitialAmount(initialVal > 0 ? initialVal.toFixed(2) : "");
    }
  };

  const handleSelectProduct = (product: Product) => {
    if (
      !product.isService &&
      !product.madeToOrder &&
      Number(product.stock) <= 0
    ) {
      addToast({
        type: "warning",
        title: "Sin stock",
        message: `"${product.name}" no tiene existencias.`,
      });
      return;
    }
    void (async () => {
      try {
        const { data } = await apiClient.get<
          {
            id: string;
            name: string;
            stock: string | number;
            active: boolean;
            salePriceUSD?: string | number | null;
          }[]
        >(ProductEndpoints.presentations(product.id));
        const active = (Array.isArray(data) ? data : []).filter(
          (row) => row.active,
        );
        if (active.length > 0) {
          setPickPresentations(active);
          setPickProduct(product);
          return;
        }
      } catch {
        // No presentations endpoint answer: sell bulk.
      }
      setCart((current) =>
        addToCart(current, product, 1, undefined, wholesaler),
      );
    })();
  };

  const pickPresentation = (presentation: {
    id: string;
    name: string;
    salePriceUSD?: string | number | null;
  }) => {
    if (!pickProduct) return;
    setCart((current) =>
      addToCart(current, pickProduct, 1, presentation, wholesaler),
    );
    setPickProduct(null);
    setPickPresentations([]);
  };

  const closeCompletedSale = () => setCompletedSale(null);

  const copyCompletedLink = async () => {
    const link = completedSale?.link;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      addToast({
        type: "success",
        title: "Factura",
        message: "Enlace copiado al portapapeles.",
      });
    } catch {
      addToast({
        type: "warning",
        title: "Factura",
        message: "No se pudo copiar. Copia el enlace manualmente.",
      });
    }
  };

  const downloadCompletedExcel = () => {
    if (completedSale?.excelFile) {
      downloadSaleInvoiceExcelFile(completedSale.excelFile);
    }
  };

  /** After a sale or order the POS returns to a clean sheet. */
  const resetPos = () => {
    const firstMethod = methods[0];
    const reset = resetPosState({
      methodCode: firstMethod?.code ?? "",
      currency: firstMethod?.currency ?? "USD",
      creditCadence: settings?.credit?.cadence ?? "QUINCENAL",
      creditDays: settings?.credit?.everyNDays ?? 15,
      creditMonthlyDay: settings?.credit?.monthlyDay ?? 1,
    });

    setCart(reset.cart);
    setClientId(reset.clientId);
    setNotes(reset.notes);
    setAmount(reset.amount);
    setMethodCode(reset.methodCode);
    setCurrency(reset.currency);
    setMode(reset.mode);
    setCreditCadence(reset.creditCadence);
    setCreditInitial(reset.creditInitial);
    setCreditDays(reset.creditDays);
    setCreditMonthlyDay(reset.creditMonthlyDay);
    setIsCashea(reset.isCashea);
    setCasheaCount(reset.casheaCount);
    setCasheaFirstDueDate(reset.casheaFirstDueDate);
    setCasheaInitialAmount(reset.casheaInitialAmount);
  };

  const handleClientCreated = (client: Client) => {
    setClients((current) => [
      client,
      ...current.filter((item) => item.id !== client.id),
    ]);
    setClientId(client.id);
  };

  const openClientCreate = () => {
    openModal(
      <ClientQuickCreateModal onCreated={handleClientCreated} />,
      { size: "sm" },
    );
  };

  const handleSubmit = async (): Promise<void> => {
    if (cart.length === 0) {
      addToast({
        type: "warning",
        title: "Punto de venta",
        message: "Agregá al menos un artículo.",
      });
      return;
    }

    if (creditRequiresClient(mode, clientId)) {
      addToast({
        type: "error",
        title: "Crédito",
        message: "Las ventas a crédito requieren un cliente.",
      });
      return;
    }

    const paymentAmount = Number(amount);
    const method = methods.find((option) => option.code === methodCode);

    let payloadInput: Parameters<typeof buildPosPayload>[0] = {
      cart,
      ...(clientId ? { clientId } : {}),
      ...(shift?.id ? { cashShiftId: shift.id } : {}),
      notes,
    };

    if (mode === "credit") {
      // El pago inicial es SOLO el campo del panel de crédito; `amount`
      // (monto cobrado) está autocompletado con el TOTAL y no aplica acá.
      const initial = Number(creditInitial) || 0;
      if (!Number.isFinite(initial) || initial < 0) {
        addToast({
          type: "warning",
          title: "Crédito",
          message: "El pago inicial no puede ser negativo.",
        });
        return;
      }

      if (isCashea) {
        const invalid = validateCashea(totals.totalUSD, {
          initialUSD: initial,
          installmentCount: casheaCount,
        });
        if (invalid) {
          addToast({ type: "warning", title: "Cashea", message: invalid });
          return;
        }
        if (!casheaFirstDueDate) {
          addToast({
            type: "warning",
            title: "Cashea",
            message: "Elegí la fecha de la primera cuota.",
          });
          return;
        }

        const casheaPayment = creditInitialPayment(
          creditInitial,
          currency,
          method ? method.code : null,
        );
        payloadInput = {
          ...payloadInput,
          cashea: buildCasheaPlan(totals.totalUSD, {
            initialUSD: initial,
            installmentCount: casheaCount,
            firstDueDate: casheaFirstDueDate,
          }),
          ...(casheaPayment ? { payment: casheaPayment } : {}),
        };
      } else {
        const creditPayment = creditInitialPayment(
          creditInitial,
          currency,
          method ? method.code : null,
        );
        payloadInput = {
          ...payloadInput,
          credit: {
            cadence: creditCadence,
            everyNDays: creditDays,
            monthlyDay: creditMonthlyDay,
          },
          // Inicial en cero → la venta queda entera a crédito (sin pago).
          ...(creditPayment ? { payment: creditPayment } : {}),
        };
      }
    } else if (mode === "order") {
      const client = clients.find((item) => item.id === clientId);
      if (!client) {
        addToast({
          type: "warning",
          title: "Pedido",
          message: "Elegí el cliente del pedido en el paso superior.",
        });
        return;
      }
      if (!client.email) {
        addToast({
          type: "warning",
          title: "Pedido",
          message: `${client.name} no tiene correo: completalo en Clientes.`,
        });
        return;
      }
      if (!activeWorkspace?.slug) {
        addToast({
          type: "error",
          title: "Pedido",
          message: "No se detectó la tienda del espacio activo.",
        });
        return;
      }
      const orderPayload = {
        organizationSlug: activeWorkspace.slug,
        customerName: client.name,
        customerEmail: client.email,
        clientId: client.id,
        ...(settings?.fulfillment?.coordination
          ? { coordination: settings.fulfillment.coordination }
          : {}),
        items: cart.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          priceUSD: line.unitPriceUSD,
        })),
      };
      setBusy(true);
      try {
        const { data } = await apiClient.post<{ orderNumber: string }>(
          OrderEndpoints.list,
          orderPayload,
        );
        addToast({
          type: "success",
          title: "Pedido creado",
          message: `${data.orderNumber ?? ""} en la bandeja de pedidos.`,
        });
        resetPos();
        await loadProducts(kind);
      } catch (error) {
        addToast({
          type: "error",
          title: "Pedido",
          message: apiMessage(error, "No se pudo crear el pedido."),
        });
      } finally {
        setBusy(false);
      }
      return;
    } else if (methodCode === "CASHEA") {
      const initial = Number(casheaInitialAmount) || 0;
      if (!Number.isFinite(initial) || initial < 0) {
        addToast({
          type: "warning",
          title: "Cashea",
          message: "El pago inicial no puede ser negativo.",
        });
        return;
      }
      if (initial > totals.totalUSD + 0.01) {
        addToast({
          type: "warning",
          title: "Cashea",
          message: "El pago inicial no puede superar el total de la venta.",
        });
        return;
      }

      const initialMethod = methods.find(
        (m) => m.code === (casheaInitialMethodCode || "CASH_USD"),
      );
      const casheaPayment =
        initial > 0
          ? {
              paymentMethod: initialMethod ? initialMethod.code : "CASH_USD",
              currency: "USD" as const,
              amountOriginal: initial,
            }
          : undefined;

      payloadInput = {
        ...payloadInput,
        cashea: buildCasheaPlan(totals.totalUSD, {
          initialUSD: initial,
          installmentCount: activeCasheaCount,
          firstDueDate: casheaFirstDueDate || defaultCasheaFirstDueDate(),
        }),
        ...(casheaPayment ? { payment: casheaPayment } : {}),
      };
    } else {
      if (!method || !Number.isFinite(paymentAmount) || paymentAmount <= 0) {
        addToast({
          type: "warning",
          title: "Punto de venta",
          message: "Revisá el monto y el medio de cobro.",
        });
        return;
      }
      payloadInput = {
        ...payloadInput,
        payment: {
          amountOriginal: paymentAmount,
          currency,
          paymentMethod: method.code,
        },
      };
    }

    const payload = buildPosPayload(payloadInput);

    setBusy(true);
    try {
      const { data } = await apiClient.post<Sale>(
        SaleEndpoints.create,
        payload,
      );

      // Invoice Excel: generated in the browser, stored in MinIO through the
      // sale endpoint (`invoice_*.xlsx`, private key) and available offline
      // for the success modal download.
      const excelData = buildInvoiceDataFromSale(
        data,
        products,
        activeWorkspace?.name ?? null,
      );
      const excelFile =
        excelData.items.length > 0
          ? buildSaleInvoiceExcelFile(excelData)
          : null;
      let excelStored = false;
      if (excelFile && data.id) {
        try {
          const body = new FormData();
          body.append("file", excelFile);
          await apiClient.post(SaleEndpoints.excelUpload(data.id), body, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          excelStored = true;
        } catch {
          // The sale exists; the modal still offers the local download.
        }
      }

      let publicId = data.publicId ?? null;
      if (!publicId && data.id) {
        try {
          const { data: shared } = await apiClient.post<{
            publicId: string;
          }>(SaleEndpoints.share(data.id));
          publicId = shared.publicId ?? null;
        } catch {
          publicId = null;
        }
      }
      const link = publicId
        ? `${window.location.origin}/f/${publicId}`
        : null;

      setCompletedSale({
        saleNumber: data.saleNumber,
        publicId,
        link,
        excelFile,
        excelStored,
      });
      addToast({
        type: "success",
        title: "Venta registrada",
        message:
          methodCode === "CASHEA"
            ? `${data.saleNumber} con Cashea (${casheaConfig.allianceType === "EXPRESS" ? "Express · Liquidación semanal" : `Base · ${activeCasheaCount} cuotas`}). Inicial: $${(Number(casheaInitialAmount) || 0).toFixed(2)}.`
            : mode === "credit"
              ? isCashea
                ? `${data.saleNumber} con Cashea (${casheaCount} cuotas cada 14 días).`
                : `${data.saleNumber} a crédito (${CREDIT_CADENCE_LABELS[creditCadence]}).`
              : `${data.saleNumber} por ${currency} ${paymentAmount.toFixed(2)}.`,
      });
      resetPos();
      await loadProducts(kind); // stock moved: show it fresh
    } catch (error) {
      addToast({
        type: "error",
        title: "Punto de venta",
        message: apiMessage(error, "No se pudo registrar la venta."),
      });
    } finally {
      setBusy(false);
    }
  };

  if (pickProduct) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {pickProduct.name}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Elegí la presentación a vender.
          </p>
          <ul className="mt-3 space-y-1">
            {pickPresentations.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => pickPresentation(row)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-sm hover:bg-indigo-50 dark:border-slate-700"
                >
                  {row.name}{" "}
                  <span className="text-xs text-slate-400">
                    · stock {Number(row.stock)}
                    {row.salePriceUSD != null
                      ? ` · $${Number(row.salePriceUSD).toFixed(2)}`
                      : ` · $${Number(pickProduct.salePriceUSD).toFixed(2)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setCart((current) =>
                addToCart(current, pickProduct, 1, undefined, wholesaler),
              );
              setPickProduct(null);
              setPickPresentations([]);
            }}
            className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-500 dark:border-slate-600"
          >
            Vender a granel (stock del producto)
          </button>
          <button
            type="button"
            onClick={() => {
              setPickProduct(null);
              setPickPresentations([]);
            }}
            className="mt-2 w-full text-center text-xs text-slate-400 hover:text-slate-600"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const needsWarning = shiftControl && !shift;

  const clockTime = now.toLocaleTimeString("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const clockDay = now.toLocaleDateString("es-VE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

  return (
    <div className="px-4 py-6 space-y-5">
      {/* ===== Encabezado estilo mockup ===== */}
      <PageHeader
        eyebrow={
          <>
            <span className="truncate max-w-[180px]">
              {activeWorkspace?.name ?? "Socius ERP"}
            </span>
            {DOT}
            <span>Punto de venta</span>
            {DOT}
            <span>
              {!shiftControl
                ? "Siempre activa"
                : shift
                  ? "Turno abierto"
                  : "Sin turno"}
            </span>
          </>
        }
        title="Punto de venta"
        description={
          <>
            Elegí los artículos y cobrá: las tasas del día quedan congeladas en
            la venta.
            {needsWarning ? (
              <span className="mt-3 flex w-fit items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" /> Sin turno abierto: la
                venta se registra fuera de turno.
              </span>
            ) : null}
          </>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <div className={`flex items-center gap-2 rounded-full px-4 h-11 ${GLASS}`}>
              <Search className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <input
                type="search"
                aria-label="Buscar productos"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nombre, SKU o código…"
                className="bg-transparent text-sm outline-none w-[200px] sm:w-[260px] placeholder:text-slate-400"
              />
            </div>
            <div
              className={`hidden sm:flex items-center gap-2.5 rounded-full px-4 h-11 ${GLASS}`}
              title="Hora local"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#ef5f18] opacity-60 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#ef5f18]" />
              </span>
              <span className="font-mono text-sm tabular-nums text-[#0f0a26] dark:text-slate-100">
                {clockTime}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                · {clockDay}
              </span>
            </div>
          </div>
        }
      />

      {/* ===== Dos columnas: grilla de productos + carrito de cristal ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* --------- Productos --------- */}
        <section className="lg:col-span-8">
          <div className={`mb-4 rounded-2xl p-3 sm:p-4 space-y-3 ${GLASS}`}>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
              <div className="min-w-0">
                <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Tipo
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(PRODUCT_KIND_LABELS) as ProductKindFilter[]).map(
                    (value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setKind(value)}
                        aria-pressed={kind === value}
                        className={
                          kind === value
                            ? "rounded-full bg-[#261a66] px-3 py-1.5 text-xs font-semibold text-[#e5e8ef] shadow-sm"
                            : "rounded-full border border-[#261a66]/15 bg-white/50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[#261a66]/35 hover:bg-[#261a66]/5 dark:border-white/15 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5"
                        }
                      >
                        {PRODUCT_KIND_LABELS[value]}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Disponibilidad
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(PRODUCT_STOCK_LABELS) as ProductStockFilter[]).map(
                    (value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setStockFilter(value)}
                        aria-pressed={stockFilter === value}
                        className={
                          stockFilter === value
                            ? "rounded-full bg-[#ef5f18] px-3 py-1.5 text-xs font-semibold text-white shadow-sm"
                            : "rounded-full border border-[#261a66]/15 bg-white/50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[#ef5f18]/50 hover:bg-[#ef5f18]/5 dark:border-white/15 dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/5"
                        }
                      >
                        {PRODUCT_STOCK_LABELS[value]}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <label className="block min-w-[180px] flex-1">
                <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Categoría
                </span>
                <select
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  className="h-[34px] w-full rounded-full border border-[#261a66]/15 bg-white/60 px-3 text-xs font-semibold text-[#0f0a26] outline-none focus:border-[#261a66]/40 dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100"
                >
                  <option value="todos">Todas las categorías</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#261a66]/10 pt-2.5 dark:border-white/10">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                {productsLoading
                  ? "Cargando…"
                  : `Mostrando ${filtered.length} de ${products.length} ${PRODUCT_KIND_NOUN[kind]}`}
              </span>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-[#ef5f18] font-semibold hover:underline"
                >
                  <X className="h-3 w-3" /> Limpiar filtros
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((product) => {
              const out =
                !product.isService &&
                !product.madeToOrder &&
                Number(product.stock) <= 0;
              const stockLabel = product.isService
                ? "Servicio"
                : product.madeToOrder
                  ? "Bajo pedido"
                  : `${Number(product.stock)} ${product.unit}`;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={out}
                  onClick={() => handleSelectProduct(product)}
                  className={`group text-left rounded-2xl p-3 transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 hover:-translate-y-1 hover:shadow-[0_18px_40px_-16px_rgba(26,42,70,0.25)] ${GLASS}`}
                >
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#261a66]/5 dark:bg-slate-800 mb-3 relative flex items-center justify-center">
                    {(() => {
                      const cover = product.images?.[0]?.key
                        ? publicFileUrl(product.images[0].key)
                        : product.imageUrl;
                      return cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cover}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : null;
                    })() || (
                      <span className="text-3xl font-semibold text-[#261a66]/30 dark:text-[#e5e8ef]/30">
                        {product.name.trim().charAt(0).toUpperCase() || "?"}
                      </span>
                    )}
                    {!out ? (
                      <span className="absolute top-2 left-2 text-[9px] tracking-[0.16em] uppercase text-[#0f0a26] bg-white/85 px-2 py-0.5 rounded-full font-medium">
                        {stockLabel}
                      </span>
                    ) : (
                      <span className="absolute top-2 left-2 text-[9px] tracking-[0.16em] uppercase text-white bg-[#d9544f] px-2 py-0.5 rounded-full font-medium">
                        Sin stock
                      </span>
                    )}
                    {product.color ? (
                      <span
                        aria-label={`Color ${product.color}`}
                        title={product.color}
                        className="absolute top-2 right-2 h-4 w-4 rounded-full border-2 border-white/80 shadow-sm dark:border-slate-900/60"
                        style={{ backgroundColor: product.color }}
                      />
                    ) : null}
                  </div>
                  <div className="flex items-start justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {product.sku}
                      </div>
                      <p className="text-[15px] font-semibold leading-tight text-[#0f0a26] dark:text-slate-100 truncate">
                        {product.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      {(qtyByProduct.get(product.id) ?? 0) > 0 ? (
                        <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-secondary-content">
                          ×{qtyByProduct.get(product.id)}
                        </span>
                      ) : null}
                      <span className="font-mono text-[13px] tabular-nums text-[#0f0a26] dark:text-slate-100">
                        ${Number(product.salePriceUSD).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 col-span-full py-8 text-center">
                Sin productos para esa búsqueda.
              </p>
            ) : null}
          </div>
        </section>

        {/* --------- Carrito / cobro: panel de cristal --------- */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6">
          <div className={`rounded-3xl p-5 sm:p-6 ${GLASS} max-h-[calc(100vh-7rem)] overflow-y-auto`}>
            {/* header del panel */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="text-[10px] uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400 mb-1">
                  Venta en curso · {cart.length} artículo
                  {cart.length === 1 ? "" : "s"}
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-[#0f0a26] dark:text-slate-50">
                  Carrito
                </h2>
              </div>
              {cart.length > 0 ? (
                <button
                  type="button"
                  aria-label="Vaciar carrito"
                  onClick={() => setCart([])}
                  className="rounded-full w-9 h-9 flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {/* chip de cliente */}
            <div className="flex items-center gap-3 mb-4 p-3 rounded-2xl border border-[#ef5f18]/40 bg-[#ef5f18]/6">
              <div className="w-9 h-9 rounded-full bg-[#261a66] text-[#e5e8ef] flex items-center justify-center text-sm font-semibold shrink-0">
                {(clients.find((client) => client.id === clientId)?.name ??
                  "?")
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <select
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                className="flex-1 min-w-0 bg-transparent text-sm text-[#0f0a26] dark:text-slate-100 outline-none cursor-pointer"
              >
                <option value="">Venta sin cliente</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openClientCreate}
                className="shrink-0 rounded-full border border-[#ef5f18]/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c24a10] transition-colors hover:bg-[#ef5f18]/10 dark:text-[#d8bd7a]"
              >
                Nuevo cliente
              </button>
            </div>

            {/* ítems */}
            {cart.length > 0 ? (
              <div className="flex items-center justify-between gap-2 px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <span>Artículo</span>
                <span className="flex items-center gap-3">
                  <span>Cant. / Un.</span>
                  <span className="w-16 text-right">Importe</span>
                </span>
              </div>
            ) : null}
            {cart.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                Tocá un producto para agregarlo.
              </p>
            ) : (
              <div className="space-y-2">
                {cart.map((line) => {
                  // The cart keeps no color: read it from the loaded catalog.
                  const lineColor = products.find(
                    (item) => item.id === line.productId,
                  )?.color;
                  return (
                    <div
                      key={`${line.productId}:${line.presentationId ?? ""}`}
                      className="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-white/50 dark:hover:bg-white/5 transition-colors"
                    >
                      <div className="relative w-10 h-10 rounded-xl bg-[#261a66] text-[#e5e8ef] flex items-center justify-center text-sm font-semibold shrink-0">
                        {line.productName.trim().charAt(0).toUpperCase() || "?"}
                        {lineColor ? (
                          <span
                            aria-hidden
                            className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-white dark:border-slate-900"
                            style={{ backgroundColor: lineColor }}
                          />
                        ) : null}
                      </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] leading-tight text-[#0f0a26] dark:text-slate-100 truncate">
                        {line.productName}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        ${line.unitPriceUSD.toFixed(2)}
                        {line.presentationName ? ` · ${line.presentationName}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 rounded-full bg-white/70 dark:bg-slate-950/40 border border-white/70 dark:border-white/10 px-1 py-1">
                      <button
                        type="button"
                        aria-label="Restar"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#261a66] dark:text-slate-200 hover:bg-[#261a66]/10 transition-colors"
                        onClick={() =>
                          setCart((current) =>
                            changeQuantity(
                              current,
                              line.productId,
                              line.quantity - 1,
                              line.presentationId,
                            ),
                          )
                        }
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      {(() => {
                        const isMeatOrg = Boolean(
                          settings?.isMeatProcessing ||
                          settings?.meatProcessing,
                        );
                        const isMeatLine = isMeatOrWeight(
                          line.unit,
                          line.productName,
                          isMeatOrg,
                        );
                        const decimals = isMeatLine
                          ? 2
                          : resolveUnitDecimals(line.unit);
                        return (
                          <DecimalInput
                            mode={isMeatLine ? "money" : "quantity"}
                            decimals={decimals}
                            value={line.quantity}
                            onValueChange={(text) => {
                              if (text.trim() === "") return;
                              const num = Number(text);
                              if (!Number.isFinite(num) || num < 0) return;
                              setCart((current) =>
                                current.map((item) => {
                                  if (
                                    item.productId !== line.productId ||
                                    (item.presentationId ?? null) !==
                                      (line.presentationId ?? null)
                                  ) {
                                    return item;
                                  }
                                  const next =
                                    num === 0
                                      ? 0
                                      : normalizeQuantity(
                                          num,
                                          item.unit,
                                          item.productName,
                                        );
                                  const merged = { ...item, quantity: next };
                                  return {
                                    ...merged,
                                    unitPriceUSD: resolveUnitPrice(merged),
                                  };
                                }),
                              );
                            }}
                            onBlur={() => {
                              if (line.quantity <= 0) {
                                setCart((current) =>
                                  changeQuantity(
                                    current,
                                    line.productId,
                                    1,
                                    line.presentationId,
                                  ),
                                );
                              }
                            }}
                            aria-label={`Cantidad de ${line.productName}`}
                            className="w-16 bg-transparent text-center font-mono text-xs tabular-nums text-[#0f0a26] dark:text-slate-100 focus:outline-none"
                          />
                        );
                      })()}
                      {line.unit ? (
                        <span className="font-mono text-[10px] pr-1 text-slate-500 dark:text-slate-400">
                          {line.unit}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        aria-label="Sumar"
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#261a66] dark:text-slate-200 hover:bg-[#261a66]/10 transition-colors"
                        onClick={() =>
                          setCart((current) =>
                            changeQuantity(
                              current,
                              line.productId,
                              line.quantity + 1,
                              line.presentationId,
                            ),
                          )
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="font-mono text-xs tabular-nums font-medium text-[#0f0a26] dark:text-slate-100 w-16 text-right">
                      ${lineTotal(line).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      aria-label="Quitar"
                      className="rounded p-1 text-slate-400 hover:text-red-500 transition-colors"
                      onClick={() =>
                        setCart((current) =>
                          removeFromCart(
                            current,
                            line.productId,
                            line.presentationId,
                          ),
                        )
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* totales */}
            <div className="mt-4 pt-4 border-t border-[#261a66]/12 dark:border-white/10 space-y-1.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">
                  Subtotal
                </span>
                <span className="font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                  ${totals.subtotalUSD.toFixed(2)}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">
                  Impuestos
                </span>
                <span className="font-mono tabular-nums text-[#0f0a26] dark:text-slate-100">
                  ${totals.taxUSD.toFixed(2)}
                </span>
              </div>
              {/* Total como banda destacada: es el dato que manda en la
                  pantalla y usa el color estructural, igual que el KPI héroe
                  del dashboard. */}
              <div className="mt-2 flex items-end justify-between rounded-md bg-secondary px-3 py-2.5 text-secondary-content">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-secondary-content/70">
                  Total USD
                </span>
                <span className="font-mono text-2xl leading-none tabular-nums">
                  ${totals.totalUSD.toFixed(2)}
                </span>
              </div>
              {rates && settings?.currencies ? (
                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 text-right">
                  {settings.currencies.showVES
                    ? `≈ ${(totals.totalUSD * rates.rateBcv).toLocaleString("es-VE", { maximumFractionDigits: 2 })} Bs · `
                    : ""}
                  {settings.currencies.showUSDT && rates.rateUsdt
                    ? `≈ ${((totals.totalUSD * rates.rateBcv) / rates.rateUsdt).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
                    : ""}
                </p>
              ) : null}
            </div>

            {/* modo de venta: píldoras segmentadas (como los tabs del mockup) */}
            <div className="mt-4 flex items-center gap-1 rounded-full p-1 bg-white/55 dark:bg-slate-950/40 border border-white/70 dark:border-white/10">
              {(
                [
                  ["now", "Pagar ahora"],
                  ["credit", "Crédito"],
                  ...((settings?.planModules ?? []).includes("ORDERS")
                    ? ([["order", "Pedido"]] as const)
                    : []),
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  className={
                    mode === key
                      ? "flex-1 h-9 rounded-full bg-[#261a66] text-[#e5e8ef] text-xs font-semibold tracking-wide transition-colors"
                      : "flex-1 h-9 rounded-full text-xs font-medium text-[#261a66]/70 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {/* panel condicional */}
            <div className="mt-4 space-y-3">
              {mode === "order" ? (
                <p className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs text-sky-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-300">
                  Se creará un pedido en la bandeja (sin cobro ahora). Elegí un
                  cliente con correo para poder registrarlo.
                </p>
              ) : null}

              {mode === "credit" ? (
                <div className="space-y-2 rounded-xl border border-[#ef5f18]/40 bg-[#ef5f18]/8 p-3">
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Pago inicial ahora (opcional)
                    <DecimalInput
                      mode="money"
                      allowEmpty
                      value={creditInitial}
                      onValueChange={setCreditInitial}
                      placeholder="0 = todo a crédito"
                      className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 font-mono text-sm tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#c24a10] dark:text-[#d8bd7a]">
                    <input
                      type="checkbox"
                      checked={isCashea}
                      onChange={(event) => setIsCashea(event.target.checked)}
                      className="h-4 w-4 accent-[#ef5f18]"
                    />
                    <CasheaLogo size="sm" />
                    Venta con Cashea
                  </label>
                  {isCashea ? (
                    <>
                      <label className="block text-xs text-slate-500 dark:text-slate-400">
                        Cuotas (cada 14 días)
                        <input
                          type="number"
                          min={1}
                          max={36}
                          value={casheaCount}
                          onChange={(event) =>
                            setCasheaCount(
                              Math.min(
                                Math.max(Number(event.target.value) || 1, 1),
                                36,
                              ),
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 font-mono text-sm tabular-nums"
                        />
                      </label>
                      <label className="block text-xs text-slate-500 dark:text-slate-400">
                        Primera cuota
                        <input
                          type="date"
                          value={casheaFirstDueDate}
                          onChange={(event) =>
                            setCasheaFirstDueDate(event.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 text-sm"
                        />
                      </label>
                      {casheaEntries.length > 0 ? (
                        <div>
                          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c24a10]">
                            <CasheaLogo size="sm" />
                            Cuotas que paga Cashea
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {casheaEntries.map((entry) => (
                              <li
                                key={entry.number}
                                className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300"
                              >
                                <span className="font-mono">
                                  {entry.number}.{" "}
                                  {entry.date.toLocaleDateString("es-VE", {
                                    day: "2-digit",
                                    month: "short",
                                  })}
                                </span>
                                <span className="font-mono font-semibold tabular-nums">
                                  ${entry.amountUSD.toFixed(2)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lo financiado no se carga al saldo del cliente: lo paga
                        Cashea.
                      </p>
                    </>
                  ) : (
                    <>
                      <label className="block text-xs text-slate-500 dark:text-slate-400">
                        Forma de cobro
                        <select
                          value={creditCadence}
                          onChange={(event) =>
                            setCreditCadence(
                              event.target.value as TenantSettings["credit"]["cadence"],
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 text-sm"
                        >
                          {(
                            Object.keys(CREDIT_CADENCE_LABELS) as Array<
                              keyof typeof CREDIT_CADENCE_LABELS
                            >
                          ).map((key) => (
                            <option key={key} value={key}>
                              {CREDIT_CADENCE_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {creditCadence === "QUINCENAL" ||
                      creditCadence === "EVERY_N_DAYS" ? (
                        <label className="block text-xs text-slate-500 dark:text-slate-400">
                          Días entre cobros
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={creditDays}
                            onChange={(event) =>
                              setCreditDays(Number(event.target.value) || 15)
                            }
                            className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 font-mono text-sm tabular-nums"
                          />
                        </label>
                      ) : null}
                      {creditCadence === "MONTHLY" ? (
                        <label className="block text-xs text-slate-500 dark:text-slate-400">
                          Día del mes de cobro
                          <input
                            type="number"
                            min={1}
                            max={28}
                            value={creditMonthlyDay}
                            onChange={(event) =>
                              setCreditMonthlyDay(Number(event.target.value) || 1)
                            }
                            className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 font-mono text-sm tabular-nums"
                          />
                        </label>
                      ) : null}
                      {schedule.length > 0 ? (
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c24a10]">
                            Cómo caen los pagos
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {schedule.map((entry) => (
                              <li
                                key={entry.date.toISOString()}
                                className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300"
                              >
                                <span className="font-mono">
                                  {entry.date.toLocaleDateString("es-VE", {
                                    day: "2-digit",
                                    month: "short",
                                  })}
                                </span>
                                <span className="font-mono font-semibold tabular-nums">
                                  saldo ${entry.balanceUSD.toFixed(2)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {creditCadence === "FREE"
                            ? "Sin fechas fijas: se cobra por abonos."
                            : "El inicial cubre el total: nada pendiente."}
                        </p>
                      )}
                    </>
                  )}
                </div>
              ) : null}

              {mode !== "order" ? (
                <label className="block text-[12px] font-medium text-base-content/60">
                  <span className="flex items-center gap-1.5">
                    Medio de cobro
                    {methodCode === "CASHEA" ? <CasheaLogo size="sm" /> : null}
                  </span>
                  <select
                    value={methodCode}
                    onChange={(event) => handleMethodChange(event.target.value)}
                    className="mt-1 h-9 w-full rounded-[4px] border border-secondary/15 bg-white px-2.5 text-sm text-base-content outline-none transition-[border-color,box-shadow] placeholder:text-base-content/40 focus:border-primary focus:ring-4 focus:ring-primary/15"
                  >
                    {methods.map((method) => (
                      <option key={method.code} value={method.code}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {mode !== "order" &&
              currentMethodDetail &&
              methodCode !== "CASHEA" ? (
                <div className="rounded-[4px] border border-secondary/20 bg-secondary/[0.06] p-3 text-xs">
                  <p className="font-semibold text-[11px] uppercase tracking-wider text-secondary dark:text-secondary-content/80">
                    Datos para el cobro (
                    {methods.find((m) => m.code === methodCode)?.label ||
                      methodCode}
                    ):
                  </p>
                  <p className="mt-1 whitespace-pre-line font-mono text-xs text-slate-800 dark:text-slate-200">
                    {currentMethodDetail}
                  </p>
                </div>
              ) : null}

              {mode === "now" && methodCode === "CASHEA" ? (
                <div className="space-y-3 rounded-2xl border border-[#ef5f18]/40 bg-[#ef5f18]/8 p-4">
                  <div className="flex items-center justify-between border-b border-[#ef5f18]/20 pb-2">
                    <div className="flex items-center gap-1.5">
                      <CasheaLogo size="sm" />
                      <span className="text-xs font-bold text-[#c24a10] dark:text-[#d8bd7a]">
                        Venta con Cashea (BNPL)
                      </span>
                    </div>
                    <Link
                      href="/dashboard/configuracion"
                      className="text-[10px] font-semibold text-[#ef5f18] hover:underline"
                    >
                      {casheaConfig.allianceType === "EXPRESS"
                        ? "Aliado Express"
                        : "Aliado Base"}
                    </Link>
                  </div>

                  {/* Inicial en Caja */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Inicial del cliente (en caja)
                      </label>
                      <span className="font-mono text-xs font-bold text-[#ef5f18]">
                        ${Number(casheaInitialAmount || 0).toFixed(2)} USD
                      </span>
                    </div>

                    <div className="mt-1 flex gap-1.5">
                      {[40, 50, 60].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setCasheaDownPercent(pct);
                            const val =
                              Math.round(totals.totalUSD * (pct / 100) * 100) /
                              100;
                            setCasheaInitialAmount(val.toFixed(2));
                          }}
                          className={`flex-1 rounded-lg border py-1 text-[11px] font-semibold transition-colors ${
                            casheaDownPercent === pct
                              ? "border-[#ef5f18] bg-[#ef5f18] text-white"
                              : "border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>

                    <div className="mt-2">
                      <DecimalInput
                        mode="money"
                        allowEmpty
                        value={casheaInitialAmount}
                        onValueChange={(val) => {
                          setCasheaInitialAmount(val);
                          setCasheaDownPercent(0);
                        }}
                        placeholder="Monto inicial en USD"
                        className="w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 font-mono text-sm"
                      />
                    </div>
                  </div>

                  {/* Método con el que el cliente paga la inicial */}
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                      ¿Con qué paga la inicial en caja?
                      <select
                        value={casheaInitialMethodCode}
                        onChange={(e) =>
                          setCasheaInitialMethodCode(e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-[#261a66]/15 dark:border-white/15 bg-white/70 dark:bg-slate-950/40 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                      >
                        {methods
                          .filter((m) => m.code !== "CASHEA")
                          .map((m) => (
                            <option key={m.code} value={m.code}>
                              {m.label} ({m.currency})
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>

                  {/* Saldo Financiado */}
                  <div className="flex justify-between rounded-lg bg-white/60 p-2 text-xs dark:bg-slate-900/60">
                    <span className="text-slate-600 dark:text-slate-400">
                      Saldo financiado por Cashea:
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      ${casheaFinancedTotal.toFixed(2)} USD
                    </span>
                  </div>

                  {/* Desglose de cómo cae el dinero */}
                  <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                      <p className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                        <Coins className="h-3.5 w-3.5 text-[#ef5f18]" />
                        Cómo te caerá el dinero:
                      </p>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {casheaConfig.allianceType === "EXPRESS"
                          ? "Express (Pronto Pago)"
                          : "Base (Por Cuota)"}
                      </span>
                    </div>

                    {casheaConfig.allianceType === "EXPRESS" &&
                    casheaExpressSchedule ? (
                      <div className="mt-2 space-y-1.5">
                        <div className="rounded-lg bg-emerald-50/80 p-2 dark:bg-emerald-950/30">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <Zap className="h-3.5 w-3.5 text-emerald-600" />
                            Liquidación Semanal Adelantada
                          </div>
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                            Cashea te transferirá el 100% financiado el próximo{" "}
                            <strong className="text-slate-900 dark:text-slate-100">
                              {casheaExpressSchedule.settlementDate.toLocaleDateString(
                                "es-VE",
                                {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                },
                              )}
                            </strong>
                            .
                          </p>
                          <div className="mt-2 flex justify-between border-t border-emerald-200/60 pt-1.5 text-[11px] dark:border-emerald-900/40">
                            <span>Monto financiado:</span>
                            <span className="font-mono">
                              ${casheaExpressSchedule.gross.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px] text-rose-600 dark:text-rose-400">
                            <span>
                              Tarifa ({casheaExpressSchedule.baseCommPct}% base +{" "}
                              {casheaExpressSchedule.expCommPct}% express):
                            </span>
                            <span className="font-mono">
                              -${casheaExpressSchedule.fee.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-emerald-300/60 pt-1 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                            <span>Neto a recibir en cuenta:</span>
                            <span className="font-mono">
                              +${casheaExpressSchedule.net.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-1">
                        <p className="text-[10px] text-slate-500">
                          Liquidación quincenal conforme el cliente paga sus cuotas:
                        </p>
                        {casheaBaseSchedule.map((cuota) => (
                          <div
                            key={cuota.installmentNumber}
                            className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300"
                          >
                            <span>
                              Cuota {cuota.installmentNumber} (
                              {cuota.date.toLocaleDateString("es-VE", {
                                day: "numeric",
                                month: "short",
                              })}
                              ):
                            </span>
                            <span className="font-mono">
                              ${cuota.gross.toFixed(2)} -{" "}
                              {casheaConfig.baseCommissionPercent}% ={" "}
                              <strong className="text-slate-900 dark:text-white">
                                ${cuota.net.toFixed(2)}
                              </strong>
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between border-t border-slate-200 pt-1 text-xs font-bold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                          <span>Total neto a recibir:</span>
                          <span className="font-mono">
                            +$
                            {casheaBaseSchedule
                              .reduce((acc, c) => acc + c.net, 0)
                              .toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className={mode !== "now" ? "hidden" : ""}>
                  <label className="block text-[12px] font-medium text-base-content/60">
                    Monto cobrado
                    <span className="ml-1 font-semibold text-primary">
                      ({currency})
                    </span>
                    <DecimalInput
                      mode="money"
                      allowEmpty
                      value={amount}
                      onValueChange={setAmount}
                      className="mt-1 !h-10 w-full rounded-[4px] border border-secondary/15 bg-white px-2.5 font-mono text-lg tabular-nums text-base-content outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-4 focus:ring-primary/15"
                    />
                    <AmountEquivalents
                      amount={Number(amount)}
                      currency={currency}
                      rates={rates}
                      className="mt-1 text-[11px] text-slate-500 dark:text-slate-400"
                    />
                  </label>
                </div>
              )}

              <label className="block text-[12px] font-medium text-base-content/60">
                Notas (opcional)
                <input
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Referencia, aclaración…"
                  className="mt-1 h-9 w-full rounded-[4px] border border-secondary/15 bg-white px-2.5 text-sm text-base-content outline-none transition-[border-color,box-shadow] placeholder:text-base-content/40 focus:border-primary focus:ring-4 focus:ring-primary/15"
                />
              </label>

              <button
                type="button"
                disabled={
                  busy ||
                  cart.length === 0 ||
                  creditRequiresClient(mode, clientId)
                }
                onClick={() => void handleSubmit()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-[4px] bg-primary text-[15px] font-semibold text-base-content transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Receipt className="h-4 w-4" />
                )}
                {mode === "order" ? "Crear" : "Cobrar"}
              </button>
            </div>
          </div>
        </aside>
      </div>
      {completedSale ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-sale-done-title"
        >
          <div className={`w-full max-w-lg rounded-3xl p-5 sm:p-6 space-y-4 ${GLASS}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                  Venta registrada
                </p>
                <h2
                  id="pos-sale-done-title"
                  className="mt-1 text-xl font-semibold tracking-tight text-[#0f0a26] dark:text-slate-100"
                >
                  Factura {completedSale.saleNumber}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={closeCompletedSale}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/60 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {completedSale.link ? (
              <div className="rounded-xl border border-[#261a66]/12 dark:border-white/10 p-3 space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enlace público de la factura (el comprador lo puede pegar en
                  Compras → Importar):
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-white/70 dark:bg-slate-950/40 px-2.5 py-1.5 font-mono text-xs text-[#0f0a26] dark:text-slate-200">
                    {completedSale.link}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCompletedLink()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#261a66] px-3 py-1.5 text-xs font-semibold text-[#e5e8ef] hover:bg-[#33237f]"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </button>
                  <Link
                    href={completedSale.link}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#261a66]/15 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Ver factura
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                No se pudo generar el enlace público ahora. La venta quedó
                registrada y el Excel sigue disponible.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {completedSale.excelFile ? (
                <button
                  type="button"
                  onClick={downloadCompletedExcel}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#ef5f18] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ff7a3d]"
                >
                  <Download className="h-4 w-4" /> Descargar Excel
                </button>
              ) : null}
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {completedSale.excelStored
                  ? "Excel guardado en MinIO"
                  : "Excel generado localmente"}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
