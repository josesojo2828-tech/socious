import { describe, expect, it } from "vitest";
import {
  addItemLineTotal,
  buildAddItemsPayload,
  createAddItemLine,
  type AddItemLine,
} from "./sale-items";

const product = {
  id: "p-1",
  name: "Harina PAN 1kg",
  salePriceUSD: "1.25",
  taxRate: "16",
};

const line = (overrides: Partial<AddItemLine> = {}): AddItemLine => ({
  productId: "p-1",
  productName: "Harina PAN 1kg",
  quantity: 2,
  unitPriceUSD: 1.25,
  discountUSD: 0,
  taxRate: 16,
  ...overrides,
});

describe("sale-items (append products to an active sale)", () => {
  describe("createAddItemLine", () => {
    it("defaults quantity to 1 and copies price and tax from the product", () => {
      expect(createAddItemLine(product)).toEqual({
        productId: "p-1",
        productName: "Harina PAN 1kg",
        quantity: 1,
        unitPriceUSD: 1.25,
        discountUSD: 0,
        taxRate: 16,
      });
    });

    it("turns missing or non-numeric catalog values into zero", () => {
      expect(
        createAddItemLine({
          id: "p-2",
          name: "Sin precio",
          salePriceUSD: undefined as never,
          taxRate: null,
        }),
      ).toEqual({
        productId: "p-2",
        productName: "Sin precio",
        quantity: 1,
        unitPriceUSD: 0,
        discountUSD: 0,
        taxRate: 0,
      });
    });
  });

  describe("buildAddItemsPayload", () => {
    it("maps the exact body POST /api/sales/:id/items expects", () => {
      expect(buildAddItemsPayload([line()])).toEqual({
        items: [
          {
            productId: "p-1",
            productName: "Harina PAN 1kg",
            quantity: 2,
            unitPriceUSD: 1.25,
            discountUSD: 0,
            taxRate: 16,
          },
        ],
      });
    });

    it("drops zero and negative quantities and keeps the rest", () => {
      expect(
        buildAddItemsPayload([
          line({ productId: "p-1", quantity: 1 }),
          line({ productId: "p-2", quantity: 0 }),
          line({ productId: "p-3", quantity: -2 }),
        ]),
      ).toEqual({
        items: [
          {
            productId: "p-1",
            productName: "Harina PAN 1kg",
            quantity: 1,
            unitPriceUSD: 1.25,
            discountUSD: 0,
            taxRate: 16,
          },
        ],
      });
    });

    it("never emits presentationId when the line has none", () => {
      const payload = buildAddItemsPayload([line()]);
      expect(payload.items[0]).not.toHaveProperty("presentationId");
    });
  });

  describe("addItemLineTotal", () => {
    it("subtotal minus discount plus tax", () => {
      // 2 × 1.25 = 2.50; minus 0.50 = 2.00; 16% tax = 0.32 → 2.32
      expect(addItemLineTotal(line({ discountUSD: 0.5 }))).toBe(2.32);
    });

    it("clamps a discount larger than the line to zero gross", () => {
      expect(addItemLineTotal(line({ discountUSD: 10 }))).toBe(0);
    });
  });
});
