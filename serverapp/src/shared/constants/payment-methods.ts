/**
 * Canonical business payment methods for Socius ERP sales, purchases and cash
 * movements.
 *
 * This catalog is intentionally separate from the platform `PaymentMethod`
 * table (`modules/payment-method`), which models how a user pays their Socius
 * subscription (PayPal, crypto, Pago Móvil platform billing). These codes are
 * stored as a plain string in `SalePayment.paymentMethod`,
 * `PurchasePayment.paymentMethod` and `CashMovement.paymentMethod`.
 */

export const CURRENCY_CODES = ["USD", "VES", "USDT"] as const;

export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export interface BusinessPaymentMethodOption {
  /** Machine value persisted in payment rows. */
  code: string;
  /** Neutral Spanish label rendered in the UI. */
  label: string;
  /** Currency the amount is captured in by default. */
  currency: CurrencyCode;
}

export const BUSINESS_PAYMENT_METHODS: readonly BusinessPaymentMethodOption[] =
  [
    { code: "CASH_USD", label: "Efectivo USD", currency: "USD" },
    { code: "CASH_VES", label: "Efectivo Bs", currency: "VES" },
    { code: "PAGO_MOVIL", label: "Pago Móvil", currency: "VES" },
    { code: "TRANSFER", label: "Transferencia bancaria", currency: "VES" },
    { code: "ZELLE", label: "Zelle", currency: "USD" },
    { code: "USDT_BINANCE", label: "USDT (Binance)", currency: "USDT" },
    { code: "CARD", label: "Punto de venta / Tarjeta", currency: "VES" },
    {
      code: "CASHEA",
      label: "Cashea (liquidación)",
      currency: "USD",
    },
    { code: "OTHER", label: "Otro", currency: "USD" },
  ] as const;

/**
 * Cashea settlements land as their own method so they never count as a client
 * payment: on a Cashea sale the financed part is owed by Cashea, not the client.
 */
export const CASHEA_PAYMENT_METHOD = "CASHEA";

/**
 * Payment methods that physically enter/leave the cash drawer. Everything
 * else (Zelle, Pago Móvil, transfer, card, Cashea, tenant customs) is tracked
 * as digital flow: it never counts toward the blind physical count.
 */
export const CASH_PAYMENT_METHOD_CODES = ["CASH_USD", "CASH_VES"] as const;

export function isCashPaymentMethod(code: string | null | undefined): boolean {
  return (CASH_PAYMENT_METHOD_CODES as readonly string[]).includes(code ?? "");
}

/** Fallback cash method for a currency when the caller did not pick one. */
export function defaultCashMethodForCurrency(currency: string): string {
  if (currency === "VES") return "CASH_VES";
  if (currency === "USDT") return "USDT_BINANCE";
  return "CASH_USD";
}

export const BUSINESS_PAYMENT_METHOD_CODES: readonly string[] =
  BUSINESS_PAYMENT_METHODS.map((method) => method.code);

/**
 * Currency a business payment method is captured in. The method owns the
 * currency: amounts are converted from it, never from a client-sent field.
 */
export function currencyForPaymentMethod(code: string): CurrencyCode | null {
  return BUSINESS_PAYMENT_METHODS.find((method) => method.code === code)?.currency ?? null;
}

export function isBusinessPaymentMethod(code: string): boolean {
  return BUSINESS_PAYMENT_METHOD_CODES.includes(code);
}

export function isSupportedCurrency(code: string): code is CurrencyCode {
  return (CURRENCY_CODES as readonly string[]).includes(code);
}
