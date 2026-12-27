/** Purchase routes (S8 of the webapp port). */
export const PurchaseEndpoints = {
  list: "/api/purchases",
  /** One account draft per organization + user (S13). */
  drafts: "/api/purchases/drafts",
  detail: (purchaseId: string) => `/api/purchases/${purchaseId}`,
  receive: (purchaseId: string) => `/api/purchases/${purchaseId}/receive`,
  payments: (purchaseId: string) => `/api/purchases/${purchaseId}/payments`,
  returns: (purchaseId: string) => `/api/purchases/${purchaseId}/returns`,
  cancel: (purchaseId: string) => `/api/purchases/${purchaseId}/cancel`,
  report: "/api/purchases/report",
  /** Signed URL of the attached invoice — private key (S14 #5). */
  invoice: (purchaseId: string) => `/api/purchases/${purchaseId}/invoice`,
  /** Resolves a shared invoice link (`/f/<publicId>`) into purchase lines. */
  importLink: "/api/purchases/import-link",
  /** Shared multipart upload; invoices go under the `purchase` prefix. */
  fileUpload: "/api/file/upload",
};
