import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { ar } from './ar';
import { en } from './en';
import { I18nContext, type I18nContextValue } from './I18nContext';
import { isLocale, LOCALE_STORAGE_KEY, localeMeta, type Locale } from './locales';
import { translate, type TranslationKey, type TranslationParams } from './translate';

const dictionaries = { en, ar } satisfies Record<Locale, typeof en>;

/**
 * The inline script in index.html sets <html lang> before first paint, so read
 * it back first. The remaining branches keep the provider usable in tests and
 * in environments where that script did not run.
 */
function detectInitialLocale(): Locale {
  if (typeof document !== 'undefined' && isLocale(document.documentElement.lang)) {
    return document.documentElement.lang;
  }

  if (typeof window === 'undefined') {
    return 'en';
  }

  const query = new URLSearchParams(window.location.search).get('lang');
  if (isLocale(query)) {
    return query;
  }

  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(stored)) {
      return stored;
    }
  } catch {
    /* storage unavailable */
  }

  return window.navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

export function I18nProvider({ children }: PropsWithChildren) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      /* storage unavailable — the choice still applies for this session */
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      translate(dictionaries[locale], key, params),
    [locale],
  );

  // Keep the document in sync with the active language and direction.
  useEffect(() => {
    const meta = localeMeta[locale];
    const root = document.documentElement;

    root.lang = meta.htmlLang;
    root.dir = meta.dir;
    document.title = t('meta.title');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t('meta.description'));
  }, [locale, t]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir: localeMeta[locale].dir,
      isRtl: localeMeta[locale].dir === 'rtl',
      t,
      dictionary: dictionaries[locale],
      setLocale,
    }),
    [locale, t, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
