import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

export type KpiTrend = 'up' | 'down' | 'neutral';

export interface KpiCardProps {
  /** Short uppercase metric name, e.g. "Ingresos". */
  label: string;
  /** The number itself. Pre-formatted: this component never guesses units. */
  value: ReactNode;
  /** Supporting line under the value, e.g. "Total de los pedidos". */
  hint?: string;
  /** Optional glyph rendered muted in the top-right corner. */
  icon?: ReactNode;
  /** Verbal delta, e.g. "+12%". Rendered next to the hint. */
  delta?: string;
  /** Color of the delta. Defaults to neutral. */
  trend?: KpiTrend;
  /** Use a smaller value type for text metrics (plan names, statuses). */
  compactValue?: boolean;
  className?: string;
}

const TREND_CLASS: Record<KpiTrend, string> = {
  up: 'text-success',
  down: 'text-error',
  neutral: 'text-base-content/50',
};

/**
 * One metric inside a `KpiGrid`. Deliberately flat: no shadow, hairline
 * borders come from the grid, and the number carries the weight instead of
 * decorative chrome.
 */
export function KpiCard({
  label,
  value,
  hint,
  icon,
  delta,
  trend = 'neutral',
  compactValue = false,
  className,
}: KpiCardProps) {
  return (
    <div className={cn('flex h-full flex-col gap-2.5 bg-base-100 p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/50">
          {label}
        </p>
        {icon && <span className="shrink-0 text-base-content/40">{icon}</span>}
      </div>

      <p
        className={cn(
          'font-semibold leading-none tracking-tight tabular-nums text-base-content',
          compactValue ? 'text-sm leading-tight break-words' : 'text-2xl',
        )}
      >
        {value}
      </p>

      {(hint || delta) && (
        <div className="mt-auto flex items-baseline justify-between gap-2">
          {hint ? <p className="text-xs text-base-content/50">{hint}</p> : <span />}
          {delta && (
            <span
              className={cn(
                'text-xs font-medium tabular-nums',
                TREND_CLASS[trend],
              )}
            >
              {delta}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
