import { useId } from 'react';

import { cn } from '@/lib/cn';

/** The DOWNLY mark: a download arrow on a purple → electric blue tile. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('size-9 shrink-0', className)}
    >
      <defs>
        <linearGradient
          id={`mark-${id}`}
          x1="0"
          y1="0"
          x2="40"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#8B5CF6" />
          <stop offset="0.55" stopColor="#6366F1" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
        <radialGradient
          id={`shine-${id}`}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(10 6) rotate(52) scale(30)"
        >
          <stop stopColor="#fff" stopOpacity="0.38" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#mark-${id})`} />
      <rect width="40" height="40" rx="11" fill={`url(#shine-${id})`} />
      <path d="M20 9.5v14" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M13.25 18.25 20 25l6.75-6.75"
        stroke="#fff"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 31h16"
        stroke="#fff"
        strokeOpacity="0.9"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  /** Hide the wordmark and show the mark only. */
  markOnly?: boolean;
}

/** Icon + wordmark lockup. Always laid out left-to-right, in every language. */
export function Logo({ className, markOnly = false }: LogoProps) {
  return (
    <span dir="ltr" className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!markOnly && (
        <span className="font-display text-lg font-bold tracking-[0.14em] text-white">
          DOWN<span className="text-gradient">LY</span>
          <span className="ms-1.5 align-middle text-[9px] font-semibold tracking-wide text-slate-400">
            BETA
          </span>
        </span>
      )}
    </span>
  );
}
