import type { Dictionary } from '@/i18n/en';

/**
 * Display order for the translatable content lists.
 * `satisfies` guarantees every id exists in the dictionary.
 */

export const STEP_IDS = [
  'copy',
  'analyze',
  'download',
] as const satisfies readonly (keyof Dictionary['howItWorks']['steps'])[];
export type StepId = (typeof STEP_IDS)[number];

export const FEATURE_IDS = [
  'simple',
  'mobile',
  'fast',
  'noAccount',
] as const satisfies readonly (keyof Dictionary['features']['items'])[];
export type FeatureId = (typeof FEATURE_IDS)[number];

export const FAQ_IDS = [
  'platforms',
  'account',
  'legal',
  'analyze',
  'formats',
  'mobile',
  'availability',
] as const satisfies readonly (keyof Dictionary['faq']['items'])[];
export type FaqId = (typeof FAQ_IDS)[number];

export type LegalDocumentId = 'about' | 'contact' | 'privacy' | 'terms' | 'copyright';
export const LEGAL_DOCUMENT_IDS: readonly LegalDocumentId[] = [
  'about',
  'contact',
  'privacy',
  'terms',
  'copyright',
];
