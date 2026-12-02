import { IllustrationFrame, LinkGlyph } from './IllustrationFrame';
import { useSvgId } from './useSvgId';

/** Step 2 — a pasted link being checked in the URL field. */
export function PasteAnalyzeIllustration() {
  const id = useSvgId('analyze');

  return (
    <IllustrationFrame id={id}>
      <defs>
        <linearGradient id={`${id}-scan`} x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="1" stopColor="#38BDF8" stopOpacity="0.38" />
        </linearGradient>
      </defs>

      {/* URL field */}
      <rect x="30" y="44" width="220" height="52" rx="16" fill="#0D1327" />
      <rect x="30.5" y="44.5" width="219" height="51" rx="15.5" stroke={`url(#${id}-stroke)`} />
      <LinkGlyph x={44} y={59.8} />
      <rect x="74" y="60" width="92" height="6" rx="3" fill="#fff" fillOpacity="0.3" />
      <rect x="74" y="74" width="58" height="5" rx="2.5" fill="#A78BFA" fillOpacity="0.7" />

      {/* Scanning beam */}
      <g className="ill-scan">
        <rect x="40" y="50" width="14" height="40" fill={`url(#${id}-scan)`} />
        <rect x="53" y="50" width="1.5" height="40" rx="0.75" fill="#7DD3FC" />
      </g>

      {/* Paste chip */}
      <rect
        x="198"
        y="56"
        width="40"
        height="28"
        rx="9"
        fill="#7C3AED"
        fillOpacity="0.22"
        stroke="#A78BFA"
        strokeOpacity="0.7"
      />
      <rect x="211" y="63" width="14" height="15" rx="3" stroke="#fff" strokeWidth="1.6" />
      <path
        d="M214.5 63v-1a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v1"
        stroke="#fff"
        strokeWidth="1.6"
      />
      <path
        d="M214.5 68.5h7M214.5 72.5h4.5"
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Detected platform chip */}
      <g className="ill-float-delayed">
        <rect
          x="48"
          y="118"
          width="100"
          height="30"
          rx="15"
          fill="#0D1327"
          stroke="#fff"
          strokeOpacity="0.16"
        />
        <circle cx="64" cy="133" r="7" fill={`url(#${id}-fill)`} />
        <rect x="78" y="130" width="54" height="6" rx="3" fill="#fff" fillOpacity="0.3" />
      </g>

      {/* Magnifier with a check */}
      <g className="ill-float">
        <path
          d="M203 141l15 15"
          stroke={`url(#${id}-stroke)`}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="188" cy="126" r="21" fill="#0D1327" />
        <circle cx="188" cy="126" r="21" stroke={`url(#${id}-stroke)`} strokeWidth="3" />
        <path
          d="m179 126 6 6 12-13"
          stroke="#34D399"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </IllustrationFrame>
  );
}
