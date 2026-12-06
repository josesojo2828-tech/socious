'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  SectionCard as SharedSectionCard,
} from '@/shared/components/molecules/SectionCard';
import { BADGE } from '@/shared/lib/maison-style';
import { cn } from '@/shared/lib/utils';

interface SectionCardProps {
  title: string;
  icon?: LucideIcon;
  iconClassName?: string;
  /** Right-aligned header content (badges, actions, links). */
  actions?: ReactNode;
  children: ReactNode;
  /** Remove inner padding (e.g. for tables/lists that manage their own). */
  bodyClassName?: string;
  className?: string;
}

/**
 * Thin wrapper over the shared SectionCard so every tab of the user detail
 * ficha uses the same Maison chrome as the rest of the app.
 */
export function SectionCard({
  title,
  icon: IconComponent,
  iconClassName,
  actions,
  children,
  bodyClassName,
  className,
}: SectionCardProps) {
  return (
    <SharedSectionCard
      title={title}
      icon={IconComponent ? <IconComponent size={18} /> : undefined}
      iconClassName={iconClassName}
      actions={actions}
      bodyClassName={bodyClassName ?? 'p-6'}
      className={className}
    >
      {children}
    </SharedSectionCard>
  );
}

/** Small labelled value used across the ficha grids. */
export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-1 font-medium text-[#111018] dark:text-slate-100">
        {children}
      </div>
    </div>
  );
}

/** Status pill shared by status-like strings (ACTIVE, PAID, ...). */
export function StatusPill({ status }: { status: string }) {
  const cls =
    status === 'ACTIVE' || status === 'PAID' || status === 'SUCCESS'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : status === 'SUSPENDED' || status === 'PENDING' || status === 'ISSUED'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : status === 'FAILED' || status === 'CANCELED' || status === 'VOID' || status === 'EXPIRED'
          ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
          : 'border-slate-500/30 bg-slate-500/10 text-slate-500 dark:text-slate-400';

  return <span className={cn(BADGE, cls)}>{status}</span>;
}
