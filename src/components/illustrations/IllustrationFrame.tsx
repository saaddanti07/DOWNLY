import type { PropsWithChildren, ReactNode } from 'react';

/**
 * Shared canvas for the "How It Works" illustrations: a 280×180 viewBox, the
 * brand gradients and a soft glow behind the artwork. Illustrations are
 * decorative, so the frame is hidden from assistive technology.
 */
export function IllustrationFrame({ id, children }: PropsWithChildren<{ id: string }>) {
  return (
    <svg
      viewBox="0 0 280 180"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="h-auto w-full drop-shadow-[0_18px_28px_rgba(2,4,16,0.55)]"
    >
      <defs>
        <linearGradient
          id={`${id}-stroke`}
          x1="0"
          y1="0"
          x2="280"
          y2="180"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#A78BFA" />
          <stop offset="1" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
          <stop stopColor="#7C3AED" stopOpacity="0.3" />
          <stop offset="1" stopColor="#7C3AED" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="140" cy="92" rx="128" ry="78" fill={`url(#${id}-glow)`} />
      {children}
    </svg>
  );
}

/** Chain-link glyph used inside the illustrations (24×24 box). */
export function LinkGlyph({ x, y, color = '#A78BFA' }: { x: number; y: number; color?: string }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(0.85)`}
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      fill="none"
    >
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
      <path d="M8 12h8" />
    </g>
  );
}

/** Small play triangle. */
export function PlayGlyph({
  x,
  y,
  size = 1,
  opacity = 1,
}: {
  x: number;
  y: number;
  size?: number;
  opacity?: number;
}): ReactNode {
  return (
    <path
      d="M0 -5.5v11l9.5-5.5L0 -5.5Z"
      transform={`translate(${x} ${y}) scale(${size})`}
      fill="#fff"
      fillOpacity={opacity}
    />
  );
}
