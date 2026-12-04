import type { SaleItemInput } from "../types/sale.type";

/**
 * Pure helpers for appending products to an active sale
 * (POST /api/sales/:id/items). Kept outside the component so vitest (node
 * env, no DOM) can pin the exact body the backend DTO accepts.
 */

/** One pending line of the "Agregar productos" panel. */
export interface AddItemLine {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceUSD: number;
  discountUSD: number;
  taxRate: number;
}

/** The catalog fields the panel needs to seed a line. */
export interface AddItemProduct {
  id: string;
  name: string;
  salePriceUSD: string | number;
  taxRate?: string | number | null;
}

function toNumber(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Product → line: starts at quantity 1 with the catalog price and tax. */
export function createAddItemLine(product: AddItemProduct): AddItemLine {
  return {
    productId: product.id,
    productName: product.name,
    quantity: 1,
    unitPriceUSD: toNumber(product.salePriceUSD),
    discountUSD: 0,
    taxRate: toNumber(product.taxRate),
  };
}

/**
 * Body for POST /api/sales/:id/items: the `{ items }` envelope the backend
 * requires. Lines without a positive quantity are dropped; `presentationId`
 * is never emitted because the panel sells products, not presentations.
 */
export function buildAddItemsPayload(lines: AddItemLine[]): {
  items: SaleItemInput[];
} {
  const items = lines
    .filter((line) => Number.isFinite(line.quantity) && line.quantity > 0)
    .map((line) => ({
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
      unitPriceUSD: line.unitPriceUSD,
      discountUSD: line.discountUSD || 0,
      taxRate: line.taxRate || 0,
    }));

  return { items };
}

/** Line preview: (quantity × price − discount) plus tax, in USD. */
export function addItemLineTotal(line: AddItemLine): number {
  const gross = Math.max(
    0,
    line.quantity * line.unitPriceUSD - (line.discountUSD || 0),
  );
  const tax = (gross * (line.taxRate || 0)) / 100;
  return roundMoney(gross + tax);
}
