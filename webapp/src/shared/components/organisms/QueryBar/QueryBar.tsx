import { Fragment, type ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export interface QueryStat {
  value: ReactNode;
  label: string;
}

/**
 * Metadata row of a query bar: mono value at full ink, muted label, hairline
 * separators. Exported so a screen that still owns its container can render
 * the same row without duplicating the markup.
 */
export function QueryStatsRow({ stats }: { stats: QueryStat[] }) {
  if (!stats.length) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-base-content/60">
      {stats.map((stat, index) => (
        <Fragment key={stat.label}>
          {index > 0 ? (
            <span aria-hidden className="h-3 w-px shrink-0 bg-base-content/15" />
          ) : null}
          <span className="inline-flex items-baseline gap-1.5">
            <b className="font-mono text-[13px] font-semibold text-base-content">
              {stat.value}
            </b>
            <span>{stat.label}</span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}

/**
 * Query bar of a CRUD list, taken from the reference `Productos — tabla de
 * trabajo` screen: its own white card, 12px padding, 36px controls, separate
 * from the table card so the two read as different concerns.
 *
 * `stats` renders the metadata row the reference places above the fields —
 * the numbers in mono at full ink, the labels muted, hairline separators
 * between them. They are NOT cards: at this size a card each would compete
 * with the table.
 */
export function QueryBar({
  children,
  stats,
  className,
}: {
  children: ReactNode;
  stats?: QueryStat[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-base-300 bg-base-100 p-3",
        className,
      )}
    >
      {stats ? <QueryStatsRow stats={stats} /> : null}
      {children}
    </div>
  );
}

/** Search control inside a `QueryBar`: 36px, 4px radius, 4px focus ring. */
export function QuerySearch({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[4px] border border-secondary/15 bg-white px-2.5 transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15",
        className,
      )}
    >
      <Search className="h-4 w-4 shrink-0 text-base-content/40" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-base-content outline-none placeholder:text-base-content/40"
      />
    </div>
  );
}
