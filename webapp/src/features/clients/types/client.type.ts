export interface Client {
  id: string;
  name: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  creditLimitUSD: string | number;
  currentBalanceUSD: string | number;
  /** Canonical balance summary calculated by the backend. */
  totalOriginalUSD?: number;
  returnedUSD?: number;
  totalUSD?: number;
  paidUSD?: number;
  waivedUSD?: number;
  casheaFinancedUSD?: number;
  outstandingUSD?: number;
  notes?: string | null;
  isActive: boolean;
  organizationId?: string | null;
}

export interface ClientBalance {
  clientId: string;
  totalOriginalUSD?: number;
  /** Total facturado neto de devoluciones. */
  totalUSD: number;
  paidUSD: number;
  /** Saldo condonado (exoneraciones), no cobrado. */
  waivedUSD?: number;
  /** Devoluciones que redujeron la deuda del cliente. */
  returnedUSD?: number;
  casheaFinancedUSD?: number;
  outstandingUSD?: number;
  currentBalanceUSD: number;
  creditLimitUSD: number;
  availableCreditUSD: number;
}
