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

  it('streams actual bytes to a staged file and closes only on completion', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3' },
        }),
      ),
    );
    const writer = {
      write: vi.fn<(chunk: Uint8Array) => Promise<void>>().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      abort: vi.fn().mockResolvedValue(undefined),
    };
    await analyzerService.download(
      format as Parameters<typeof analyzerService.download>[0],
      new AbortController().signal,
      writer,
    );
    expect(writer.write).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
    expect(writer.close).toHaveBeenCalledOnce();
    expect(writer.abort).not.toHaveBeenCalled();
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
        { write: vi.fn(), close: vi.fn(), abort: vi.fn().mockResolvedValue(undefined) },
      ),
    ).rejects.toMatchObject({ code: 'job_not_found' });
  });
});

describe('audited transfer contracts (test-only network fixtures)', () => {
  const writer = () => ({
    write: vi.fn<(chunk: Uint8Array) => Promise<void>>().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    abort: vi.fn().mockResolvedValue(undefined),
  });
  const testedFormat = format as Parameters<typeof analyzerService.download>[0];
  it.each(['2', '4', '', '0', '-1'])(
    'aborts a mismatched or invalid declared length %s',
    async (length) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(new Uint8Array([1, 2, 3]), {
            headers: { 'Content-Type': 'video/mp4', 'Content-Length': length },
          }),
        ),
      );
      const staged = writer();
      await expect(
        analyzerService.download(testedFormat, new AbortController().signal, staged),
      ).rejects.toMatchObject({ code: 'source_expired' });
      expect(staged.abort).toHaveBeenCalledOnce();
      expect(staged.close).not.toHaveBeenCalled();
    },
  );
  it('does not commit a file if the read fails after bytes were received', async () => {
    let reads = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!reads++) controller.enqueue(new Uint8Array([1, 2, 3]));
        else controller.error(new Error('interrupted'));
      },
    });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(stream, { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3' } }),
        ),
    );
    const staged = writer();
    await expect(
      analyzerService.download(testedFormat, new AbortController().signal, staged),
    ).rejects.toBeDefined();
    expect(staged.abort).toHaveBeenCalledOnce();
    expect(staged.close).not.toHaveBeenCalled();
  });
  it('writes bounded chunks with backpressure instead of allocating a full-file blob', async () => {
    const data = new Uint8Array(200000);
    const response = new Response(data, {
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(data.length) },
    });
    const blob = vi.spyOn(response, 'blob');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    const staged = writer();
    await analyzerService.download(testedFormat, new AbortController().signal, staged);
    expect(blob).not.toHaveBeenCalled();
    expect(staged.write.mock.calls.every(([chunk]: [Uint8Array]) => chunk.length <= 65536)).toBe(
      true,
    );
    expect(staged.write.mock.calls.reduce((n, [chunk]: [Uint8Array]) => n + chunk.length, 0)).toBe(
      data.length,
    );
  });
  it('rejects duplicate IDs and nonfinite option metadata', () => {
    expect(() => parseFormats([format, format], jobId)).toThrow(AnalyzerApiError);
    expect(() => parseFormats([{ ...format, sizeBytes: Infinity }], jobId)).toThrow(
      AnalyzerApiError,
    );
    expect(() => parseFormats([{ ...format, label: '' }], jobId)).toThrow(AnalyzerApiError);
  });
});

describe('platform integration refusals', () => {
  it.each([
    'integration_unavailable',
    'permission_required',
    'operation_not_supported',
    'unsupported_url',
    'content_unavailable',
  ])('preserves %s from failed jobs without requesting download options', async (code) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ jobId }))
      .mockResolvedValueOnce(
        json({
          jobId,
          status: 'failed',
          error: { code, officialAlternativeUrl: 'https://studio.youtube.com/' },
        }),
      );
    vi.stubGlobal('fetch', fetch);
    await expect(
      analyzerService.analyze(sourceUrl, true, new AbortController().signal),
    ).rejects.toMatchObject({ code });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('beta staged transfer reporting', () => {
  const media = () =>
    new Response(new Uint8Array([1, 2, 3, 4]), {
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4' },
    });
  it('reports actual bytes only after writes, and closes only at verified EOF', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(media()));
    const order: string[] = [];
    const writer = {
      write: vi.fn(async () => {
        order.push('write');
      }),
      close: vi.fn(async () => {
        order.push('close');
      }),
      abort: vi.fn(async () => {}),
    };
    await analyzerService.download(
      format as never,
      new AbortController().signal,
      writer,
      (received) => {
        order.push(`progress:${received}`);
      },
    );
    expect(order).toEqual(['progress:0', 'write', 'progress:4', 'close']);
    expect(writer.abort).not.toHaveBeenCalled();
  });
  it.each(['write', 'close'] as const)(
    'distinguishes local %s failures from network errors',
    async (operation) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(media()));
      const writer = {
        write: vi.fn(async () => {}),
        close: vi.fn(async () => {}),
        abort: vi.fn(async () => {}),
      };
      writer[operation].mockRejectedValueOnce(new Error('Disk error'));
      await expect(
        analyzerService.download(format as never, new AbortController().signal, writer),
      ).rejects.toMatchObject({ code: 'save_failed' });
      expect(writer.abort).toHaveBeenCalledOnce();
    },
  );
});
