"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { InternalLink } from "@/shared/components/atoms/InternalLink";
import { EYEBROW, PAGE_TITLE } from "@/shared/lib/maison-style";

const MAX_WIDTH = {
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
} as const;

export interface PageHeaderProps {
  /** Custom eyebrow line (workspace · section · state). */
  eyebrow?: ReactNode;
  /** Optional icon rendered next to the title. */
  icon?: ReactNode;
  title: string;
  /** Dataset size rendered on the title baseline, e.g. "142 en total". */
  meta?: ReactNode;
  description?: ReactNode;
  /** Right-aligned header actions (clock, search, buttons). */
  actions?: ReactNode;
  back?: { href: string; label: string };
}

/**
 * Single page header for the dashboard: eyebrow, title, description, optional
 * back link and right-aligned actions.
 *
 * It carries its own surface — a hairline card on `base-100` — so the header
 * reads as a distinct band from the content below instead of floating text.
 * Every dashboard screen should use it so the top of the page is predictable.
 */
export function PageHeader({
  eyebrow,
  icon,
  title,
  meta,
  description,
  actions,
  back,
}: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 rounded-md border border-base-300 bg-base-100 px-5 py-4">
      <div className="min-w-0">
        {eyebrow ? <div className={EYEBROW}>{eyebrow}</div> : null}
        <div className="flex min-w-0 items-baseline gap-2.5">
          {icon ? (
            <span className="shrink-0 text-[var(--brand-primary)]">{icon}</span>
          ) : null}
          <h1 className={`${PAGE_TITLE} truncate`}>{title}</h1>
          {meta ? (
            <span className="whitespace-nowrap font-mono text-[13px] text-base-content/55">
              {meta}
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {description}
          </p>
        ) : null}
        {back ? (
          <InternalLink
            href={back.href}
            variant="hover"
            className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-500 no-underline hover:text-[#0f0a26] hover:underline dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft size={16} />
            {back.label}
          </InternalLink>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function PageShell({
  header,
  children,
  className,
  maxWidth = "6xl",
}: {
  header?: ReactNode;
  children: ReactNode;
  className?: string;
  maxWidth?: keyof typeof MAX_WIDTH;
}) {
  return (
    <div
      className={`${MAX_WIDTH[maxWidth]} mx-auto px-4 py-6 space-y-6 ${
        className ?? ""
      }`}
    >
      {header}
      {children}
    </div>
  );
}
