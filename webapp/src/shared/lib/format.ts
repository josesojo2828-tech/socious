/**
 * One source of truth for money and date formatting.
 *
 * USD keeps the dot-decimal, comma-thousands look the ERP already uses
 * (`$1,234.56`); bolívares and USDT use the Venezuelan convention
 * (`1.234,56`). Dates use `dd/mm/yyyy` in the `es-VE` locale.
 */

const usdFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const veFormat = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export function formatMoneyUSD(value: number | string | null | undefined): string {
  return `$${usdFormat.format(toNumber(value))}`;
}

export function formatMoneyVES(value: number | string | null | undefined): string {
  return `Bs ${veFormat.format(toNumber(value))}`;
}

export function formatUSDT(value: number | string | null | undefined): string {
  return `${veFormat.format(toNumber(value))} USDT`;
}

export function formatNumberVE(value: number | string | null | undefined): string {
  return veFormat.format(toNumber(value));
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateVE(
  value: string | Date | null | undefined,
  fallback = "—",
): string {
  const date = toDate(value);
  if (!date) return fallback;
  return date.toLocaleDateString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTimeVE(
  value: string | Date | null | undefined,
  fallback = "—",
): string {
  const date = toDate(value);
  if (!date) return fallback;
  return date.toLocaleString("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
