/** Sales surface of the backend (S6 of the webapp port). */
export const SaleEndpoints = {
  list: "/api/sales",
  create: "/api/sales",
  detail: (saleId: string) => `/api/sales/${saleId}`,
  items: (saleId: string) => `/api/sales/${saleId}/items`,
  payments: (saleId: string) => `/api/sales/${saleId}/payments`,
  /** Condona el saldo pendiente (no es un cobro). */
  waive: (saleId: string) => `/api/sales/${saleId}/waive`,
  cancel: (saleId: string) => `/api/sales/${saleId}/cancel`,
  updateClient: (saleId: string) => `/api/sales/${saleId}/client`,
  returns: "/api/sales/returns",
  returnsOfSale: (saleId: string) => `/api/sales/${saleId}/returns`,
  createReturn: (saleId: string) => `/api/sales/${saleId}/returns`,
  report: "/api/sales/report",
  importTemplate: "/api/sales/import/template",
  importValidate: "/api/sales/import/validate",
  import: "/api/sales/import",
  share: (saleId: string) => `/api/sales/${saleId}/share`,
  excelUpload: (saleId: string) => `/api/sales/${saleId}/excel`,
  /** Public (no auth) invoice surface for `/f/<publicId>`. */
  publicInvoice: (publicId: string) =>
    `/api/public/invoices/${encodeURIComponent(publicId)}`,
  publicInvoiceExcel: (publicId: string) =>
    `/api/public/invoices/${encodeURIComponent(publicId)}/excel`,
};
