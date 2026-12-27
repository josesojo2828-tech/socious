import { describe, expect, it } from "vitest";
import {
  filterPosProducts,
  flattenCategoryTree,
  kindParams,
  productStockBucket,
} from "./pos-filters";

const products = [
  {
    id: "1",
    name: "Arroz 1kg",
    sku: "ARROZ-1",
    barcode: "7791",
    categoryId: "cat-a",
    isService: false,
    madeToOrder: false,
    stock: 10,
  },
  {
    id: "2",
    name: "Harina",
    sku: "HAR-1",
    categoryId: "cat-a",
    isService: false,
    madeToOrder: false,
    stock: 0,
  },
  {
    id: "3",
    name: "Torta",
    sku: "TOR-1",
    categoryId: "cat-b",
    isService: false,
    madeToOrder: true,
    stock: 0,
  },
  {
    id: "4",
    name: "Delivery",
    sku: "SRV-1",
    categoryId: null,
    isService: true,
    madeToOrder: false,
    stock: 0,
  },
];

describe("pos filters", () => {
  it("classifies stock availability", () => {
    expect(productStockBucket(products[0])).toBe("con_stock");
    expect(productStockBucket(products[1])).toBe("sin_stock");
    expect(productStockBucket(products[2])).toBe("bajo_pedido");
    expect(productStockBucket(products[3])).toBe("servicio");
  });

  it("filters out-of-stock products without losing the others", () => {
    const result = filterPosProducts(products, {
      kind: "todos",
      stock: "sin_stock",
      categoryId: "",
      query: "",
    });
    expect(result.map((p) => p.name)).toEqual(["Harina"]);
  });

  it("combines stock, category and text search", () => {
    const result = filterPosProducts(products, {
      kind: "todos",
      stock: "con_stock",
      categoryId: "cat-a",
      query: "arroz",
    });
    expect(result.map((p) => p.id)).toEqual(["1"]);
  });

  it("maps kind params for the backend", () => {
    expect(kindParams("producto")).toEqual({
      excludeRawMaterials: true,
      isService: false,
    });
    expect(kindParams("material")).toEqual({ isRawMaterial: true });
    expect(kindParams("servicio")).toEqual({ isService: true });
    expect(kindParams("todos")).toEqual({});
  });

  it("flattens nested category trees", () => {
    expect(
      flattenCategoryTree([
        {
          id: "1",
          name: "Alimentos",
          subCategories: [{ id: "2", name: "Granos" }],
        },
      ]),
    ).toEqual([
      { id: "1", name: "Alimentos" },
      { id: "2", name: "· Granos" },
    ]);
  });
});
