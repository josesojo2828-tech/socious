import {
  InventoryTabs,
  type InventoryTabKey,
} from "@/features/products/components/InventoryTabs";

/**
 * Validate on the server. `InventoryTabs` is a Client Component, so its
 * exported helpers cannot be called during SSR — only rendered.
 */
function resolveTab(rawTab: string | undefined): InventoryTabKey {
  if (rawTab === "materiales" || rawTab === "servicios") return rawTab;
  return "productos";
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;

  return <InventoryTabs initialTab={resolveTab(rawTab)} />;
}
