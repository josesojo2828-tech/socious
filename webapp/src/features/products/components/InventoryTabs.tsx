"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Briefcase, Database, Package } from "lucide-react";

import { SectionTabs } from "@/shared/components/molecules/SectionTabs/SectionTabs";
import { ProductsCatalog } from "./ProductsCatalog";
import { MaterialsCatalog } from "./MaterialsCatalog";
import { ServicesCatalog } from "./ServicesCatalog";

export const INVENTORY_TABS = [
  { key: "productos", label: "Productos", icon: Package },
  { key: "materiales", label: "Materiales", icon: Database },
  { key: "servicios", label: "Servicios", icon: Briefcase },
] as const;

export type InventoryTabKey = (typeof INVENTORY_TABS)[number]["key"];

export function isInventoryTabKey(value: string | undefined): value is InventoryTabKey {
  return INVENTORY_TABS.some((tab) => tab.key === value);
}

export function InventoryTabs({
  initialTab = "productos",
}: {
  initialTab?: InventoryTabKey;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<InventoryTabKey>(initialTab);

  const changeTab = (next: InventoryTabKey) => {
    setTab(next);
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  };

  return (
    <div className="px-4 py-6 space-y-5">
      <SectionTabs
        tabs={INVENTORY_TABS}
        active={tab}
        onChange={changeTab}
      />

      {tab === "productos" ? <ProductsCatalog /> : null}
      {tab === "materiales" ? <MaterialsCatalog /> : null}
      {tab === "servicios" ? <ServicesCatalog /> : null}
    </div>
  );
}
