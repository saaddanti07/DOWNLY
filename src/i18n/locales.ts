export const LOCALES = ['en', 'ar'] as const;

export type Locale = (typeof LOCALES)[number];
export type Direction = 'ltr' | 'rtl';

export interface LocaleMeta {
  code: Locale;
  /** Value for the `lang` attribute on <html>. */
  htmlLang: string;
  dir: Direction;
  /** Name of the language, written in that language. */
  label: string;
  /** Compact label for the header switcher. */
  shortLabel: string;
}

export const localeMeta: Record<Locale, LocaleMeta> = {
  en: { code: 'en', htmlLang: 'en', dir: 'ltr', label: 'English', shortLabel: 'EN' },
  ar: { code: 'ar', htmlLang: 'ar', dir: 'rtl', label: 'العربية', shortLabel: 'عربي' },
};

/** localStorage key shared with the inline bootstrap script in index.html. */
export const LOCALE_STORAGE_KEY = 'downly.locale';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
