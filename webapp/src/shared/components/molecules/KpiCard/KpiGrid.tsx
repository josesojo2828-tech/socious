import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

export interface KpiGridProps {
  children: ReactNode;
  /** Metrics per row on large screens. Defaults to 4. */
  columns?: 2 | 3 | 4;
  className?: string;
}

/**
 * Hairline grid for KPI cards. The 1px gap plus a `base-300` backdrop draws
 * the dividers, so each card stays borderless and the block reads as one
 * console panel instead of floating boxes.
 */
export function KpiGrid({ children, columns = 4, className }: KpiGridProps) {
  return (
    <div
      className={cn(
        'grid gap-px overflow-hidden rounded-md border border-base-300 bg-base-300',
        columns === 2 && 'sm:grid-cols-2',
        columns === 3 && 'sm:grid-cols-2 lg:grid-cols-3',
        columns === 4 && 'sm:grid-cols-2 lg:grid-cols-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
