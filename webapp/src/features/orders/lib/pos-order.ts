import type { Client } from "@/features/clients/types/client.type";

export interface PosOrderItemPayload {
  productId: string;
  quantity: number;
  priceUSD?: number;
}

export interface BuildPosOrderPayloadInput {
  organizationSlug: string;
  client: Pick<Client, "id" | "name" | "email" | "phone">;
  coordination?: string | null;
  items: PosOrderItemPayload[];
}

/**
 * POS "Pedido" mode payload: the selected client anchors the order. Email and
 * phone are copied when the client has them, but neither is mandatory — the
 * inbox only needs the client.
 */
export function buildPosOrderPayload(
  input: BuildPosOrderPayloadInput,
): Record<string, unknown> {
  const email = input.client.email?.trim();
  const phone = input.client.phone?.trim();
  return {
    organizationSlug: input.organizationSlug,
    customerName: input.client.name.trim(),
    clientId: input.client.id,
    ...(email ? { customerEmail: email } : {}),
    ...(phone ? { customerPhone: phone } : {}),
    ...(input.coordination ? { coordination: input.coordination } : {}),
    items: input.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      ...(item.priceUSD !== undefined ? { priceUSD: item.priceUSD } : {}),
    })),
  };
}
