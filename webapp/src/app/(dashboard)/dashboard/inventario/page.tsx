import {
  InventoryTabs,
  isInventoryTabKey,
  type InventoryTabKey,
} from "@/features/products/components/InventoryTabs";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab: InventoryTabKey = isInventoryTabKey(rawTab)
    ? rawTab
    : "productos";

  return <InventoryTabs initialTab={initialTab} />;
}
