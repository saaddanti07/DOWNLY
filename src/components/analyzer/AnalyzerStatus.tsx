import {
  CircleExclamationPoint,
  ClipboardPaste,
  Link,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';

import { DownloadOptions } from './DownloadOptions';
import type { AnalyzedVideo } from '@/services/analyzer';
import type { Platform } from '@/config/platforms';
import type { AnalyzerPanel } from '@/hooks/useUrlAnalyzer';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/cn';

type StatusView = AnalyzerPanel | 'notice';

const panelTone: Record<StatusView, string> = {
  empty: 'border-white/[0.06] bg-ink-950/45',
  checking: 'border-brand-400/20 bg-brand-500/[0.05]',
  error: 'border-rose-500/25 bg-rose-500/[0.07]',
  result:
    'border-brand-400/25 bg-gradient-to-br from-brand-500/[0.1] via-electric-500/[0.05] to-transparent',
  notice: 'border-amber-400/25 bg-amber-500/[0.07]',
};

const iconTile = 'grid size-10 shrink-0 place-items-center rounded-xl border transition-colors';

interface AnalyzerStatusProps {
  /** Referenced by the input's `aria-describedby`. */
  id: string;
  panel: AnalyzerPanel;
  /** Message for the error panel. */
  errorMessage: string | null;
  /** The link behind the result panel. */
  submitted: { url: string; platform: Platform } | null;
  /** Set when the browser refused clipboard access. */
  clipboardBlocked: boolean;
  result: AnalyzedVideo | null;
  officialAlternative?: { url: string; explanation: string };
}

/**
 * Status panel under the URL field.
 * Covers the empty, loading, validation-error, notice and result states.
 */
export function AnalyzerStatus({
  id,
  panel,
  errorMessage,
  submitted,
  clipboardBlocked,
  result,
  officialAlternative,
}: AnalyzerStatusProps) {
  const { t } = useTranslation();
  const view: StatusView = panel === 'empty' && clipboardBlocked ? 'notice' : panel;

  // Suggest the paste gesture that matches the device.
  const isTouchDevice =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const isAppleDevice =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
  const noticeDescription = isTouchDevice
    ? t('analyzer.notice.descriptionTouch')
    : t('analyzer.notice.descriptionDesktop', { shortcut: isAppleDevice ? '⌘V' : 'Ctrl+V' });

  return (
    <div
      id={id}
      aria-live="polite"
      className={cn(
        'mt-4 rounded-2xl border p-4 transition-colors duration-300 sm:p-5',
        panelTone[view],
      )}
    >
      {view === 'empty' && (
        <div className="flex items-start gap-3">
          <span className={cn(iconTile, 'border-white/10 bg-white/[0.03] text-slate-400')}>
            <Link className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-200">{t('analyzer.empty.title')}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-pretty text-slate-400">
              {t('analyzer.empty.description')}
            </p>
          </div>
        </div>
      )}

      {view === 'checking' && (
        <div className="flex items-start gap-3" role="status">
          <span className={cn(iconTile, 'border-brand-400/30 bg-brand-500/12 text-brand-300')}>
            <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white">{t('analyzer.checking.title')}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-pretty text-slate-400">
              {t('analyzer.checking.description')}
            </p>
            <div className="mt-3 space-y-2" aria-hidden="true">
              <div className="h-2.5 w-3/4 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="animate-shimmer h-full w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              </div>
              <div className="h-2.5 w-1/2 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="animate-shimmer h-full w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              </div>
            </div>
          </div>
        </div>
      )}

      {view === 'error' && (
        <div className="flex items-start gap-3" role="alert">
          <span className={cn(iconTile, 'border-rose-400/30 bg-rose-500/12 text-rose-300')}>
            <CircleExclamationPoint className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">{t('analyzer.error.title')}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-pretty text-rose-200/90">
              {errorMessage}
            </p>
            {officialAlternative && (
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {officialAlternative.explanation}{' '}
                <a
                  href={officialAlternative.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-300 underline underline-offset-4"
                >
                  {t('analyzer.officialAlternative')}
                </a>
              </p>
            )}
          </div>
        </div>
      )}

      {view === 'notice' && (
        <div className="flex items-start gap-3" role="status">
          <span className={cn(iconTile, 'border-amber-400/30 bg-amber-500/12 text-amber-300')}>
            <ClipboardPaste className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">{t('analyzer.notice.title')}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-pretty text-slate-300">
              {noticeDescription}
            </p>
          </div>
        </div>
      )}

      {view === 'result' && submitted && result && (
        <div className="flex items-start gap-3.5">
          <span className={cn(iconTile, 'border-brand-400/30 bg-brand-500/12 text-brand-300')}>
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <DownloadOptions key={result.jobId} video={result} />
        </div>
      )}
    </div>
  );
}
