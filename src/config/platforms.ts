export const PLATFORM_IDS = ['tiktok', 'instagram', 'facebook', 'youtube'] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

export interface Platform {
  id: PlatformId;
  /** Brand name — shown as-is in every language. */
  name: string;
  /** Registrable domains accepted for this platform (subdomains are included). */
  domains: readonly string[];
  /** Domain shown on the platform card. */
  displayDomain: string;
  /** Brand accent colors, used for the icon tile and hover glow. */
  accent: {
    readonly from: string;
    readonly to: string;
    /** CSS color (with alpha) for the cursor-following glow. */
    readonly glow: string;
  };
}

/**
 * Platforms DOWNLY supports.
 *
 * Phase 2 note: the backend is the authority on what a link resolves to.
 * This list only drives the client-side link check and the platform cards.
 */
export const platforms: readonly Platform[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    domains: ['tiktok.com'],
    displayDomain: 'tiktok.com',
    accent: { from: '#25f4ee', to: '#fe2c55', glow: 'rgba(37, 244, 238, 0.16)' },
  },
  {
    id: 'instagram',
    name: 'Instagram',
    domains: ['instagram.com', 'instagr.am'],
    displayDomain: 'instagram.com',
    accent: { from: '#f58529', to: '#dd2a7b', glow: 'rgba(245, 133, 41, 0.16)' },
  },
  {
    id: 'facebook',
    name: 'Facebook',
    domains: ['facebook.com', 'fb.watch', 'fb.com'],
    displayDomain: 'facebook.com',
    accent: { from: '#1877f2', to: '#3b82f6', glow: 'rgba(59, 130, 246, 0.18)' },
  },
  {
    id: 'youtube',
    name: 'YouTube',
    domains: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
    displayDomain: 'youtube.com',
    accent: { from: '#ff0033', to: '#ff5a5a', glow: 'rgba(255, 59, 92, 0.16)' },
  },
];

export function getPlatform(id: PlatformId): Platform {
  const platform = platforms.find((item) => item.id === id);
  if (!platform) {
    throw new Error(`Unknown platform: ${id}`);
  }
  return platform;
}

/** Fixed official destinations, never arbitrary URLs from error text. */
export const officialAlternatives: Record<PlatformId, string> = {
  youtube: 'https://studio.youtube.com/',
  tiktok: 'https://www.tiktok.com/',
  instagram: 'https://accountscenter.instagram.com/info_and_permissions/',
  facebook: 'https://accountscenter.facebook.com/info_and_permissions/',
};
