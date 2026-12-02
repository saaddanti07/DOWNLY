import type { Dictionary } from './en';

/** Dot-separated paths to every string leaf in the dictionary. */
type Leaves<T> = T extends string
  ? never
  : T extends readonly unknown[]
    ? never
    : { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}` }[keyof T &
        string];

export type TranslationKey = Leaves<Dictionary>;

export type TranslationParams = Readonly<Record<string, string | number>>;

function resolve(dictionary: Dictionary, key: string): string | undefined {
  let node: unknown = dictionary;

  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) {
      return undefined;
    }
    node = (node as Record<string, unknown>)[part];
  }

  return typeof node === 'string' ? node : undefined;
}

/**
 * Look up a translation and interpolate `{name}` placeholders.
 * Falls back to the key itself so a missing string is obvious rather than blank.
 */
export function translate(
  dictionary: Dictionary,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const template = resolve(dictionary, key) ?? key;

  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}
