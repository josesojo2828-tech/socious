/** Product catalog routes (S7 of the webapp port). */
export const ProductEndpoints = {
  list: "/api/products",
  detail: (productId: string) => `/api/products/${productId}`,
  stock: (productId: string) => `/api/products/${productId}/stock`,
  stockMovements: (productId: string) =>
    `/api/products/${productId}/stock-movements`,
  publicCatalog: "/api/products/public",
  // Presentations (S4, AVANZADO+): variants with an independent stock.
  presentations: (productId: string) =>
    `/api/products/${productId}/presentations`,
  presentationDetail: (presentationId: string) =>
    `/api/presentations/${presentationId}`,
  decompose: (productId: string) => `/api/products/${productId}/decompose`,
  // Presentaciones/paquetes: formatos que agrupan varias unidades.
  packages: (productId: string) => `/api/products/${productId}/packages`,
  packageDetail: (packageId: string) => `/api/packages/${packageId}`,
  distributePackage: (packageId: string) =>
    `/api/packages/${packageId}/distribute`,
  /** Distinct BOM components for the Materiales screen (S6). */
  rawMaterials: "/api/products/raw-materials",
  // Rollos y partidas (S3): stock respaldado por lote.
  lots: "/api/product-lots",
  lotDetail: (lotId: string) => `/api/product-lots/${lotId}`,
  lotAdjust: (lotId: string) => `/api/product-lots/${lotId}/adjust`,
  // Imágenes del catálogo (S8): la clave se sube a /file/upload y luego se
  // persiste en la entidad; la imagen se sirve por /file/public/<key>.
  fileUpload: "/api/file/upload",
  images: (productId: string) => `/api/products/${productId}/images`,
  imageDetail: (imageId: string) => `/api/products/images/${imageId}`,
  presentationImages: (presentationId: string) =>
    `/api/presentations/${presentationId}/images`,
  presentationImageDetail: (imageId: string) =>
    `/api/presentations/images/${imageId}`,
  // `/mine` = system catalog + this tenant's own categories (S5).
  categories: "/api/categories/mine",
  // CSV import (S1): template download, dry-run validation and partial commit.
  importTemplate: "/api/products/import/template",
  importValidate: "/api/products/import/validate",
  import: "/api/products/import",
};
