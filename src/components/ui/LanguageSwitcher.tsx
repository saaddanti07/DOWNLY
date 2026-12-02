import { Check, ChevronDown, Globe } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { useTranslation } from '@/i18n/useTranslation';
import { LOCALES, localeMeta, type Locale } from '@/i18n/locales';
import { cn } from '@/lib/cn';

interface LanguageSwitcherProps {
  className?: string;
  /**
   * `dropdown` for the header; `segmented` for the mobile menu, where a
   * dropdown would be clipped by the menu panel.
   */
  variant?: 'dropdown' | 'segmented';
  /** Called after a language is chosen — used to close the mobile menu. */
  onSelect?: () => void;
}

/** Switches between English (LTR) and Arabic (RTL). */
export function LanguageSwitcher({
  className,
  variant = 'dropdown',
  onSelect,
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Partial<Record<Locale, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const select = (next: Locale) => {
    setLocale(next);
    if (variant === 'dropdown') {
      close(true);
    }
    onSelect?.();
  };

  const focusOption = (code: Locale) => {
    requestAnimationFrame(() => {
      optionRefs.current[code]?.focus();
    });
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      focusOption(locale);
    }
  };

  const handleOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const focusByIndex = (nextIndex: number) => {
      event.preventDefault();
      const next = LOCALES[(nextIndex + LOCALES.length) % LOCALES.length];
      if (next) {
        optionRefs.current[next]?.focus();
      }
    };

    switch (event.key) {
      case 'ArrowDown':
        focusByIndex(index + 1);
        break;
      case 'ArrowUp':
        focusByIndex(index - 1);
        break;
      case 'Home':
        focusByIndex(0);
        break;
      case 'End':
        focusByIndex(LOCALES.length - 1);
        break;
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
    }
  };

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label={t('language.label')}
        className={cn(
          'inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1',
          className,
        )}
      >
        {LOCALES.map((code) => {
          const active = code === locale;

          return (
            <button
              key={code}
              type="button"
              aria-pressed={active}
              lang={localeMeta[code].htmlLang}
              dir={localeMeta[code].dir}
              onClick={() => {
                select(code);
              }}
              className={cn(
                'h-8 rounded-lg px-3 text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-500/20 text-white shadow-[inset_0_0_0_1px_rgba(167,139,250,0.4)]'
                  : 'text-slate-400 hover:text-white',
              )}
            >
              {localeMeta[code].label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t('language.change')}
        onClick={() => {
          setOpen((current) => !current);
        }}
        onKeyDown={handleTriggerKeyDown}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
      >
        <Globe className="size-4 text-slate-400" aria-hidden="true" />
        <span>{localeMeta[locale].shortLabel}</span>
        <ChevronDown
          className={cn(
            'size-3.5 text-slate-500 transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('language.label')}
          className="animate-fade-in bg-ink-800/95 shadow-panel absolute end-0 z-50 mt-2 w-44 overflow-hidden rounded-xl border border-white/10 p-1 backdrop-blur-xl"
        >
          {LOCALES.map((code, index) => {
            const active = code === locale;

            return (
              <button
                key={code}
                ref={(node) => {
                  optionRefs.current[code] = node;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                lang={localeMeta[code].htmlLang}
                dir={localeMeta[code].dir}
                onClick={() => {
                  select(code);
                }}
                onKeyDown={(event) => {
                  handleOptionKeyDown(event, index);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-brand-500/15 text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
                )}
              >
                <span>{localeMeta[code].label}</span>
                {active && <Check className="text-brand-300 size-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
