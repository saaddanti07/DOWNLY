/**
 * Site-wide constants.
 *
 * Anything here that looks like a placeholder IS a placeholder — replace it
 * with real values before launch.
 */
export const site = {
  name: 'DOWNLY',
  /** Current delivery phase: real analysis backend and bounded media streaming. */
  phase: 2,
  /** Placeholder contact address (the `.example` TLD is reserved for documentation). */
  contactEmail: 'hello@downly.example',
  copyrightYear: 2026,
} as const;

export const sectionIds = {
  home: 'home',
  howItWorks: 'how-it-works',
  faq: 'faq',
} as const;
