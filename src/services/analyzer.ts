import { PLATFORM_IDS, type PlatformId } from '@/config/platforms';

export const API_ERROR_CODES = [
  'authorization_expired',
  'download_cancelled',
  'server_error',
  'unsupported_url',
  'integration_unavailable',
  'operation_not_supported',
  'permission_required',
  'content_unavailable',
  'invalid_url',
  'unsupported_platform',
  'unsafe_url',
  'restricted_content',
  'unauthorized_download',
  'no_formats',
  'file_too_large',
  'processing_failed',
  'processing_timeout',
  'temporary_error',
  'rate_limited',
  'server_busy',
  'job_not_found',
  'job_not_ready',
  'format_not_found',
  'source_expired',
  'invalid_request',
  'network_error',
  'download_in_progress',
  'save_failed',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export class AnalyzerApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly retryAfter?: number,
  ) {
    super(code);
    this.name = 'AnalyzerApiError';
  }
}

export interface VideoFormat {
  id: string;
  label: string;
  container: 'mp4' | 'webm' | 'mov';
  quality: string | null;
  sizeBytes: number;
  /** Same-origin backend route, not an unverified extractor/CDN URL. */
  url: string;
}

export interface AnalyzedVideo {
  jobId: string;
  platform: PlatformId;
  sourceUrl: string;
  title: string;
  durationSeconds: number;
  expiresInSeconds: number;
  formats: VideoFormat[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AnalyzerApiError('temporary_error');
  }
  return value as Record<string, unknown>;
}

function errorCode(value: unknown): ApiErrorCode {
  return API_ERROR_CODES.includes(value as ApiErrorCode)
    ? (value as ApiErrorCode)
    : 'temporary_error';
}

async function request(
  path: string,
  signal: AbortSignal,
  body?: unknown,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AnalyzerApiError('network_error');
  }
  let data: Record<string, unknown>;
  try {
    data = record(await response.json());
  } catch {
    throw new AnalyzerApiError('temporary_error');
  }
  if (!response.ok) {
    const error = record(data.error);
    const retryAfter = Number(response.headers.get('Retry-After'));
    throw new AnalyzerApiError(errorCode(error.code), retryAfter > 0 ? retryAfter : undefined);
  }
  return data;
}

