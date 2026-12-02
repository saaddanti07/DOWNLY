import type { PropsWithChildren, ReactNode } from 'react';

import { cn } from '@/lib/cn';

type BadgeTone = 'brand' | 'neutral' | 'success';

const tones: Record<BadgeTone, string> = {
  brand: 'border-brand-400/30 bg-brand-500/12 text-brand-300',
  neutral: 'border-white/10 bg-white/[0.04] text-slate-300',
  success: 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300',
};

interface BadgeProps extends PropsWithChildren {
  tone?: BadgeTone;
  icon?: ReactNode;
  className?: string;
}

/** Small status pill. */
export function Badge({ tone = 'brand', icon, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
