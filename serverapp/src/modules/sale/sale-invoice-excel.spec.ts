import {
  buildSaleInvoiceSheetRows,
  buildSaleInvoiceWorkbookBuffer,
} from "./sale-invoice-excel";

describe("sale-invoice-excel", () => {
  const data = {
    issuerName: "Tienda Norte",
    saleNumber: "VTA-00012",
    issueDate: new Date("2026-12-28T12:00:00.000Z"),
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

  it("writes header, item columns and totals", () => {
    const rows = buildSaleInvoiceSheetRows(data);
    expect(rows[0]).toEqual(["Factura", "VTA-00012"]);
    expect(rows[5][0]).toBe("sku");
    expect(rows[6][0]).toBe("ARROZ-1KG");
    expect(rows).toContainEqual(["Total USD", 5]);
  });

  it("builds a valid xlsx buffer", () => {
    const buffer = buildSaleInvoiceWorkbookBuffer(data);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(100);
    // XLSX files are ZIP archives starting with PK.
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
  });
});
