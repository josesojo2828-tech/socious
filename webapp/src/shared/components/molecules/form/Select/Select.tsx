import { forwardRef } from 'react';
import { cn } from '@/shared/lib/utils';
import { SelectProps } from './Select.types';

const variantMap = {
  bordered: 'border border-[#1a2a46]/15 bg-white/70 hover:border-[#1a2a46]/25 focus:bg-white focus:border-[var(--brand-primary)] focus:ring-4 focus:ring-[var(--brand-primary)]/10 text-[#111018] dark:border-white/15 dark:bg-slate-950/40 dark:text-slate-100',
  ghost: 'select-ghost border-0 bg-transparent hover:bg-[#1a2a46]/[0.04] text-[#111018] dark:text-slate-100 dark:hover:bg-white/5',
};

const sizeMap = {
  xs: 'h-8 px-2.5 text-xs rounded-lg',
  sm: 'h-9 px-3 text-xs rounded-xl',
  md: 'h-11 px-4 text-sm rounded-xl',
  lg: 'h-13 px-5 text-base rounded-2xl',
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({
    options,
    placeholder,
    className,
    csize = 'md',
    variant = 'bordered',
    color = 'primary',
    error,
    fullWidth = true,
    children,
    ...props
  }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          'select w-full text-base-content font-sans',
          'transition-all duration-200 ease-in-out cursor-pointer',
          'focus:outline-none',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-base-200',
          variantMap[variant || 'bordered'],
          sizeMap[csize || 'md'],
          error && 'border-error bg-error/10 text-error focus:ring-error/15 focus:border-error',
          fullWidth ? 'w-full' : 'w-auto',
          className
        )}
        {...props}
      >
        {placeholder && (
          <option disabled value="" className="bg-base-100 text-base-content/50">
            {placeholder}
          </option>
        )}

        {options && options.length > 0
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled} className="bg-base-100 text-base-content">
                {opt.label}
              </option>
            ))
          : children}
      </select>
    );
  }
);

Select.displayName = 'Select';