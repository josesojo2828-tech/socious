import { forwardRef } from 'react';
import { cn } from '@/shared/lib/utils';
import { ButtonProps } from './Button.types';

const variantMap = {
  neutral: 'btn-neutral rounded-xl',
  primary:
    'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-contrast)] border-0 shadow-[0_10px_26px_-12px_color-mix(in_oklab,var(--brand-primary)_75%,transparent)] rounded-xl',
  secondary:
    'bg-[var(--brand-accent)] hover:bg-[var(--brand-accent-hover)] text-[var(--brand-accent-contrast)] border-0 rounded-xl',
  accent:
    'bg-[var(--brand-accent)] hover:bg-[var(--brand-accent-hover)] text-[var(--brand-accent-contrast)] border-0 rounded-xl',
  ghost:
    'btn-ghost text-[var(--brand-accent)] dark:text-slate-200 hover:bg-[var(--brand-accent)]/[0.06] rounded-xl',
  link: 'btn-link text-[var(--brand-primary-soft)] dark:text-[var(--brand-primary-on-dark)] no-underline hover:underline',
  info: 'btn-info rounded-xl',
  success: 'btn-success rounded-xl',
  warning: 'btn-warning rounded-xl',
  error: 'btn-error rounded-xl',
  danger: 'bg-red-700 hover:bg-red-800 text-white border-0 rounded-xl',
  outline:
    'btn-outline border-[var(--brand-accent)]/30 text-[var(--brand-accent)] dark:text-slate-200 hover:bg-[var(--brand-accent)]/[0.06] rounded-xl',
};

const sizeMap = {
  xs: 'btn-xs text-xs px-2.5 py-1',
  sm: 'btn-sm text-xs px-3.5 py-1.5 font-medium',
  md: 'btn-md text-sm px-5 py-2.5 font-semibold',
  lg: 'btn-lg text-base px-6 py-3 font-semibold',
};

const shapeMap = {
  square: 'btn-square',
  circle: 'btn-circle',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className,
      variant = 'primary',
      size = 'md',
      shape,
      outline = false,
      block = false,
      wide = false,
      loading = false,
      loadingText,
      disabled,
      type = 'button',
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          'btn font-sans border-0 transition-all duration-200 ease-in-out active:scale-[0.98]',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]/40 focus-visible:ring-offset-2',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100',
          variant && variantMap[variant],
          size && sizeMap[size],
          shape && shapeMap[shape],
          outline && 'btn-outline',
          block && 'w-full',
          wide && 'btn-wide',
          className
        )}
        {...props}
      >
        {loading && <span className="loading loading-spinner loading-xs mr-2"></span>}
        {loading && loadingText ? loadingText : children}
      </button>
    );
  }
);

Button.displayName = 'Button';