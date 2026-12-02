import { useRef, type MouseEvent, type PropsWithChildren } from 'react';

import { cn } from '@/lib/cn';

interface SpotlightCardProps extends PropsWithChildren {
  className?: string;
  /** CSS color of the cursor-following glow. */
  spotlightColor?: string;
}

/**
 * Glass card with a soft glow that follows the cursor.
 * Purely presentational — it is a `div`, not a button or link.
 */
export function SpotlightCard({
  className,
  spotlightColor = 'rgba(139, 92, 246, 0.18)',
  children,
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const rect = element.getBoundingClientRect();
    element.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
    element.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={cn(
        'group hover:shadow-panel relative overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] transition-[border-color,background-color,box-shadow,transform] duration-300 hover:-translate-y-1 hover:border-white/[0.16] hover:bg-white/[0.04]',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${spotlightColor}, transparent 70%)`,
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
