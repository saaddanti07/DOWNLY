// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DownloadOptions } from './DownloadOptions';
import { useUrlAnalyzer } from '@/hooks/useUrlAnalyzer';
import { I18nProvider } from '@/i18n/I18nProvider';
import { analyzerService, type AnalyzedVideo } from '@/services/analyzer';

// Deterministic component contracts only; not live platform success claims.
const video: AnalyzedVideo = {
  jobId: 'a'.repeat(43),
  platform: 'youtube',
  sourceUrl: 'https://youtu.be/fixture',
  title: 'Transport contract fixture',
  durationSeconds: 1,
  expiresInSeconds: 600,
  formats: [
    {
      id: '0',
      label: 'MP4 · 360p',
      container: 'mp4',
      quality: '360p',
      sizeBytes: 1024,
      url: `/api/download/${'a'.repeat(43)}/0`,
    },
  ],
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(window, 'showSaveFilePicker');
});

describe('real analyzer flow guards', () => {
  it('prevents two submissions before the disabled render commits', async () => {
    let resolve!: (video: AnalyzedVideo) => void;
    const analyze = vi.spyOn(analyzerService, 'analyze').mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const { result } = renderHook(useUrlAnalyzer);
    act(() => {
      result.current.setValue(video.sourceUrl);
      result.current.setAuthorized(true);
    });
    let pending!: Promise<boolean>;
    act(() => {
      pending = result.current.submit();
      void result.current.submit();
    });
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(result.current.isChecking).toBe(true);
    await act(async () => {
      resolve(video);
      await pending;
    });
    expect(result.current.result).toEqual(video);
  });
  it('aborts real client work and drops stale results on reset', async () => {
    let signal!: AbortSignal;
    vi.spyOn(analyzerService, 'analyze').mockImplementation(
      (_url, _authorized, requestSignal) =>
        new Promise((_resolve, reject) => {
          signal = requestSignal;
          signal.addEventListener(
            'abort',
            () => {
              reject(signal.reason);
            },
            { once: true },
          );
        }),
    );
    const { result } = renderHook(useUrlAnalyzer);
    act(() => {
      result.current.setValue(video.sourceUrl);
      result.current.setAuthorized(true);
    });
    let pending!: Promise<boolean>;
    act(() => {
      pending = result.current.submit();
    });
    act(() => {
      result.current.reset();
    });
    await act(async () => {
      await pending;
    });
    expect(signal.aborted).toBe(true);
    expect(result.current.result).toBeNull();
    expect(result.current.panel).toBe('empty');
  });
});

it.each([
  ['en', 'ltr', 'Download'],
  ['ar', 'rtl', 'تنزيل'],
])('preserves %s/%s and accurately labels native handoff', async (lang, dir, label) => {
  document.documentElement.lang = lang!;
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(
    <I18nProvider>
      <DownloadOptions video={video} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: label! }));
  await waitFor(() => {
    expect(screen.getByRole('status')).toBeDefined();
  });
  expect(document.documentElement.dir).toBe(dir);
  expect(click).toHaveBeenCalledOnce();
  const anchor = click.mock.instances[0] as HTMLAnchorElement;
  expect(anchor.getAttribute('href')).toBe(video.formats[0]?.url);
  expect(anchor.hasAttribute('download')).toBe(false); // JSON errors must not be named .mp4.
  expect(anchor.rel).toContain('noopener');
  expect(fetch).not.toHaveBeenCalled(); // No full-file fetch/blob fallback.
  expect(screen.getByRole('button', { name: label! })).toBeDefined(); // No fabricated saved state.
});

it('disables expired formats and exposes no actions for an empty list', () => {
  vi.useFakeTimers();
  const { rerender } = render(
    <I18nProvider>
      <DownloadOptions video={{ ...video, expiresInSeconds: 1 }} />
    </I18nProvider>,
  );
  act(() => {
    vi.advanceTimersByTime(1001);
  });
  expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  rerender(
    <I18nProvider>
      <DownloadOptions key="empty" video={{ ...video, formats: [] }} />
    </I18nProvider>,
  );
  expect(screen.queryByRole('button')).toBeNull();
});
