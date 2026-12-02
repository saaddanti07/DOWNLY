import { Download, CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { formatFileSize } from '@/lib/fileSize';

import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/useTranslation';
import {
  AnalyzerApiError,
  analyzerService,
  openNativeDownload,
  type DownloadWriter,
  type AnalyzedVideo,
  type ApiErrorCode,
  type VideoFormat,
} from '@/services/analyzer';

/** Only rendered for a completed backend job. No demo formats or fabricated links. */
export function DownloadOptions({ video }: { video: AnalyzedVideo }) {
  const { t, locale } = useTranslation();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [handedOff, setHandedOff] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [expired, setExpired] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setExpired(true);
    }, video.expiresInSeconds * 1000);
    return () => {
      clearTimeout(timer);
      controllerRef.current?.abort();
    };
  }, [video]);

  const download = async (format: VideoFormat) => {
    if (expired || !video.formats.includes(format) || controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setPendingId(format.id);
    setError(null);
    setSavedId(null);
    setHandedOff(false);
    setProgress(null);
    try {
      const picker = (
        window as Window & {
          showSaveFilePicker?: (options: {
            suggestedName: string;
          }) => Promise<{ createWritable(): Promise<DownloadWriter> }>;
        }
      ).showSaveFilePicker;
      if (!picker) {
        openNativeDownload(format);
        setHandedOff(true);
        return; // Browser owns this transfer; never mark it saved/completed here.
      }
      const handle = await picker.call(window, {
        suggestedName: `downly-${format.id}.${format.container}`,
      });
      const writable = await handle.createWritable();
      if (controller.signal.aborted) {
        await writable.abort();
        return;
      }
      await analyzerService.download(format, controller.signal, writable, (received, total) => {
        if (!controller.signal.aborted) setProgress(Math.floor((received / total) * 100));
      });
      if (controller.signal.aborted) return;
      setSavedId(format.id);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        if (!controller.signal.aborted) setError('download_cancelled');
        return;
      }
      if (!controller.signal.aborted)
        setError(error instanceof AnalyzerApiError ? error.code : 'save_failed');
    } finally {
      if (controllerRef.current === controller) {
        setPendingId(null);
        setProgress(null);
        controllerRef.current = null;
      }
    }
  };

  return (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-white sm:text-base">{t('analyzer.ready.title')}</p>
      <p className="mt-1 text-sm break-words text-slate-200">{video.title}</p>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        {t('analyzer.ready.description')}
      </p>
      <ul className="mt-4 space-y-2" aria-label={t('analyzer.ready.title')}>
        {video.formats.map((format) => (
          <li
            key={format.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">{format.label}</p>
              <p className="mt-1 text-xs text-slate-400">
                {formatFileSize(format.sizeBytes, locale, {
                  bytes: t('analyzer.ready.bytes'),
                  kibibytes: t('analyzer.ready.kibibytes'),
                  mebibytes: t('analyzer.ready.megabytes'),
                })}
              </p>
            </div>
            <Button
              size="sm"
              loading={pendingId === format.id}
              disabled={expired || (pendingId !== null && pendingId !== format.id)}
              iconStart={
                savedId === format.id ? (
                  <CircleCheck className="size-4" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )
              }
              onClick={() => {
                void download(format);
              }}
            >
              {pendingId === format.id
                ? t('analyzer.ready.downloading')
                : savedId === format.id
                  ? t('analyzer.ready.saved')
                  : t('analyzer.ready.download')}
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        {expired ? t('analyzer.apiErrors.job_not_found') : t('analyzer.ready.expiry')}
      </p>
      {pendingId && (
        <div className="mt-3 space-y-2">
          {progress !== null && (
            <p role="status" className="text-xs text-slate-300">
              {t('analyzer.ready.progress', { percent: progress })}
            </p>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setError('download_cancelled');
              setSavedId(null);
              controllerRef.current?.abort();
            }}
          >
            {t('analyzer.ready.cancel')}
          </Button>
        </div>
      )}
      {handedOff && (
        <p role="status" className="mt-3 text-xs leading-relaxed text-slate-400">
          {t('analyzer.ready.browserManaged')}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {t(`analyzer.apiErrors.${error}`)}
        </p>
      )}
    </div>
  );
}
