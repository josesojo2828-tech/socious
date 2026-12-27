export type CashRegisterStatus = "OPEN" | "CLOSED";

export type CashShiftStatus = "OPEN" | "CLOSED";

export type CashMovementType = "INCOME" | "EXPENSE";

export interface CashRegister {
  id: string;
  name: string;
  status: CashRegisterStatus;
  organizationId: string | null;
  /** Present when the backend includes `_count.shifts` (open turns). */
  _count?: { shifts: number };
}

export interface CashShiftBreakdown {
  openingUSD: number;
  incomeUSD: number;
  expenseUSD: number;
  salesUSD: number;
  purchasesUSD: number;
  expectedUSD: number;
}

export interface CashDigitalMethodRow {
  paymentMethod: string;
  inflowUSD: number;
  outflowUSD: number;
  netUSD: number;
  count: number;
}

export interface CashDigitalBreakdown {
  incomeUSD: number;
  expenseUSD: number;
  salesUSD: number;
  purchasesUSD: number;
  netUSD: number;
  byMethod: CashDigitalMethodRow[];
}

export interface CashShift {
  id: string;
  cashRegisterId: string;
  status: CashShiftStatus;
  openedAt: string;
  closedAt?: string | null;
  initialAmountUSD: string | number;
  initialAmountVES?: string | number;
  expectedAmountUSD?: string | number;
  expectedDigitalUSD?: string | number;
  actualAmountUSD?: string | number | null;
  differenceUSD?: string | number | null;
  notes?: string | null;
  cashRegister?: { id: string; name: string };
  cashBreakdown?: CashShiftBreakdown;
  digitalBreakdown?: CashDigitalBreakdown;
}

export interface CashMovement {
  id: string;
  cashShiftId?: string | null;
  organizationId?: string | null;
  type: CashMovementType;
  amount: string | number;
  amountUSD?: string | number;
  amountVES?: string | number;
  amountUSDT?: string | number;
  currency: string;
  paymentMethod: string;
  rateBcv?: string | number;
  rateUsdt?: string | number;
  reason: string;
  reference?: string | null;
  createdAt: string;
  cashShift?: {
    id: string;
    cashRegister?: { id: string; name: string };
  } | null;
}

export interface CashDailySummary {
  from: string;
  to: string;
  shiftControl: boolean;
  collectedUSD: number;
  collectedCashUSD?: number;
  collectedDigitalUSD?: number;
  collectedByMethod: {
    paymentMethod: string;
    count: number;
    amountUSD: number;
  }[];
  paidToSuppliersUSD: number;
  paidToSuppliersCashUSD?: number;
  paidToSuppliersDigitalUSD?: number;
  movementsIncomeUSD: number;
  movementsExpenseUSD: number;
  netUSD: number;
}
