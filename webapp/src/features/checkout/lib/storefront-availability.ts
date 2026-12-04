import type { PublicProduct } from "@/features/checkout/types/checkout.type";

/**
 * Public storefront availability for a catalog product.
 *
 * `out` blocks the add-to-cart action. A product with no stock stays buyable
 * only when it is made to order (bajo pedido); otherwise it is sold out.
 */
export interface StorefrontAvailability {
  /** True when the add-to-cart action must stay disabled. */
  out: boolean;
  /** Compact quantity line, e.g. "Disponibles: 5 UND". */
  quantityLabel: string;
  /** CTA label: "Agregar", "Bajo pedido" or "Agotado". */
  buttonLabel: "Agregar" | "Bajo pedido" | "Agotado";
}

type AvailabilityInput = Pick<PublicProduct, "stock" | "unit" | "madeToOrder">;

export function storefrontAvailability(
  product: AvailabilityInput,
): StorefrontAvailability {
  const parsed = Number(product.stock);
  const stock = Number.isFinite(parsed) ? parsed : 0;
  const madeToOrder = product.madeToOrder === true;

  const out = stock <= 0 && !madeToOrder;
  const buttonLabel =
    stock > 0 ? "Agregar" : madeToOrder ? "Bajo pedido" : "Agotado";

  return {
    out,
    quantityLabel: `Disponibles: ${stock} ${product.unit}`,
    buttonLabel,
  };
}
