"use client";

import type { LucideIcon } from "lucide-react";

export interface SectionTab<K extends string = string> {
  key: K;
  label: string;
  icon?: LucideIcon;
}

interface SectionTabsProps<K extends string> {
  tabs: readonly SectionTab<K>[];
  active: K;
  onChange: (key: K) => void;
  className?: string;
}

/**
 * In-page tab strip shared by the combined dashboard screens (Cobros / Pagos,
 * Inventario). Uses the same brass underline as the settings surface.
 */
export function SectionTabs<K extends string>({
  tabs,
  active,
  onChange,
  className,
}: SectionTabsProps<K>) {
  return (
    <nav
      role="tablist"
      aria-label="Secciones"
      className={`flex flex-wrap gap-1 border-b border-[#261a66]/12 dark:border-white/10 ${
        className ?? ""
      }`}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={
              isActive
                ? "inline-flex items-center gap-2 border-b-2 border-[#ef5f18] px-4 py-2.5 text-sm font-semibold text-[#0f0a26] dark:text-slate-50"
                : "inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-700 dark:hover:text-slate-300"
            }
          >
            {Icon ? <Icon className="h-4 w-4" /> : null}
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
