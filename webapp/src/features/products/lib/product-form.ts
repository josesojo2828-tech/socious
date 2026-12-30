import type { Category, Product, ProductStatus } from "../types/product.type";

/**
 * Pure inventory logic (S7): form payloads and stock arithmetic, mirroring the
 * backend rules so the UI can warn before the API refuses.
 *
 * The product PATCH body must NOT carry `stock` (the backend rejects unknown
 * fields), which is why the payload is mode-aware.
 */

export interface ProductForm {
  sku: string;
  name: string;
  barcode?: string;
  /** CSS color (`#rrggbb` or a short name); empty = sin color (S6). */
  color?: string;
  description?: string;
  costPriceUSD: number;
  salePriceUSD: number;
  wholesalePriceUSD?: number;
  /** Cantidad mínima de mayoreo (S2). */
  wholesaleMinQuantity?: number;
  stock?: number;
  minStock?: number;
  unit?: string;
  taxRate?: number;
  isService: boolean;
  /** Duración del servicio en minutos (agenda / reserva pública). */
  durationMinutes: number;
  isPublic: boolean;
  /** Bajo pedido: se puede vender sin stock (el backend lo deja ACTIVE). */
  madeToOrder: boolean;
  status: string;
  imageUrl?: string;
  categoryId?: string;
  supplierId?: string;
  /** Set by the variant copy route; sent only on create. */
  variantOfId?: string;
  /** BOM (S1): raw materials consumed per sold unit. */
  components: ProductComponentForm[];
  /** Control por rollos (S3): metros por rollo en vez de un stock suelto. */
  tracksLots: boolean;
}

/** One editable BOM row; quantity is a string in the form, number in the payload. */
export interface ProductComponentForm {
  componentId: string;
  quantity: string;
  /** Display data from the detail response (edit mode); not sent back. */
  component?: { name: string; sku?: string; stock?: string | number };
}

/** Blank form for the create route. */
export const EMPTY_PRODUCT_FORM: ProductForm = {
  sku: "",
  name: "",
  barcode: "",
  color: "",
  description: "",
  costPriceUSD: 0,
  salePriceUSD: 0,
  minStock: 0,
  stock: 0,
  unit: "UND",
  taxRate: 0,
  isService: false,
  durationMinutes: 30,
  isPublic: false,
  madeToOrder: false,
  status: "ACTIVE",
  categoryId: "",
  supplierId: "",
  components: [],
  tracksLots: false,
};

export const PRODUCT_STATUS_OPTIONS: { value: ProductStatus; label: string }[] =
  [
    { value: "ACTIVE", label: "Activo" },
    { value: "INACTIVE", label: "Inactivo" },
    { value: "OUT_OF_STOCK", label: "Sin stock" },
    { value: "ON_SALE", label: "En oferta" },
  ];

/** Editable form seeded from a stored product (decimal columns → numbers). */
export function toForm(product: Product): ProductForm {
  return {
    sku: product.sku,
    name: product.name,
    barcode: product.barcode ?? "",
    color: product.color ?? "",
    description: product.description ?? "",
    costPriceUSD: Number(product.costPriceUSD),
    salePriceUSD: Number(product.salePriceUSD),
    wholesalePriceUSD:
      product.wholesalePriceUSD === null ||
      product.wholesalePriceUSD === undefined
        ? undefined
        : Number(product.wholesalePriceUSD),
    wholesaleMinQuantity:
      product.wholesaleMinQuantity === null ||
      product.wholesaleMinQuantity === undefined
        ? undefined
        : Number(product.wholesaleMinQuantity),
    minStock: Number(product.minStock),
    stock: Number(product.stock),
    unit: product.unit,
    taxRate: Number(product.taxRate),
    isService: product.isService,
    durationMinutes: product.durationMinutes ?? 30,
    isPublic: product.isPublic,
    madeToOrder: product.madeToOrder ?? false,
    status: product.status,
    categoryId: product.categoryId ?? "",
    supplierId: product.supplierId ?? "",
    tracksLots: product.tracksLots ?? false,
    variantOfId: product.variantOfId ?? undefined,
    components: (product.components ?? []).map((row) => ({
      componentId: row.componentId,
      quantity: String(row.quantity),
      ...(row.component ? { component: row.component } : {}),
    })),
  };
}

/** The warning message to show, or null when the form can be submitted. */
export function validateProductForm(form: ProductForm): string | null {
  // S1: the SKU is optional; only the name is required.
  if (!form.name.trim()) {
    return "El nombre es obligatorio.";
  }
  for (const row of form.components) {
    const qty = Number(row.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return "Cada componente necesita una cantidad mayor que cero.";
    }
    if (row.componentId === form.variantOfId) {
      // no-op guard: self-reference is blocked in UI; backend re-checks too
    }
  }
  if (
    form.components.length > 0 &&
    new Set(form.components.map((row) => row.componentId)).size !==
      form.components.length
  ) {
    return "Hay componentes repetidos en la lista.";
  }
  return null;
}

/** Root + children as one option list, children marked with "↳ ". */
export function flattenCategories(categories: Category[]): Category[] {
  return categories.flatMap((root) => [
    root,
    ...(root.subCategories ?? []).map((child) => ({
      ...child,
      name: `↳ ${child.name}`,
    })),
  ]);
}

