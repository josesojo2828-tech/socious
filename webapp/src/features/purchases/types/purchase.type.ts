/** Purchase lifecycle (PENDING → RECEIVED | CANCELLED). */
export type PurchaseStatus = "PENDING" | "RECEIVED" | "CANCELLED";

/** Payment lifecycle of a purchase (UNPAID → PARTIAL → PAID). */
export type PurchasePaymentStatus = "UNPAID" | "PARTIAL" | "PAID";

export type PurchaseCurrency = "USD" | "VES" | "USDT";

export interface PurchaseItem {
  id: string;
  productId: string | null;
  productName: string;
  quantity: string | number;
  unitCostUSD: string | number;
  totalUSD: string | number;
  /** Current stock snapshot from GET /api/purchases/:id (return form cap). */
  product?: {
    stock?: string | number | null;
    tracksLots?: boolean;
    isService?: boolean;
  } | null;
}

export interface PurchasePayment {
  id: string;
  amountOriginal: string | number;
  amountUSD: string | number;
  currency: string;
  paymentMethod: string;
  reference: string | null;
  paidAt: string;
  notes: string | null;
}

export interface PurchaseReturnItem {
  id: string;
  purchaseItemId?: string | null;
  productId?: string | null;
  productName: string;
  quantity: string | number;
  unitCostUSD: string | number;
  totalUSD: string | number;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  issueDate?: string;
  reason?: string | null;
  notes?: string | null;
  totalUSD: string | number;
  items?: PurchaseReturnItem[];
}

export interface Purchase {
  id: string;
  purchaseNumber: string;
  issueDate: string;
  dueDate: string | null;
  totalUSD: string | number;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  notes: string | null;
  /** Attached invoice (photo/PDF) MinIO key — private, S14 #5. */
  invoiceKey?: string | null;
  supplier: { id: string; name: string } | null;
  items: PurchaseItem[];
  payments: PurchasePayment[];
  returns?: PurchaseReturn[];
  /** Canonical payable fields computed by the backend. */
  paidUSD?: number;
  outstandingUSD?: number;
  totalOriginalUSD?: number;
  returnedUSD?: number;
  netTotalUSD?: number;
  creditUSD?: number;
}

/** Body POST /api/purchases — numbers, ISO dates, at least one item. */
export interface CreatePurchasePayload {
  supplierId?: string;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
  /** Attached invoice MinIO key (upload prefix `purchase`, optional). */
  invoiceKey?: string;
  items: {
    productId?: string;
    productName: string;
    quantity: number;
    unitCostUSD: number;
  }[];
  /**
   * Settlement booked atomically with the document (S3): full payment
   * (PAID) or initial (PARTIAL). Omitted for PENDING/CREDIT — never `[]`.
   */
  payments?: {
    amountOriginal: number;
    currency: PurchaseCurrency;
    paymentMethod: string;
  }[];
}

/** One line resolved from a shared public invoice link. */
export interface ImportedInvoiceLine {
  productId: string | null;
  productName: string;
  quantity: number;
  unitCostUSD: number;
  sku?: string | null;
  unit?: string | null;
  /** True when a product of the buyer's catalog matched the seller's item. */
  matched: boolean;
}

/** Response of POST /api/purchases/import-link. */
export interface ImportedInvoiceLink {
  publicId: string;
  saleNumber: string;
  issueDate: string;
  issuerName: string | null;
  items: ImportedInvoiceLine[];
  matchedCount: number;
  unmatchedCount: number;
  totalUSD: number;
}

/** Body POST /api/purchases/:id/payments. */
export interface AddPurchasePaymentPayload {
  amountOriginal: number;
  currency: PurchaseCurrency;
  paymentMethod: string;
  paidAt?: string;
  reference?: string;
  notes?: string;
}

/** Shapes the purchase list and payables report return (S8). */
export interface PurchasesReport {
  issued: {
    count: number;
    totalUSD: number;
    totalVES: number;
    totalUSDT: number;
  };
  accrualByMonth: { month: string; totalUSD: number; count: number }[];
  paymentsByMonth: { month: string; totalUSD: number; count: number }[];
  aging: {
    current: number;
    days1_30: number;
    days31_60: number;
    over60: number;
    /** Open accounts: purchases without an agreed due date. Never overdue. */
    open: number;
  };
  openItems: {
    id: string;
    purchaseNumber: string;
    issueDate: string;
    dueDate?: string | null;
    /** Purchased total (display only). */
    totalUSD: number;
    totalOriginalUSD?: number;
    returnedUSD?: number;
    netTotalUSD?: number;
    paidUSD?: number;
    outstandingUSD?: number;
    /** What is actually still owed: totalUSD minus payments made. */
    balanceUSD: number;
    daysOverdue: number;
    /** True when the purchase has no due date (open account). */
    isOpen: boolean;
    status?: PurchaseStatus;
    supplier: { id: string; name: string } | null;
  }[];
  /** Every open purchase, even those beyond the listing cap. */
  openItemsTotal: number;
  /** True when `openItems` was capped shorter than `openItemsTotal`. */
  truncated: boolean;
}
