import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnalyzerApiError, analyzerService, parseFormats } from './analyzer';

// Contract fixtures only. Production code always calls the actual API.
const jobId = 'a'.repeat(43);
const sourceUrl = 'https://www.youtube.com/watch?v=test';
const format = {
  id: '0',
  label: 'MP4 · 360p',
  container: 'mp4',
  quality: '360p',
  sizeBytes: 1000,
  url: `/api/download/${jobId}/0`,
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('real API client contracts', () => {
  it('submits consent, polls a real job contract, and retrieves format options', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ jobId }))
      .mockResolvedValueOnce(
        json({
          jobId,
          status: 'succeeded',
          result: {
            platform: 'youtube',
            sourceUrl,
            title: 'Contract fixture',
            durationSeconds: 12,
          },
        }),
      )
      .mockResolvedValueOnce(json({ jobId, formats: [format], expiresInSeconds: 600 }));
    vi.stubGlobal('fetch', fetch);
    const result = await analyzerService.analyze(sourceUrl, true, new AbortController().signal);
    expect(result.formats).toEqual([format]);
    expect(fetch.mock.calls.map((call) => call[0])).toEqual([
      '/api/analyze',
      `/api/jobs/${jobId}`,
      `/api/download-options?job_id=${jobId}`,
    ]);
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body as string)).toEqual({
      url: sourceUrl,
      authorized: true,
    });
  });

  it('keeps polling only while the server reports a pending job', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ jobId }))
      .mockResolvedValueOnce(json({ jobId, status: 'processing' }))
      .mockResolvedValueOnce(
        json({ jobId, status: 'failed', error: { code: 'restricted_content' } }),
      );
    vi.stubGlobal('fetch', fetch);
    const promise = analyzerService.analyze(sourceUrl, true, new AbortController().signal);
    const expectation = expect(promise).rejects.toMatchObject({ code: 'restricted_content' });
    await vi.advanceTimersByTimeAsync(1000);
    await expectation;
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('reports real HTTP errors and Retry-After', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'rate_limited' } }), {
          status: 429,
          headers: { 'Retry-After': '60' },
        }),
      ),
    );
    await expect(
      analyzerService.analyze(sourceUrl, true, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'rate_limited', retryAfter: 60 });
  });

  it('does not turn failures or HTML proxy pages into success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<h1>Unavailable</h1>', { status: 502 })),
    );
    await expect(
      analyzerService.analyze(sourceUrl, true, new AbortController().signal),
    ).rejects.toBeInstanceOf(AnalyzerApiError);
  });

  it('reports network failures honestly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(
      analyzerService.analyze(sourceUrl, true, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'network_error' });
  });

  it('aborts polling when canceled', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ jobId }))
      .mockResolvedValueOnce(json({ jobId, status: 'processing' }));
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const promise = analyzerService.analyze(sourceUrl, true, controller.signal);
    const expectation = expect(promise).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await expectation;
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('fails closed on invalid format URLs, sizes or empty results', () => {
    expect(() =>
      parseFormats([{ ...format, url: 'https://untrusted.example/file.mp4' }], jobId),
    ).toThrow(AnalyzerApiError);
    expect(() => parseFormats([{ ...format, sizeBytes: -1 }], jobId)).toThrow(AnalyzerApiError);
    expect(() => parseFormats([], jobId)).toThrow(AnalyzerApiError);
    expect(parseFormats([format], jobId)).toEqual([format]);
  });

  it('validates downloads and returns actual bytes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3' },
        }),
      ),
    );
    const blob = await analyzerService.download(
      format as Parameters<typeof analyzerService.download>[0],
      new AbortController().signal,
    );
    expect(blob.size).toBe(3);
  });

  it('does not save API download errors as media', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'job_not_found' } }, 404)),
    );
    await expect(
      analyzerService.download(
        format as Parameters<typeof analyzerService.download>[0],
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: 'job_not_found' });
  });
});