const trim = (value: string | undefined): string | undefined => {
  const value_ = value?.trim();
  return value_ ? value_ : undefined;
};

/**
 * Create sends the opening stock; update must not send `stock` at all.
 *
 * `durationMinutes` is only sent for services and only when it adds
 * information: non-services never carry it, and a default 30-minute service
 * omits it unless the stored duration was non-default (so changing 45 → 30 on
 * edit still reaches an updated backend, while older backends without the DTO
 * field keep accepting ordinary product/service writes).
 */
export function buildProductPayload(
  form: ProductForm,
  mode: "create" | "update",
  previousDurationMinutes?: number,
): Record<string, unknown> {
  const duration = Math.max(
    5,
    Math.min(480, Math.round(Number(form.durationMinutes) || 30)),
  );
  const includeDuration =
    form.isService && (duration !== 30 || (previousDurationMinutes ?? 30) !== 30);

  const payload: Record<string, unknown> = {
    sku: form.sku.trim(),
    name: form.name.trim(),
    barcode: trim(form.barcode) ?? null,
    color: trim(form.color) ?? null,
    description: trim(form.description) ?? null,
    costPriceUSD: Number(form.costPriceUSD) || 0,
    salePriceUSD: Number(form.salePriceUSD) || 0,
    wholesalePriceUSD:
      form.wholesalePriceUSD === undefined || form.wholesalePriceUSD === null
        ? null
        : Number(form.wholesalePriceUSD),
    wholesaleMinQuantity:
      form.wholesaleMinQuantity === undefined ||
      form.wholesaleMinQuantity === null
        ? null
        : Number(form.wholesaleMinQuantity),
    minStock: Number(form.minStock) || 0,
    unit: trim(form.unit) ?? "UND",
    taxRate: Number(form.taxRate) || 0,
    isService: form.isService,
    ...(includeDuration ? { durationMinutes: duration } : {}),
    isPublic: form.isPublic,
    madeToOrder: form.madeToOrder,
    tracksLots: form.tracksLots,
    status: form.status,
    imageUrl: trim(form.imageUrl) ?? null,
    categoryId: trim(form.categoryId) ?? null,
    supplierId: trim(form.supplierId) ?? null,
  };

  if (mode === "create") {
    if (form.variantOfId) payload.variantOfId = form.variantOfId;
    payload.stock = form.isService ? 0 : Number(form.stock) || 0;
  }

  // BOM (S1): always sent so an emptied list clears the server-side rows.
  payload.components = form.components.map((row) => ({
    componentId: row.componentId,
    quantity: Number(row.quantity),
  }));

  return payload;
}

/**
 * Total de mayoreo para la cantidad mínima (S2): `mínimo × costo unitario`.
 * `null` cuando falta alguno de los dos datos.
 */
export function wholesaleTotalUSD(
  form: Pick<ProductForm, "wholesaleMinQuantity" | "wholesalePriceUSD">,
): number | null {
  const min = Number(form.wholesaleMinQuantity ?? 0);
  const price = Number(form.wholesalePriceUSD ?? 0);
  if (!Number.isFinite(min) || !Number.isFinite(price)) return null;
  if (min <= 0 || price <= 0) return null;
  return Math.round((min * price + Number.EPSILON) * 100) / 100;
}

/** Texto que se muestra al lado del costo de mayoreo. */
export function wholesaleTotalLabel(
  form: Pick<ProductForm, "wholesaleMinQuantity" | "wholesalePriceUSD">,
): string {
  const total = wholesaleTotalUSD(form);
  if (total === null) return "Completá el mínimo y el costo por unidad.";
  return `= $${total.toFixed(2)} por ${form.wholesaleMinQuantity} unidades`;
}

/** Below (or at) the minimum, and only tracked products count. */
export function isLowStock(product: Product): boolean {
  if (product.isService) return false;
  return Number(product.stock) <= Number(product.minStock);
}

export type StockAdjustType = "IN" | "OUT" | "ADJUSTMENT";

export interface StockInput {
  type: StockAdjustType;
  quantity: number;
  newStock?: number;
  reference?: string;
  notes?: string;
}

/**
 * The stock the backend would end up with, or `null` when the movement is not
 * allowed (an OUT bigger than the stock — the API refuses it with a 400).
 */
export function stockAfter(
  current: number,
  input: StockInput,
): number | null {
  const safeCurrent = Number.isFinite(current) ? current : 0;

  if (input.type === "ADJUSTMENT") {
    const target = Number(input.newStock);
    if (!Number.isFinite(target) || target < 0) return null;
    return Math.round(target * 100) / 100;
  }

  const quantity = Number(input.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  const next =
    input.type === "IN"
      ? safeCurrent + quantity
      : safeCurrent - quantity;

  if (next < -1e-9) return null;
  return Math.round(Math.max(0, next) * 100) / 100;
}

/** Body for POST /api/products/:id/stock (mirrors AdjustStockDto). */
export function buildStockPayload(input: StockInput) {
  return {
    type: input.type,
    quantity: input.quantity,
    ...(input.type === "ADJUSTMENT" && input.newStock !== undefined
      ? { newStock: input.newStock }
      : {}),
    ...(input.reference?.trim() ? { reference: input.reference.trim() } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
  };
}
