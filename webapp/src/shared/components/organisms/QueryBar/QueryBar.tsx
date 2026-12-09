import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * Query bar of a CRUD list, taken from the reference `Productos — tabla de
 * trabajo` screen: its own white card, 12px padding, 36px controls, separate
 * from the table card so the two read as different concerns.
 */
export function QueryBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-base-300 bg-base-100 p-3",
        className,
      )}
    >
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
