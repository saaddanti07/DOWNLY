import { createContext } from 'react';

import type { Dictionary } from './en';
import type { Direction, Locale } from './locales';
import type { TranslationKey, TranslationParams } from './translate';

export interface I18nContextValue {
  locale: Locale;
  dir: Direction;
  isRtl: boolean;
  /** Translate a key, optionally interpolating `{name}` placeholders. */
  t: (key: TranslationKey, params?: TranslationParams) => string;
  /** The active dictionary, for structured content such as lists and legal sections. */
  dictionary: Dictionary;
  setLocale: (locale: Locale) => void;
}

export const I18nContext = createContext<I18nContextValue | null>(null);