export function parseFormats(value: unknown, jobId: string): VideoFormat[] {
  if (!Array.isArray(value) || !value.length || value.length > 20)
    throw new AnalyzerApiError('no_formats');
  const ids = new Set<string>();
  return value.map((item: unknown) => {
    const fmt = record(item);
    if (
      typeof fmt.id !== 'string' ||
      !/^\d{1,2}$/.test(fmt.id) ||
      typeof fmt.label !== 'string' ||
      !fmt.label.trim() ||
      fmt.label.length > 100 ||
      ids.has(String(fmt.id)) ||
      !['mp4', 'webm', 'mov'].includes(String(fmt.container)) ||
      (fmt.quality !== null && (typeof fmt.quality !== 'string' || fmt.quality.length > 40)) ||
      !Number.isSafeInteger(fmt.sizeBytes) ||
      (fmt.sizeBytes as number) <= 0 ||
      (fmt.sizeBytes as number) > 1024 ** 3 ||
      fmt.url !== `/api/download/${jobId}/${fmt.id}`
    ) {
      throw new AnalyzerApiError('temporary_error');
    }
    ids.add(fmt.id as string);
    return {
      id: fmt.id,
      label: fmt.label,
      container: fmt.container,
      quality: fmt.quality,
      sizeBytes: fmt.sizeBytes,
      url: fmt.url,
    } as VideoFormat;
  });
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export const analyzerService = {
  async analyze(
    url: string,
    authorized: boolean,
    externalSignal: AbortSignal,
  ): Promise<AnalyzedVideo> {
    // A real deadline, not an artificial loading delay. Poll only actual queued jobs.
    const signal = AbortSignal.any([externalSignal, AbortSignal.timeout(135_000)]);
    const canonical = new URL(url);
    canonical.hash = '';
    canonical.hostname = canonical.hostname.replace(/\.$/, '');
    url = canonical.href;
    try {
      const started = await request('/api/analyze', signal, { url, authorized });
      const jobId = started.jobId;
      if (typeof jobId !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(jobId))
        throw new AnalyzerApiError('temporary_error');
      for (;;) {
        signal.throwIfAborted();
        const job = await request(`/api/jobs/${jobId}`, signal);
        if (job.jobId !== jobId) throw new AnalyzerApiError('temporary_error');
        if (job.status === 'failed') throw new AnalyzerApiError(errorCode(record(job.error).code));
        if (job.status === 'succeeded') {
          const result = record(job.result);
          if (
            !PLATFORM_IDS.includes(result.platform as PlatformId) ||
            result.sourceUrl !== url ||
            typeof result.title !== 'string' ||
            typeof result.durationSeconds !== 'number' ||
            !Number.isFinite(result.durationSeconds) ||
            result.durationSeconds <= 0
          ) {
            throw new AnalyzerApiError('temporary_error');
          }
          const options = await request(`/api/download-options?job_id=${jobId}`, signal);
          if (
            options.jobId !== jobId ||
            !Number.isSafeInteger(options.expiresInSeconds) ||
            (options.expiresInSeconds as number) > 1800 ||
            typeof options.expiresInSeconds !== 'number' ||
            options.expiresInSeconds <= 0
          ) {
            throw new AnalyzerApiError('job_not_found');
          }
          return {
            jobId,
            platform: result.platform as PlatformId,
            sourceUrl: result.sourceUrl,
            title: result.title,
            durationSeconds: result.durationSeconds,
            expiresInSeconds: options.expiresInSeconds,
            formats: parseFormats(options.formats, jobId),
          };
        }
        if (job.status !== 'queued' && job.status !== 'processing')
          throw new AnalyzerApiError('temporary_error');
        await pause(1000, signal);
      }
    } catch (error) {
      if (externalSignal.aborted) throw error;
      if (signal.aborted) throw new AnalyzerApiError('processing_timeout');
      throw error;
    }
  },

  async download(
    format: VideoFormat,
    signal: AbortSignal,
    writer: DownloadWriter,
    onProgress?: (received: number, total: number) => void,
  ): Promise<void> {
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(610_000)]);
    try {
      const response = await fetch(downloadUrl(format), {
        signal: deadline,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) {
        const data = record(await response.json());
        throw new AnalyzerApiError(errorCode(record(data.error).code));
      }
      const length = response.headers.get('Content-Length') ?? '';
      const expected = Number(length);
      if (
        !/^[0-9]{1,12}$/.test(length) ||
        expected <= 0 ||
        expected > 1024 ** 3 ||
        !response.body ||
        !/^(video\/(mp4|webm|quicktime)|application\/octet-stream)(;|$)/.test(
          response.headers.get('Content-Type') ?? '',
        )
      ) {
        await response.body?.cancel();
        throw new AnalyzerApiError('source_expired');
      }
      reader = response.body.getReader();
      let received = 0;
      let written = 0;
      onProgress?.(0, expected);
      for (;;) {
        deadline.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > expected) throw new AnalyzerApiError('source_expired');
        // Backpressure all the way to the staged file; never concatenate a video/blob.
        for (let offset = 0; offset < value.length; offset += 65536) {
          const chunk = value.subarray(offset, offset + 65536);
          deadline.throwIfAborted();
          try {
            await writer.write(chunk);
          } catch {
            throw new AnalyzerApiError('save_failed');
          }
          deadline.throwIfAborted();
          written += chunk.byteLength;
          onProgress?.(written, expected);
        }
      }
      deadline.throwIfAborted();
      if (received !== expected) throw new AnalyzerApiError('source_expired');
      try {
        await writer.close();
      } catch {
        throw new AnalyzerApiError('save_failed');
      }
    } catch (error) {
      await writer.abort(error).catch(() => undefined);
      if (signal.aborted) throw error;
      if (deadline.aborted) throw new AnalyzerApiError('processing_timeout');
      if (error instanceof AnalyzerApiError) throw error;
      throw new AnalyzerApiError('network_error');
    } finally {
      await reader?.cancel().catch(() => undefined);
      reader?.releaseLock();
    }
  },
};

export interface DownloadWriter {
  write(chunk: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(reason?: unknown): Promise<void>;
}

export function downloadUrl(format: VideoFormat): string {
  const match = /^\/api\/download\/([A-Za-z0-9_-]{43})\/(\d{1,2})$/.exec(format.url);
  if (!match || match[2] !== format.id) throw new AnalyzerApiError('format_not_found');
  parseFormats([format], match[1]!);
  return format.url;
}

/** Mobile/non-picker fallback: let the browser's download manager stream to disk.
 * A handoff is NOT a completion notification. Only the server sends an attachment
 * header on a valid media response; JSON errors can open separately, not as a video.
 */
export function openNativeDownload(format: VideoFormat): void {
  const anchor = document.createElement('a');
  anchor.href = downloadUrl(format);
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.referrerPolicy = 'no-referrer';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
