import type { PropsWithChildren } from 'react';

import { cn } from '@/lib/cn';

/** Centered content column with responsive gutters. */
export function Container({ className, children }: PropsWithChildren<{ className?: string }>) {
  return (
    <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>
  );
}
