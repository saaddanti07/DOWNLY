import { LoaderCircle } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
  'relative inline-flex items-center justify-center rounded-xl font-semibold whitespace-nowrap select-none transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-400 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:pointer-events-none disabled:opacity-55';

const variants: Record<ButtonVariant, string> = {
  primary:
    'overflow-hidden text-white bg-gradient-to-r from-brand-600 via-brand-500 to-electric-600 shadow-[0_10px_34px_-10px_rgba(99,102,241,0.85)] before:pointer-events-none before:absolute before:inset-0 before:-translate-x-full before:bg-gradient-to-r before:from-transparent before:via-white/25 before:to-transparent before:transition-transform before:duration-700 hover:-translate-y-0.5 hover:shadow-[0_16px_44px_-10px_rgba(56,189,248,0.75)] hover:before:translate-x-full active:translate-y-0 active:scale-[0.985]',
  secondary:
    'border border-white/12 bg-white/[0.04] text-slate-100 hover:border-white/25 hover:bg-white/[0.08] active:scale-[0.985]',
  ghost: 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-14 px-5 text-base sm:px-7',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and blocks interaction. */
  loading?: boolean;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    iconStart,
    iconEnd,
    fullWidth = false,
    className,
    children,
    disabled,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], fullWidth && 'w-full', className)}
      {...props}
    >
      {/* Kept above the shimmer layer of the primary variant. */}
      <span className="relative z-10 inline-flex items-center gap-2">
        {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : iconStart}
        {children}
        {!loading && iconEnd}
      </span>
    </button>
  );
});
