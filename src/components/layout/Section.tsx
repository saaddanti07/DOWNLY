import type { PropsWithChildren } from 'react';

import { cn } from '@/lib/cn';

interface SectionProps extends PropsWithChildren {
  id: string;
  className?: string;
  /** Adds a hairline separator above the section. */
  divider?: boolean;
}

/** Page section with consistent vertical rhythm. */
export function Section({ id, className, divider = false, children }: SectionProps) {
  return (
    <section id={id} className={cn('relative py-16 sm:py-20 lg:py-28', className)}>
      {divider && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px max-w-5xl bg-gradient-to-r from-transparent via-white/12 to-transparent"
        />
      )}
      {children}
    </section>
  );
}
