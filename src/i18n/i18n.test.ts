import { describe, expect, it } from 'vitest';

import { API_ERROR_CODES } from '@/services/analyzer';

import { PLATFORM_IDS } from '@/config/platforms';

import { ar } from './ar';
import { en } from './en';
import { translate } from './translate';

/** Every string leaf in a dictionary, as dot-separated paths (arrays use indices). */
function leafPaths(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') {
    return [prefix];
  }
  if (Array.isArray(node)) {
    return node.flatMap((item, index) => leafPaths(item, `${prefix}.${index}`));
  }
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) =>
      leafPaths(value, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [];
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

describe('dictionaries', () => {
  const enPaths = leafPaths(en);
  const arPaths = leafPaths(ar);

  it('have the same keys in English and Arabic', () => {
    expect(arPaths).toEqual(enPaths);
  });

  it('have no empty strings', () => {
    const empty = (dictionary: unknown) =>
      leafPaths(dictionary).filter((path) => {
        const value = path
          .split('.')
          .reduce<unknown>(
            (node, part) =>
              typeof node === 'object' && node !== null
                ? (node as Record<string, unknown>)[part]
                : undefined,
            dictionary,
          );
        return typeof value === 'string' && value.trim() === '';
      });

    expect(empty(en)).toEqual([]);
    expect(empty(ar)).toEqual([]);
  });

  it('use the same placeholders in every translation', () => {
    const read = (dictionary: unknown, path: string) =>
      path
        .split('.')
        .reduce<unknown>(
          (node, part) =>
            typeof node === 'object' && node !== null
              ? (node as Record<string, unknown>)[part]
              : undefined,
          dictionary,
        );

    const mismatches = enPaths.filter((path) => {
      const source = read(en, path);
      const target = read(ar, path);
      return (
        typeof source === 'string' &&
        typeof target === 'string' &&
        placeholders(source).join(',') !== placeholders(target).join(',')
      );
    });

    expect(mismatches).toEqual([]);
  });

  it('name every supported platform', () => {
    expect(
      Object.keys(en.platforms)
        .filter(
          (key) =>
            key !== 'eyebrow' && key !== 'title' && key !== 'description' && key !== 'supported',
        )
        .sort(),
    ).toEqual([...PLATFORM_IDS].sort());
  });
});

describe('translate', () => {
  it('returns the string for a key', () => {
    expect(translate(en, 'nav.home')).toBe('Home');
    expect(translate(ar, 'nav.home')).toBe('الرئيسية');
  });

  it('interpolates placeholders', () => {
    expect(translate(en, 'analyzer.detected', { platform: 'TikTok' })).toBe('TikTok link detected');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(translate(en, 'analyzer.detected')).toBe('{platform} link detected');
  });

  it('falls back to the key when a path does not resolve to a string', () => {
    // @ts-expect-error — deliberately invalid key
    expect(translate(en, 'nav.missing')).toBe('nav.missing');
  });
});

it('localizes every API and beta transfer error in both languages', () => {
  for (const code of API_ERROR_CODES) {
    expect(en.analyzer.apiErrors[code].trim().length).toBeGreaterThan(0);
    expect(ar.analyzer.apiErrors[code].trim().length).toBeGreaterThan(0);
  }
});
