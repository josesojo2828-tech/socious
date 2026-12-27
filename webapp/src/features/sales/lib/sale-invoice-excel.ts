import * as XLSX from "xlsx";
import type { Sale } from "../types/sale.type";

export const INVOICE_XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

export interface SaleInvoiceExcelData {
  issuerName?: string | null;
  saleNumber: string;
  issueDate: string;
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

/** Array-of-arrays rows for the invoice workbook (also the import contract). */
export function buildInvoiceSheetRows(
  data: SaleInvoiceExcelData,
): (string | number)[][] {
  const rows: (string | number)[][] = [
    ["Factura", data.saleNumber],
    ["Emisor", data.issuerName ?? ""],
    ["Fecha", data.issueDate],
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
  return rows;
}

export function buildSaleInvoiceExcelBytes(
  data: SaleInvoiceExcelData,
): Uint8Array {
  const worksheet = XLSX.utils.aoa_to_sheet(buildInvoiceSheetRows(data));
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
  const out = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as
    | ArrayBuffer
    | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function invoiceExcelFilename(saleNumber: string): string {
  const safe = (saleNumber || "factura").replace(/[^A-Za-z0-9._-]+/g, "-");
  return `factura-${safe}.xlsx`;
}

export function buildSaleInvoiceExcelFile(
  data: SaleInvoiceExcelData,
): File {
  const bytes = buildSaleInvoiceExcelBytes(data);
  const copy = new Uint8Array(bytes);
  return new File([copy], invoiceExcelFilename(data.saleNumber), {
    type: INVOICE_XLSX_MIME,
  });
}

export function downloadSaleInvoiceExcelFile(file: File): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Builds the Excel input from the persisted sale + catalog metadata. */
export function buildInvoiceDataFromSale(
  sale: Sale,
  products: Array<{ id: string; sku?: string | null; unit?: string | null }>,
  issuerName?: string | null,
): SaleInvoiceExcelData {
  const catalog = new Map(products.map((product) => [product.id, product]));
  return {
    issuerName: issuerName ?? null,
    saleNumber: sale.saleNumber,
    issueDate:
      typeof sale.issueDate === "string"
        ? sale.issueDate.slice(0, 10)
        : new Date(sale.issueDate).toISOString().slice(0, 10),
    customerName: sale.client?.name ?? null,
    items: (sale.items ?? []).map((item) => {
      const product = item.productId ? catalog.get(item.productId) : undefined;
      return {
        sku: product?.sku ?? null,
        productName: item.productName,
        quantity: Number(item.quantity),
        unit: product?.unit ?? item.product?.unit ?? null,
        unitPriceUSD: Number(item.unitPriceUSD),
        discountUSD: Number(item.discountUSD ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        totalUSD: Number(item.totalUSD),
      };
    }),
    subtotalUSD: Number(sale.subtotalUSD),
    discountUSD: Number(sale.discountUSD ?? 0),
    taxUSD: Number(sale.taxUSD ?? 0),
    totalUSD: Number(sale.totalUSD),
    totalVES: Number(sale.totalVES),
    totalUSDT: Number(sale.totalUSDT),
    rateBcv: Number(sale.rateBcv),
    rateUsdt: Number(sale.rateUsdt),
  };
}

export function todayIsoDate(value: string | Date = new Date()): string {
  return new Date(value).toISOString().slice(0, 10);
}
