import { describe, expect, it } from "vitest";
import { storefrontAvailability } from "./storefront-availability";

describe("storefrontAvailability", () => {
  it("shows the available quantity and allows buying when in stock", () => {
    const view = storefrontAvailability({
      stock: "12",
      unit: "UND",
      madeToOrder: false,
    });

    expect(view.quantityLabel).toBe("Disponibles: 12 UND");
    expect(view.out).toBe(false);
    expect(view.buttonLabel).toBe("Agregar");
  });

  it("blocks a regular product when stock is zero or negative as agotado", () => {
    for (const stock of [0, -2]) {
      const view = storefrontAvailability({
        stock,
        unit: "UND",
        madeToOrder: false,
      });

      expect(view.out).toBe(true);
      expect(view.buttonLabel).toBe("Agotado");
    }
  });

  it("allows a made-to-order product at zero as bajo pedido", () => {
    const view = storefrontAvailability({
      stock: 0,
      unit: "UND",
      madeToOrder: true,
    });

    expect(view.out).toBe(false);
    expect(view.buttonLabel).toBe("Bajo pedido");
  });
});
