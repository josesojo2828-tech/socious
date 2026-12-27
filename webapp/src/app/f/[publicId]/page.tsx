"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
} from "lucide-react";
import { apiClient } from "@/shared/api/api.client";
import { apiBaseUrl } from "@/constants";
import { SaleEndpoints } from "@/features/sales/services/sales.endpoints";
import { publicFileUrl } from "@/features/products/lib/product-images";
import { formatDateVE, formatMoneyUSD, formatMoneyVES } from "@/shared/lib/format";
import { useToastStore } from "@/shared/store/ui/useToastStore";

interface PublicInvoice {
  publicId: string;
  saleNumber: string;
  issueDate: string;
  status: "COMPLETED" | "CANCELLED";
  issuer: {
    name: string;
    logoUrl?: string | null;
    taxId?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  customerName: string | null;
  items: {
    productName: string;
    sku: string | null;
    barcode: string | null;
    unit: string | null;
    quantity: number;
    unitPriceUSD: number;
    discountUSD: number;
    taxRate: number;
    totalUSD: number;
  }[];
  totals: {
    subtotalUSD: number;
    discountUSD: number;
    taxUSD: number;
    totalUSD: number;
    totalVES: number;
    totalUSDT: number;
    rateBcv: number;
    rateUsdt: number;
  };
  hasExcel: boolean;
}

function resolveLogo(logoUrl?: string | null): string | null {
  const value = logoUrl?.trim();
  if (!value) return null;
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  return publicFileUrl(value);
}

export default function PublicInvoicePage() {
  const params = useParams<{ publicId: string }>();
  const publicId = params?.publicId ?? "";
  const { addToast } = useToastStore();
  const [invoice, setInvoice] = useState<PublicInvoice | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!publicId) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiClient.get<PublicInvoice>(
        SaleEndpoints.publicInvoice(publicId),
      );
      setInvoice(data);
    } catch (fetchError: any) {
      setError(
        fetchError?.response?.data?.message ||
          "No se encontró la factura o el enlace es inválido.",
      );
    } finally {
      setLoading(false);
    }
  }, [publicId]);

  useEffect(() => {
    void load();
  }, [load]);

  const excelUrl = `${apiBaseUrl()}${SaleEndpoints.publicInvoiceExcel(publicId)}`;
  const shareUrl =
    typeof window !== "undefined" ? window.location.href : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      addToast({
        type: "success",
        title: "Factura",
        message: "Enlace copiado.",
      });
    } catch {
      addToast({
        type: "warning",
        title: "Factura",
        message: "No se pudo copiar el enlace.",
      });
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-4xl">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : error || !invoice ? (
          <div className="rounded-3xl border border-red-200 bg-white p-8 text-center dark:border-red-900/50 dark:bg-slate-900">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {error ?? "Factura no encontrada."}
            </p>
          </div>
        ) : (
          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900">
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 p-6 dark:border-white/10">
              <div className="flex items-center gap-3">
                {resolveLogo(invoice.issuer?.logoUrl) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolveLogo(invoice.issuer?.logoUrl) ?? ""}
                    alt=""
                    className="h-14 w-14 rounded-xl object-contain bg-slate-50"
                  />
                ) : null}
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">
                    {invoice.issuer?.name ?? "Factura"}
                  </h1>
                  {invoice.issuer?.taxId ? (
                    <p className="font-mono text-xs text-slate-500">
                      {invoice.issuer.taxId}
                    </p>
                  ) : null}
                  {invoice.issuer?.address ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {invoice.issuer.address}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  Factura
                </p>
                <p className="font-mono text-lg font-semibold">
                  {invoice.saleNumber}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateVE(invoice.issueDate)}
                </p>
                {invoice.status === "CANCELLED" ? (
                  <span className="mt-2 inline-flex rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-600">
                    Anulada
                  </span>
                ) : null}
              </div>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-3 dark:border-white/10">
              <p className="text-sm text-slate-500">
                Cliente:{" "}
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  {invoice.customerName ?? "Consumidor final"}
                </span>
              </p>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300"
                >
                  <Printer className="h-3.5 w-3.5" /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300"
                >
                  <Copy className="h-3.5 w-3.5" /> Copiar enlace
                </button>
                {invoice.hasExcel ? (
                  <a
                    href={excelUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#261a66] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#33237f]"
                  >
                    <Download className="h-3.5 w-3.5" /> Descargar Excel
                  </a>
                ) : null}
              </div>
            </div>

            <div className="overflow-x-auto p-6">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 font-mono text-[11px] uppercase tracking-[0.08em] text-slate-500 dark:border-white/10">
                    <th className="py-2 pr-3 font-medium">SKU</th>
                    <th className="py-2 pr-3 font-medium">Producto</th>
                    <th className="py-2 pr-3 text-right font-medium">Cant.</th>
                    <th className="py-2 pr-3 text-right font-medium">Precio</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item, index) => (
                    <tr
                      key={`${item.sku ?? item.productName}-${index}`}
                      className="border-b border-slate-100 last:border-0 dark:border-white/5"
                    >
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">
                        {item.sku ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3">
                        {item.productName}
                        {item.unit ? (
                          <span className="ml-1 text-xs text-slate-400">
                            ({item.unit})
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {formatMoneyUSD(item.unitPriceUSD)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatMoneyUSD(item.totalUSD)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="flex flex-col items-end gap-1 border-t border-slate-200 bg-slate-50/60 p-6 text-sm dark:border-white/10 dark:bg-slate-950/30">
              <div className="flex w-full max-w-xs justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoneyUSD(invoice.totals.subtotalUSD)}</span>
              </div>
              {invoice.totals.discountUSD > 0 ? (
                <div className="flex w-full max-w-xs justify-between text-slate-500">
                  <span>Descuento</span>
                  <span className="font-mono">−{formatMoneyUSD(invoice.totals.discountUSD)}</span>
                </div>
              ) : null}
              {invoice.totals.taxUSD > 0 ? (
                <div className="flex w-full max-w-xs justify-between text-slate-500">
                  <span>Impuesto</span>
                  <span className="font-mono">{formatMoneyUSD(invoice.totals.taxUSD)}</span>
                </div>
              ) : null}
              <div className="flex w-full max-w-xs justify-between border-t border-slate-200 pt-2 text-base font-semibold dark:border-white/10">
                <span>Total</span>
                <span className="font-mono">{formatMoneyUSD(invoice.totals.totalUSD)}</span>
              </div>
              <div className="flex w-full max-w-xs justify-between text-xs text-slate-500">
                <span>Bs</span>
                <span className="font-mono">{formatMoneyVES(invoice.totals.totalVES)}</span>
              </div>
              <div className="flex w-full max-w-xs justify-between text-xs text-slate-500">
                <span>USDT</span>
                <span className="font-mono">
                  {invoice.totals.totalUSDT.toFixed(2)} USDT
                </span>
              </div>
            </footer>
          </article>
        )}
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <FileSpreadsheet className="h-3.5 w-3.5" /> Compartida desde Socius
        </p>
      </div>
    </main>
  );
}
