/** A product package ("Presentación"): e.g. Docena, Bolsa 250 g. */
export interface ProductPackage {
  id: string;
  productId: string;
  organizationId?: string | null;
  name: string;
  unit: string;
  /** Base units contained in one package (12 for a dozen). */
  unitsPerPackage: string | number;
  salePriceUSD?: string | number | null;
  /** Closed packages currently available. */
  stock: string | number;
  /** Units already opened from distributed packages, grouped here. */
  openUnits: string | number;
  active: boolean;
}
