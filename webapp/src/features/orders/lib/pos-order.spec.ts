import { describe, expect, it } from "vitest";
import { buildPosOrderPayload } from "./pos-order";

const baseClient = {
  id: "c1",
  name: "Ana Pérez",
  email: null,
  phone: null,
};

describe("buildPosOrderPayload", () => {
  it("omits email and phone when the client has none (client-only order)", () => {
    const payload = buildPosOrderPayload({
      organizationSlug: "mi-tienda",
      client: baseClient,
      items: [{ productId: "p1", quantity: 2, priceUSD: 5 }],
    });

    expect(payload).toEqual({
      organizationSlug: "mi-tienda",
      customerName: "Ana Pérez",
      clientId: "c1",
      items: [{ productId: "p1", quantity: 2, priceUSD: 5 }],
    });
    expect("customerEmail" in payload).toBe(false);
    expect("customerPhone" in payload).toBe(false);
  });

  it("copies present contacts trimmed and the coordination when set", () => {
    const payload = buildPosOrderPayload({
      organizationSlug: "mi-tienda",
      client: {
        ...baseClient,
        email: "  ana@cliente.test ",
        phone: " 584241234567 ",
      },
      coordination: "WHATSAPP",
      items: [{ productId: "p1", quantity: 1 }],
    });

    expect(payload).toMatchObject({
      customerEmail: "ana@cliente.test",
      customerPhone: "584241234567",
      coordination: "WHATSAPP",
    });
    expect(payload.items).toEqual([{ productId: "p1", quantity: 1 }]);
  });

  it("ignores blank contacts", () => {
    const payload = buildPosOrderPayload({
      organizationSlug: "mi-tienda",
      client: { ...baseClient, email: "ana@cliente.test", phone: "   " },
      items: [],
    });

    expect(payload.customerEmail).toBe("ana@cliente.test");
    expect("customerPhone" in payload).toBe(false);
  });
});
