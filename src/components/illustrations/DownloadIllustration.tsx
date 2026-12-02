import { IllustrationFrame, PlayGlyph } from './IllustrationFrame';
import { useSvgId } from './useSvgId';

/** Step 3 — a list of authorized formats with the selected one ready to save. */
export function DownloadIllustration() {
  const id = useSvgId('download');

  return (
    <IllustrationFrame id={id}>
      {/* Card */}
      <rect x="48" y="18" width="184" height="144" rx="18" fill="#0D1327" />
      <rect
        x="48.5"
        y="18.5"
        width="183"
        height="143"
        rx="17.5"
        stroke={`url(#${id}-stroke)`}
        strokeOpacity="0.5"
      />

      {/* Row 1 — selected */}
      <rect x="60" y="30" width="160" height="38" rx="12" fill="#7C3AED" fillOpacity="0.2" />
      <rect x="60.5" y="30.5" width="159" height="37" rx="11.5" stroke={`url(#${id}-stroke)`} />
      <rect x="70" y="39" width="20" height="20" rx="6" fill={`url(#${id}-fill)`} />
      <PlayGlyph x={77.5} y={49} size={0.72} />
      <rect x="100" y="42" width="62" height="6" rx="3" fill="#fff" fillOpacity="0.8" />
      <rect x="100" y="53" width="38" height="4.5" rx="2.25" fill="#fff" fillOpacity="0.35" />
      <g className="ill-float">
        <circle cx="202" cy="49" r="11" fill="#38BDF8" />
        <path
          d="M202 43.5v9.5m-3.6-3.4 3.6 3.6 3.6-3.6"
          stroke="#04050D"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Row 2 */}
      <rect x="60" y="76" width="160" height="34" rx="10" fill="#fff" fillOpacity="0.03" />
      <rect x="70" y="83" width="20" height="20" rx="6" fill="#fff" fillOpacity="0.08" />
      <PlayGlyph x={77.5} y={93} size={0.72} opacity={0.45} />
      <rect x="100" y="87" width="48" height="5" rx="2.5" fill="#fff" fillOpacity="0.28" />
      <rect x="100" y="97" width="30" height="4" rx="2" fill="#fff" fillOpacity="0.14" />
      <path
        d="M202 87.5v9m-3.6-3.4 3.6 3.6 3.6-3.6"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Row 3 */}
      <rect x="60" y="118" width="160" height="34" rx="10" fill="#fff" fillOpacity="0.03" />
      <rect x="70" y="125" width="20" height="20" rx="6" fill="#fff" fillOpacity="0.08" />
      <PlayGlyph x={77.5} y={135} size={0.72} opacity={0.45} />
      <rect x="100" y="129" width="56" height="5" rx="2.5" fill="#fff" fillOpacity="0.28" />
      <rect x="100" y="139" width="26" height="4" rx="2" fill="#fff" fillOpacity="0.14" />
      <path
        d="M202 129.5v9m-3.6-3.4 3.6 3.6 3.6-3.6"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Authorized badge */}
      <g className="ill-float-delayed">
        <path
          d="M236 6l17 6.5V25c0 10.5-7.2 18.4-17 21-9.8-2.6-17-10.5-17-21V12.5L236 6Z"
          fill="#0D1327"
          stroke="#34D399"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="m228.5 25 5.2 5.2 9.8-11"
          stroke="#34D399"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </IllustrationFrame>
  );
}
