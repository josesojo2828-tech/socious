import type { ReactNode } from "react";
import { CARD, CARD_HEADER } from "@/shared/lib/maison-style";

/**
 * Card + row primitives shared by the settings-style screens (configuración,
 * caja, inventario, fichas...): a titled section with a brass icon, an optional
 * description and optional header actions.
 */
export function SectionCard({
  icon,
  iconClassName,
  title,
  description,
  actions,
  bodyClassName,
  className,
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
  children: ReactNode;
}) {
  return (
    <section className={`${CARD} ${className ?? ""}`}>
      <div className={CARD_HEADER}>
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <span
              className={`shrink-0 text-[var(--brand-primary)] ${
                iconClassName ?? ""
              }`}
            >
              {icon}
            </span>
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
