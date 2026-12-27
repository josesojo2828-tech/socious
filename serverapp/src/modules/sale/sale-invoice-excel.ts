import * as XLSX from "xlsx";

export interface SaleInvoiceExcelItem {
  sku?: string | null;
  productName: string;
  quantity: number;
  unit?: string | null;
  unitPriceUSD: number;
  discountUSD?: number;
  taxRate?: number;
  totalUSD: number;
}

export interface SaleInvoiceExcelInput {
  issuerName?: string | null;
  saleNumber: string;
  issueDate: Date | string;
  customerName?: string | null;
  items: SaleInvoiceExcelItem[];
  subtotalUSD: number;
  discountUSD: number;
  taxUSD: number;
  totalUSD: number;
  totalVES: number;
  totalUSDT: number;
  rateBcv: number;
  rateUsdt: number;
}

const r2 = (value: number) =>
  Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

export function buildSaleInvoiceSheetRows(
  data: SaleInvoiceExcelInput,
): (string | number)[][] {
  const date =
    typeof data.issueDate === "string"
      ? data.issueDate.slice(0, 10)
      : data.issueDate.toISOString().slice(0, 10);
  return [
    ["Factura", data.saleNumber],
    ["Emisor", data.issuerName ?? ""],
    ["Fecha", date],
    ["Cliente", data.customerName ?? ""],
    [],
    [
      "sku",
      "producto",
      "cantidad",
      "unidad",
      "precio_unitario_usd",
      "descuento_usd",
      "impuesto_pct",
      "total_usd",
    ],
    ...data.items.map((item) => [
      item.sku ?? "",
      item.productName,
      r2(item.quantity),
      item.unit ?? "",
      r2(item.unitPriceUSD),
      r2(item.discountUSD ?? 0),
      r2(item.taxRate ?? 0),
      r2(item.totalUSD),
    ]),
    [],
    ["Subtotal USD", r2(data.subtotalUSD)],
    ["Descuento USD", r2(data.discountUSD)],
    ["Impuesto USD", r2(data.taxUSD)],
    ["Total USD", r2(data.totalUSD)],
    ["Total VES", r2(data.totalVES)],
    ["Total USDT", r2(data.totalUSDT)],
    ["Tasa BCV", data.rateBcv],
    ["Tasa USDT", data.rateUsdt],
  ];
}

export function buildSaleInvoiceWorkbookBuffer(
  data: SaleInvoiceExcelInput,
): Buffer {
  const worksheet = XLSX.utils.aoa_to_sheet(buildSaleInvoiceSheetRows(data));
  worksheet["!cols"] = [
    { wch: 16 },
    { wch: 36 },
    { wch: 12 },
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Factura");
  return XLSX.write(workbook, {
    bookType: "xlsx",
    type: "buffer",
  }) as Buffer;
}
