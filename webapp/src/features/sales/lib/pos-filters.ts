/**
 * Pure POS catalog filters: type (server-side params), availability (stock
 * bucket), category and text search. Kept out of the page so vitest covers
 * the exact predicates the cashier sees.
 */

export type ProductKindFilter = "todos" | "producto" | "material" | "servicio";
export type ProductStockFilter = "todos" | "con_stock" | "sin_stock" | "bajo_pedido";

export const PRODUCT_KIND_LABELS: Record<ProductKindFilter, string> = {
  todos: "Todos",
  producto: "Productos",
  material: "Materiales",
  servicio: "Servicios",
};

export const PRODUCT_KIND_NOUN: Record<ProductKindFilter, string> = {
  todos: "productos",
  producto: "productos",
  material: "materiales",
  servicio: "servicios",
};

export const PRODUCT_STOCK_LABELS: Record<ProductStockFilter, string> = {
  todos: "Todos",
  con_stock: "Con stock",
  sin_stock: "Sin stock",
  bajo_pedido: "Bajo pedido",
};

export type ProductStockBucket =
  | "servicio"
  | "con_stock"
  | "sin_stock"
  | "bajo_pedido";

export function productStockBucket(product: {
  isService?: boolean | null;
  madeToOrder?: boolean | null;
  stock?: string | number | null;
}): ProductStockBucket {
  if (product.isService) return "servicio";
  if (product.madeToOrder) return "bajo_pedido";
  const stock = Number(product.stock ?? 0);
  return Number.isFinite(stock) && stock > 0 ? "con_stock" : "sin_stock";
}

export function kindParams(kind: ProductKindFilter): Record<string, unknown> {
  switch (kind) {
    case "producto":
      return { excludeRawMaterials: true, isService: false };
    case "material":
      return { isRawMaterial: true };
    case "servicio":
      return { isService: true };
    default:
      return {};
  }
}

export interface PosFilterInput<T> {
  kind: ProductKindFilter;
  stock: ProductStockFilter;
  categoryId: string;
  query: string;
}

export function filterPosProducts<
  T extends {
    name: string;
    sku: string;
    barcode?: string | null;
    categoryId?: string | null;
    isService?: boolean | null;
    madeToOrder?: boolean | null;
    stock?: string | number | null;
  },
>(products: T[], filters: PosFilterInput<T>): T[] {
  const term = filters.query.trim().toLowerCase();
  return products.filter((product) => {
    if (
      filters.stock !== "todos" &&
      productStockBucket(product) !== filters.stock
    ) {
      return false;
    }
    if (
      filters.categoryId !== "todos" &&
      filters.categoryId !== "" &&
      (product.categoryId ?? "") !== filters.categoryId
    ) {
      return false;
    }
    if (!term) return true;
    return [product.name, product.sku, product.barcode ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });
}

export interface FlatCategory {
  id: string;
  name: string;
}

/** Flattens the category tree returned by `/api/categories/mine`. */
export function flattenCategoryTree(
  nodes: Array<{
    id: string;
    name: string;
    subCategories?: Array<{ id: string; name: string; subCategories?: unknown[] }>;
  }> | null | undefined,
): FlatCategory[] {
  const out: FlatCategory[] = [];
  const walk = (
    list: Array<{
      id: string;
      name: string;
      subCategories?: Array<unknown>;
    }> | undefined,
    depth: number,
  ) => {
    for (const node of list ?? []) {
      if (!node || typeof node !== "object") continue;
      out.push({ id: node.id, name: `${"· ".repeat(depth)}${node.name}` });
      walk(
        Array.isArray(node.subCategories)
          ? (node.subCategories as Array<{
              id: string;
              name: string;
              subCategories?: Array<unknown>;
            }>)
          : undefined,
        depth + 1,
      );
    }
  };
  walk(nodes ?? [], 0);
  return out;
}
