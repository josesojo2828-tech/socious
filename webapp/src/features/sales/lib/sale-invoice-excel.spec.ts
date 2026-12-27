import { describe, expect, it } from "vitest";
import {
  buildInvoiceSheetRows,
  invoiceExcelFilename,
  type SaleInvoiceExcelData,
} from "./sale-invoice-excel";

const data: SaleInvoiceExcelData = {
  issuerName: "Tienda Norte",
  saleNumber: "VTA-00012",
  issueDate: "2026-12-28",
  customerName: "Cliente Sur",
  items: [
    {
      sku: "ARROZ-1KG",
      productName: "Arroz 1kg",
      quantity: 2,
      unit: "UND",
      unitPriceUSD: 2.5,
      discountUSD: 0,
      taxRate: 0,
      totalUSD: 5,
    },
  ],
  subtotalUSD: 5,
  discountUSD: 0,
  taxUSD: 0,
  totalUSD: 5,
  totalVES: 4000,
  totalUSDT: 4.5,
  rateBcv: 800,
  rateUsdt: 888.89,
};

describe("sale invoice excel", () => {
  it("writes the header, item columns and totals", () => {
    const rows = buildInvoiceSheetRows(data);
    expect(rows[0]).toEqual(["Factura", "VTA-00012"]);
    expect(rows[5]).toEqual([
      "sku",
      "producto",
      "cantidad",
      "unidad",
      "precio_unitario_usd",
      "descuento_usd",
      "impuesto_pct",
      "total_usd",
    ]);
    expect(rows[6]).toEqual([
      "ARROZ-1KG",
      "Arroz 1kg",
      2,
      "UND",
      2.5,
      0,
      0,
      5,
    ]);
    expect(rows).toContainEqual(["Total USD", 5]);
  });

  it("builds a safe filename per sale number", () => {
    expect(invoiceExcelFilename("VTA-00012")).toBe("factura-VTA-00012.xlsx");
    expect(invoiceExcelFilename("VTA/000 12")).toBe("factura-VTA-000-12.xlsx");
  });
});
