import type { ReactNode } from "react";
import { CARD, CARD_HEADER } from "@/shared/lib/maison-style";

/**
 * Card + row primitives shared by the settings-style screens (configuración,
 * caja, inventario, fichas...): a titled section with a brass icon, an optional
 * description and optional header actions.
 */
export type SectionCardVariant = "default" | "soft";

export function SectionCard({
  icon,
  iconClassName,
  title,
  description,
  actions,
  bodyClassName,
  className,
  variant = "default",
  children,
}: {
  icon?: ReactNode;
  iconClassName?: string;
  title: string;
  description?: string;
  /** Right-aligned header content (badges, links, buttons). */
  actions?: ReactNode;
  /** Body padding override; defaults to `px-5 py-4`. */
  bodyClassName?: string;
  className?: string;
  /** `soft` = rounded light card used by the settings surface. */
  variant?: SectionCardVariant;
  children: ReactNode;
}) {
  const shellClass =
    variant === "soft"
      ? "rounded-[22px] border border-slate-200/80 bg-white shadow-[0_18px_45px_-32px_rgba(15,23,42,0.35)] dark:border-white/10 dark:bg-slate-900/60"
      : CARD;
  const headerClass =
    variant === "soft"
      ? "px-5 py-4 border-b border-slate-100 flex items-baseline justify-between gap-3 dark:border-white/10"
      : CARD_HEADER;
  const iconColor =
    iconClassName ??
    (variant === "soft" ? "text-secondary" : "text-[var(--brand-primary)]");

  return (
    <section className={`${shellClass} ${className ?? ""}`}>
      <div className={headerClass}>
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <span className={`shrink-0 ${iconColor}`}>{icon}</span>
          ) : null}
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-[17px] tracking-tight text-[#0f0a26] dark:text-slate-100">
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className={bodyClassName ?? "px-5 py-4"}>{children}</div>
    </section>
  );
}

export function SectionRow({
  label,
  hint,
  children,
}: {
  /** A string, or a node when the label carries a brand mark. */
  label: ReactNode;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <p className="text-sm font-medium text-[#0f0a26] dark:text-slate-100">
          {label}
        </p>
        {hint ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
