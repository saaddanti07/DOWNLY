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
import { UrlAnalyzer } from './UrlAnalyzer';
import { officialAlternatives } from '@/config/platforms';
import { useUrlAnalyzer } from '@/hooks/useUrlAnalyzer';
import { I18nProvider } from '@/i18n/I18nProvider';
import { AnalyzerApiError, analyzerService, type AnalyzedVideo } from '@/services/analyzer';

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

it.each(['en', 'ar'] as const)(
  'explains platform permission failures and offers official alternatives in %s',
  async (lang) => {
    document.documentElement.lang = lang;
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    );
    vi.spyOn(analyzerService, 'analyze').mockRejectedValue(
      new AnalyzerApiError('permission_required'),
    );
    const urls = {
      youtube: 'https://youtu.be/Abcdef_12-3',
      tiktok: 'https://www.tiktok.com/@creator/video/123',
      instagram: 'https://www.instagram.com/reel/AbCd12/',
      facebook: 'https://www.facebook.com/watch/?v=123',
    } as const;
    for (const platform of Object.keys(urls) as (keyof typeof urls)[]) {
      const { unmount, container } = render(
        <I18nProvider>
          <UrlAnalyzer />
        </I18nProvider>,
      );
      fireEvent.change(container.querySelector('input[type="url"]')!, {
        target: { value: urls[platform] },
      });
      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.submit(container.querySelector('form')!);
      const alternative = await screen.findByRole('link', {
        name: lang === 'en' ? 'Open official tools' : 'فتح الأدوات الرسمية',
      });
      expect(alternative.getAttribute('href')).toBe(officialAlternatives[platform]);
      expect(alternative.getAttribute('rel')).toContain('noopener');
      expect(screen.getByRole('alert').textContent).toContain(
        lang === 'en' ? 'No current download grant' : 'لا يوجد تصريح تنزيل',
      );
      expect(container.querySelector('a[download]')).toBeNull();
      unmount();
    }
  },
);

it('shows real staged progress, blocks duplicate taps, cancels and permits retry', async () => {
  const writer = { write: vi.fn(), close: vi.fn(), abort: vi.fn() };
  Object.defineProperty(window, 'showSaveFilePicker', {
    configurable: true,
    value: vi.fn().mockResolvedValue({ createWritable: async () => writer }),
  });
  let signal!: AbortSignal;
  const download = vi
    .spyOn(analyzerService, 'download')
    .mockImplementationOnce(
      (_format, requestSignal, _writer, progress) =>
        new Promise((_resolve, reject) => {
          signal = requestSignal;
          progress?.(25, 100);
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('Cancelled', 'AbortError')),
            { once: true },
          );
        }),
    )
    .mockResolvedValueOnce(undefined);
  render(
    <I18nProvider>
      <DownloadOptions video={video} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  await screen.findByText(/25% transferred/);
  expect(download).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Save again' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }));
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(
      false,
    ),
  );
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole('alert').textContent).toContain('Download cancelled');
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  await screen.findByRole('button', { name: 'Save again' });
  expect(download).toHaveBeenCalledTimes(2);
});

it('reports a cancelled save picker without a false completed save', async () => {
  Object.defineProperty(window, 'showSaveFilePicker', {
    configurable: true,
    value: vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError')),
  });
  const download = vi.spyOn(analyzerService, 'download');
  render(
    <I18nProvider>
      <DownloadOptions video={video} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Download cancelled');
  expect(download).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Save again' })).toBeNull();
});
