import { Menu, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Logo } from '@/components/brand/Logo';
import { Container } from '@/components/layout/Container';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { sectionIds, site } from '@/config/site';
import { useActiveSection } from '@/hooks/useActiveSection';
import { useScrolled } from '@/hooks/useScrolled';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/cn';

const NAV_ITEMS = [
  { id: sectionIds.home, labelKey: 'nav.home' },
  { id: sectionIds.howItWorks, labelKey: 'nav.howItWorks' },
  { id: sectionIds.faq, labelKey: 'nav.faq' },
] as const;

const NAV_SECTION_IDS: readonly string[] = NAV_ITEMS.map((item) => item.id);

const MOBILE_MENU_ID = 'mobile-menu';

export function Navbar() {
  const { t } = useTranslation();
  const scrolled = useScrolled();
  const activeId = useActiveSection(NAV_SECTION_IDS, sectionIds.home);
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
  }, []);

  // While the mobile menu is open: close it on Escape or when the viewport grows.
  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const media = window.matchMedia('(min-width: 768px)');

    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    media.addEventListener('change', handleMediaChange);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      media.removeEventListener('change', handleMediaChange);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const solid = scrolled || menuOpen;

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b transition-colors duration-300',
        solid
          ? 'bg-ink-950/80 border-white/[0.08] backdrop-blur-xl'
          : 'border-transparent bg-transparent',
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-4 sm:h-18">
        <a
          href={`#${sectionIds.home}`}
          aria-label={`${site.name} — ${t('nav.home')}`}
          className="focus-visible:ring-electric-400 rounded-xl focus-visible:ring-2 focus-visible:outline-none"
        >
          <Logo />
        </a>

        <nav aria-label={t('nav.primaryLabel')} className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activeId === item.id;

            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={active ? 'location' : undefined}
                className={cn(
                  'relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
                  active ? 'text-white' : 'text-slate-400 hover:text-white',
                )}
              >
                {t(item.labelKey)}
                <span
                  aria-hidden="true"
                  className={cn(
                    'from-brand-500 to-electric-400 absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gradient-to-r transition-opacity duration-300',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden md:block">
          <LanguageSwitcher />
        </div>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls={MOBILE_MENU_ID}
          aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          onClick={() => {
            setMenuOpen((open) => !open);
          }}
          className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-white md:hidden"
        >
          {menuOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </button>
      </Container>

      {/* Mobile navigation panel */}
      <div
        id={MOBILE_MENU_ID}
        className={cn(
          'grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out md:hidden',
          menuOpen ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <Container className="border-t border-white/[0.08] py-4">
            <nav aria-label={t('nav.menuLabel')} className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = activeId === item.id;

                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    aria-current={active ? 'location' : undefined}
                    onClick={closeMenu}
                    className={cn(
                      'flex h-12 items-center rounded-xl px-3 text-base font-medium transition-colors',
                      active
                        ? 'bg-white/[0.06] text-white'
                        : 'text-slate-300 hover:bg-white/[0.04] hover:text-white',
                    )}
                  >
                    {t(item.labelKey)}
                  </a>
                );
              })}
            </nav>

            <div className="mt-3 flex items-center justify-between gap-4 border-t border-white/[0.08] pt-4">
              <span className="text-sm text-slate-400">{t('language.label')}</span>
              <LanguageSwitcher variant="segmented" onSelect={closeMenu} />
            </div>
          </Container>
        </div>
      </div>
    </header>
  );
}
