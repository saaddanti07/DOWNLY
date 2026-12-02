import { IllustrationFrame, LinkGlyph, PlayGlyph } from './IllustrationFrame';
import { useSvgId } from './useSvgId';

/** Step 1 — a video card with its link being copied. */
export function CopyLinkIllustration() {
  const id = useSvgId('copy');

  return (
    <IllustrationFrame id={id}>
      <defs>
        <linearGradient
          id={`${id}-thumb`}
          x1="78"
          y1="14"
          x2="202"
          y2="94"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#7C3AED" stopOpacity="0.55" />
          <stop offset="1" stopColor="#2563EB" stopOpacity="0.3" />
        </linearGradient>
      </defs>

      {/* Video card */}
      <rect x="78" y="14" width="124" height="80" rx="14" fill="#0D1327" />
      <rect x="78" y="14" width="124" height="80" rx="14" fill={`url(#${id}-thumb)`} />
      <rect
        x="78.5"
        y="14.5"
        width="123"
        height="79"
        rx="13.5"
        stroke={`url(#${id}-stroke)`}
        strokeOpacity="0.6"
      />
      <circle cx="140" cy="49" r="16" fill="#04050D" fillOpacity="0.5" />
      <circle cx="140" cy="49" r="16" stroke="#fff" strokeOpacity="0.55" />
      <PlayGlyph x={135.5} y={49} />
      <rect x="92" y="79" width="96" height="3" rx="1.5" fill="#fff" fillOpacity="0.18" />
      <rect x="92" y="79" width="40" height="3" rx="1.5" fill="#fff" fillOpacity="0.9" />
      <circle cx="132" cy="80.5" r="3.5" fill="#fff" />

      {/* Link pill */}
      <rect x="46" y="112" width="188" height="40" rx="20" fill="#0D1327" />
      <rect x="46.5" y="112.5" width="187" height="39" rx="19.5" stroke={`url(#${id}-stroke)`} />
      <LinkGlyph x={58} y={121.8} />
      <rect x="88" y="126" width="70" height="5" rx="2.5" fill="#fff" fillOpacity="0.26" />
      <rect x="88" y="136" width="44" height="4" rx="2" fill="#fff" fillOpacity="0.1" />

      {/* Copy badge */}
      <g className="ill-float">
        <rect x="190" y="118" width="30" height="28" rx="9" fill={`url(#${id}-fill)`} />
        <rect x="198" y="124" width="11" height="11" rx="2.5" stroke="#fff" strokeWidth="1.6" />
        <path
          d="M195 130v5a2 2 0 0 0 2 2h7"
          stroke="#fff"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="220" cy="119" r="7.5" fill="#34D399" />
        <path
          d="m216.6 119 2.3 2.3 4-4.6"
          stroke="#04050D"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Pointer */}
      <path
        d="M0 0v15.5l4.2-3.4 2.9 6.4 2.4-1.1-2.9-6.3h5.4L0 0Z"
        transform="translate(212 136)"
        fill="#fff"
        stroke="#04050D"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </IllustrationFrame>
  );
}
