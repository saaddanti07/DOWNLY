import { PLATFORM_IDS, type PlatformId } from '@/config/platforms';

export const API_ERROR_CODES = [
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
  return value.map((item: unknown) => {
    const fmt = record(item);
    if (
      typeof fmt.id !== 'string' ||
      !/^\d{1,2}$/.test(fmt.id) ||
      typeof fmt.label !== 'string' ||
      fmt.label.length > 100 ||
      !['mp4', 'webm', 'mov'].includes(String(fmt.container)) ||
      (fmt.quality !== null && typeof fmt.quality !== 'string') ||
      !Number.isSafeInteger(fmt.sizeBytes) ||
      (fmt.sizeBytes as number) <= 0 ||
      fmt.url !== `/api/download/${jobId}/${fmt.id}`
    ) {
      throw new AnalyzerApiError('temporary_error');
    }
    return fmt as unknown as VideoFormat;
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

  async download(format: VideoFormat, signal: AbortSignal): Promise<Blob> {
    if (!/^\/api\/download\/[A-Za-z0-9_-]{43}\/\d{1,2}$/.test(format.url)) {
      throw new AnalyzerApiError('format_not_found');
    }
    let response: Response;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(610_000)]);
    try {
      response = await fetch(format.url, {
        signal: deadline,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) {
        const data = record(await response.json());
        throw new AnalyzerApiError(errorCode(record(data.error).code));
      }
      if (
        !/^(video\/(mp4|webm|quicktime)|application\/octet-stream)(;|$)/.test(
          response.headers.get('Content-Type') ?? '',
        )
      ) {
        throw new AnalyzerApiError('source_expired');
      }
      const blob = await response.blob();
      const expected = Number(response.headers.get('Content-Length'));
      if (blob.size <= 0 || (expected > 0 && blob.size !== expected))
        throw new AnalyzerApiError('source_expired');
      return blob;
    } catch (error) {
      if (signal.aborted) throw error;
      if (deadline.aborted) throw new AnalyzerApiError('processing_timeout');
      if (error instanceof AnalyzerApiError) throw error;
      throw new AnalyzerApiError('network_error');
    }
  },
};
