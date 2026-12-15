/** Pure list logic for the product catalog screen (list pagination). */

export interface ProductListFilters {
  page?: number;
  q?: string;
  status?: string;
  /**
   * Catalog screen only: hide raw materials. POS, compras and proveedores
   * omit it so they keep purchasing/selling materials.
   */
  excludeRawMaterials?: boolean;
  /** `true` = services only; `false` = physical products only. */
  isService?: boolean;
}

/**
 * Query params for GET /api/products: page defaults to 1, the page size is
 * fixed at 25, and empty q/status values are omitted so the backend keeps
 * its own defaults for them.
 */
export function buildListParams(
  filters: ProductListFilters,
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {
    page: filters.page ?? 1,
    limit: 25,
  };

  if (filters.q?.trim()) params.q = filters.q.trim();
  if (filters.status) params.status = filters.status;
  if (filters.excludeRawMaterials) params.excludeRawMaterials = true;
  if (filters.isService !== undefined) params.isService = filters.isService;

  return params;
}
