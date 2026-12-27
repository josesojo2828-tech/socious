export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID";

export type SaleStatus = "COMPLETED" | "CANCELLED";

export interface SaleItem {
  id: string;
  saleId: string;
  productId?: string | null;
  productName: string;
  quantity: string | number;
  unitPriceUSD: string | number;
  discountUSD: string | number;
  taxRate: string | number;
  totalUSD: string | number;
  /** Unidad del producto en el detalle ("m" para telas). */
  product?: { unit?: string | null } | null;
  /** Rollo del que salió la línea, cuando salió de uno solo. */
  lot?: { code?: string | null } | null;
}

export interface SalePayment {
  id: string;
  saleId: string;
  amountOriginal: string | number;
  amountUSD: string | number;
  amountVES: string | number;
  currency: string;
  paymentMethod: string;
  rateBcv: string | number;
  rateUsdt: string | number;
  reference?: string | null;
  paidAt: string;
}

export interface Sale {
  id: string;
  saleNumber: string;
  clientId?: string | null;
  issueDate: string;
  dueDate?: string | null;
  /** Cashea (BNPL): initial collected at the counter. */
  casheaInitialUSD?: string | number | null;
  /** Part financed by Cashea: a receivable against Cashea, not client debt. */
  casheaFinancedUSD?: string | number | null;
  casheaInstallmentCount?: number | null;
  casheaInstallmentUSD?: string | number | null;
  casheaFirstDueDate?: string | null;
  rateBcv: string | number;
  rateUsdt: string | number;
  subtotalUSD: string | number;
  discountUSD: string | number;
  taxUSD: string | number;
  totalUSD: string | number;
  totalVES: string | number;
  totalUSDT: string | number;
  status: SaleStatus;
  paymentStatus: PaymentStatus;
  /** Saldo condonado (no es un cobro): se resta de la deuda. */
  waivedUSD?: string | number | null;
  waiveReason?: string | null;
  waivedAt?: string | null;
  /** Motivo capturado al anular la venta (obligatorio en el backend). */
  cancelReason?: string | null;
  notes?: string | null;
  /** Opaque public invoice id for `/f/<publicId>` and purchase import. */
  publicId?: string | null;
  /** MinIO key of the generated invoice Excel (private). */
  excelKey?: string | null;
  client?: { id: string; name: string; phone?: string | null } | null;
  items?: SaleItem[];
  payments?: SalePayment[];
  returns?: SaleReturnRef[];
  /** Canonical balance breakdown calculated by the backend. */
  totalOriginalUSD?: number;
  returnedUSD?: number;
  netTotalUSD?: number;
  paidUSD?: number;
  outstandingUSD?: number;
}

export interface SalePaymentInput {
  amountOriginal: number;
  currency: "USD" | "VES" | "USDT";
  paymentMethod: string;
  paidAt?: string;
  reference?: string;
  notes?: string;
}

export interface SaleItemInput {
  productId?: string;
  /** Sale of a presentation: its stock is the one that decrements (S6). */
  presentationId?: string;
  productName: string;
  quantity: number;
  unitPriceUSD: number;
  discountUSD?: number;
  taxRate?: number;
}

export interface CreateSalePayload {
  items: SaleItemInput[];
  payments?: SalePaymentInput[];
  clientId?: string;
  cashShiftId?: string;
  discountUSD?: number;
  notes?: string;
  /** Credit terms (S3): the backend computes dueDate from the cadence. */
  creditCadence?: "QUINCENAL" | "MONTHLY" | "EVERY_N_DAYS" | "FREE";
  creditEveryNDays?: number;
  creditMonthlyDay?: number;
  /**
   * Cashea (BNPL): initial paid at the counter plus equal installments every
   * 14 days. The financed part is never charged to the client.
   */
  cashea?: CasheaPlanInput;
}

export interface CasheaPlanInput {
  initialUSD: number;
  installmentCount: number;
  installmentUSD: number;
  /** Full ISO timestamp of the first installment. */
  firstDueDate: string;
}

/** A return attached to a sale (list + detail expose them since S10). */
export interface SaleReturnRef {
  id?: string;
  returnNumber?: string;
  totalUSD: string | number;
  issueDate?: string;
  reason?: string | null;
  items?: { saleItemId: string | null; quantity: string | number }[];
}

export interface SaleReturn {
  id: string;
  returnNumber: string;
  saleId: string;
  issueDate: string;
  reason?: string | null;
  refundMethod?: string | null;
  totalUSD: string | number;
  items: {
    id: string;
    productName: string;
    quantity: string | number;
    totalUSD: string | number;
  }[];
}

export interface SalesReport {
  issued: {
    count: number;
    totalUSD: number;
    totalVES: number;
    totalUSDT: number;
  };
  accrualByMonth: { month: string; totalUSD: number; count: number }[];
  collectionsByMonth: { month: string; totalUSD: number; count: number }[];
  aging: {
    current: number;
    days1_30: number;
    days31_60: number;
    over60: number;
    /** Open accounts: sales without an agreed due date. Never overdue. */
    open: number;
  };
  openItems: {
    id: string;
    saleNumber: string;
    issueDate: string;
    dueDate?: string | null;
    /** Invoiced total (display only). */
    totalUSD: number;
    totalOriginalUSD?: number;
    returnedUSD?: number;
    netTotalUSD?: number;
    paidUSD?: number;
    outstandingUSD?: number;
    /** What is actually still owed: net total minus collected payments. */
    balanceUSD: number;
    daysOverdue: number;
    /** True when the sale has no due date (open account). */
    isOpen: boolean;
    client: { id: string; name: string } | null;
  }[];
  /** Every open sale, even those beyond the listing cap. */
  openItemsTotal: number;
  /** True when `openItems` was capped shorter than `openItemsTotal`. */
  truncated: boolean;
}
