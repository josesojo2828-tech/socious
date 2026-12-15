"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HandCoins, Wallet } from "lucide-react";

import { SectionTabs } from "@/shared/components/molecules/SectionTabs/SectionTabs";
import { ReceivablesView } from "./ReceivablesView";
import { PayablesView } from "./PayablesView";

export const COBROS_PAGOS_TABS = [
  { key: "cobros", label: "Cobros", icon: HandCoins },
  { key: "pagos", label: "Pagos", icon: Wallet },
] as const;

export type CobrosPagosTabKey = (typeof COBROS_PAGOS_TABS)[number]["key"];

export function isCobrosPagosTabKey(
  value: string | undefined,
): value is CobrosPagosTabKey {
  return COBROS_PAGOS_TABS.some((tab) => tab.key === value);
}

export function CobrosPagosTabs({
  initialTab = "cobros",
}: {
  initialTab?: CobrosPagosTabKey;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<CobrosPagosTabKey>(initialTab);

  const changeTab = (next: CobrosPagosTabKey) => {
    setTab(next);
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  };

  return (
    <div className="px-4 py-6 space-y-5">
      <SectionTabs
        tabs={COBROS_PAGOS_TABS}
        active={tab}
        onChange={changeTab}
      />

      {tab === "cobros" ? <ReceivablesView /> : null}
      {tab === "pagos" ? <PayablesView /> : null}
    </div>
  );
}
