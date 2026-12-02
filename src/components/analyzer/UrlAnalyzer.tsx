import {
  CircleExclamationPoint,
  ArrowRight,
  CircleCheck,
  ClipboardPaste,
  Link,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import { AnalyzerStatus } from '@/components/analyzer/AnalyzerStatus';
import { PlatformIcon } from '@/components/brand/PlatformIcon';
import { Button } from '@/components/ui/Button';
import { useClipboard } from '@/hooks/useClipboard';
import { useUrlAnalyzer } from '@/hooks/useUrlAnalyzer';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/cn';
import { officialAlternatives } from '@/config/platforms';

const INPUT_ID = 'video-url';
const FEEDBACK_ID = 'video-url-feedback';

/** Existing URL form, now connected to real analysis jobs and bounded downloads. */
export function UrlAnalyzer() {
  const { t } = useTranslation();
  const analyzer = useUrlAnalyzer();
  const clipboard = useClipboard();
  const inputRef = useRef<HTMLInputElement>(null);
  const authorizationRef = useRef<HTMLInputElement>(null);
  const [shaking, setShaking] = useState(false);
  const [clipboardBlocked, setClipboardBlocked] = useState(false);

  const { value, validation, panel, issue, showError, isChecking, submitted, result, apiError } =
    analyzer;
  const isValid = validation.ok;

  const errorMessage = useMemo(() => {
    if (apiError) return t(`analyzer.apiErrors.${apiError}`);
    switch (issue) {
      case null:
        return null;
      case 'generic':
        return t('analyzer.issues.generic');
      case 'not_video': {
        const platform = validation.ok ? undefined : validation.platform;
        return platform
          ? t('analyzer.issues.not_video', { platform: t(`platforms.${platform.id}.name`) })
          : t('analyzer.issues.generic');
      }
      case 'empty':
      case 'malformed':
      case 'unsupported':
        return t(`analyzer.issues.${issue}`);
    }
  }, [issue, validation, apiError, t]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setClipboardBlocked(false);
    analyzer.setValue(event.target.value);
  };

  const handlePaste = async () => {
    const text = await clipboard.readText();

    if (text === null) {
      setClipboardBlocked(true);
    } else {
      setClipboardBlocked(false);
      analyzer.setValue(text);
    }

    inputRef.current?.focus();
  };

  const handleClear = () => {
    setClipboardBlocked(false);
    analyzer.reset();
    inputRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClipboardBlocked(false);

    const started = await analyzer.submit();

    if (!started) {
      // Restart the shake animation, then put the caret back in the field.
      setShaking(false);
      requestAnimationFrame(() => {
        setShaking(true);
      });
      if (validation.ok && !analyzer.authorized) authorizationRef.current?.focus();
      else inputRef.current?.focus();
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <label htmlFor={INPUT_ID} className="text-sm font-medium text-slate-300">
            {t('hero.inputLabel')}
          </label>
          {isValid && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
              <PlatformIcon platform={validation.platform.id} className="size-3.5" />
              {t('analyzer.detected', {
                platform: t(`platforms.${validation.platform.id}.name`),
              })}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          {/* Gradient border: neutral → brand (focus) → emerald (valid) / rose (invalid) */}
          <div
            className={cn('order-1 col-span-2 lg:col-span-1', shaking && 'animate-shake')}
            onAnimationEnd={() => {
              setShaking(false);
            }}
          >
            <div
              className={cn(
                'rounded-2xl bg-gradient-to-r p-px transition-all duration-300',
                !isValid && !showError && 'from-white/15 via-white/8 to-white/15',
                !isValid &&
                  !showError &&
                  'focus-within:from-brand-500 focus-within:via-brand-500 focus-within:to-electric-400 focus-within:shadow-[0_0_0_4px_rgba(99,102,241,0.18)]',
                isValid &&
                  'to-electric-400/70 from-emerald-400/70 via-emerald-400/35 focus-within:shadow-[0_0_0_4px_rgba(52,211,153,0.16)]',
                showError &&
                  'from-rose-500/75 via-rose-500/40 to-rose-500/75 focus-within:shadow-[0_0_0_4px_rgba(244,63,94,0.18)]',
              )}
            >
              {/* URLs always read left-to-right, in every language. */}
              <div
                dir="ltr"
                className="bg-ink-900 flex h-14 items-center gap-2 rounded-[15px] px-3 sm:h-16 sm:gap-3 sm:px-4"
              >
                <Link
                  className={cn(
                    'size-5 shrink-0 transition-colors',
                    showError ? 'text-rose-400' : isValid ? 'text-emerald-400' : 'text-slate-500',
                  )}
                  aria-hidden="true"
                />
                <input
                  id={INPUT_ID}
                  ref={inputRef}
                  type="url"
                  maxLength={4096}
                  inputMode="url"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  dir="ltr"
                  value={value}
                  onChange={handleChange}
                  onBlur={analyzer.touch}
                  placeholder={t('hero.placeholder')}
                  aria-invalid={showError || undefined}
                  aria-describedby={FEEDBACK_ID}
                  className="h-full min-w-0 flex-1 bg-transparent text-start text-base text-white placeholder:text-slate-500 focus:outline-none sm:text-lg"
                />

                {isValid && (
                  <CircleCheck className="size-5 shrink-0 text-emerald-400" aria-hidden="true" />
                )}
                {showError && (
                  <CircleExclamationPoint
                    className="size-5 shrink-0 text-rose-400"
                    aria-hidden="true"
                  />
                )}

                {value.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label={t('hero.clear')}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void handlePaste();
                  }}
                  className="hidden h-10 shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.1] hover:text-white lg:inline-flex"
                >
                  <ClipboardPaste className="text-brand-300 size-4" aria-hidden="true" />
                  {t('hero.paste')}
                </button>
              </div>
            </div>
          </div>

          {/* On narrow screens Paste sits beside the main action. */}
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              void handlePaste();
            }}
            iconStart={<ClipboardPaste className="text-brand-300 size-4" aria-hidden="true" />}
            className="order-2 w-full lg:hidden"
          >
            {t('hero.paste')}
          </Button>

          <Button
            type="submit"
            size="lg"
            loading={isChecking}
            iconEnd={<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />}
            className="order-3 w-full lg:order-2 lg:w-auto lg:min-w-44"
          >
            {t('hero.analyze')}
          </Button>
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-slate-300">
          <input
            type="checkbox"
            ref={authorizationRef}
            checked={analyzer.authorized}
            onChange={(event) => {
              analyzer.setAuthorized(event.target.checked);
            }}
            className="mt-0.5 size-4 shrink-0 accent-violet-500"
          />
          <span>{t('analyzer.authorization')}</span>
        </label>
      </form>

      <AnalyzerStatus
        id={FEEDBACK_ID}
        panel={panel}
        errorMessage={errorMessage}
        officialAlternative={
          apiError && validation.ok
            ? {
                url: officialAlternatives[validation.platform.id],
                explanation: t(`analyzer.officialAlternatives.${validation.platform.id}`),
              }
            : undefined
        }
        submitted={submitted}
        result={result}
        clipboardBlocked={clipboardBlocked}
      />
    </div>
  );
}
