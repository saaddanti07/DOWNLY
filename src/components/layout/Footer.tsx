import { Sparkles } from 'lucide-react';
import { useCallback, useState } from 'react';

import { Logo } from '@/components/brand/Logo';
import { Container } from '@/components/layout/Container';
import { LegalDocumentDialog } from '@/components/legal/LegalDocumentDialog';
import { Badge } from '@/components/ui/Badge';
import type { LegalDocumentId } from '@/config/content';
import { sectionIds, site } from '@/config/site';
import { useTranslation } from '@/i18n/useTranslation';

const LEGAL_LINKS = [
  { id: 'about', labelKey: 'footer.about' },
  { id: 'contact', labelKey: 'footer.contact' },
  { id: 'privacy', labelKey: 'footer.privacy' },
  { id: 'terms', labelKey: 'footer.terms' },
  { id: 'copyright', labelKey: 'footer.copyright' },
] as const;

const EXPLORE_LINKS = [
  { id: sectionIds.home, labelKey: 'nav.home' },
  { id: sectionIds.howItWorks, labelKey: 'nav.howItWorks' },
  { id: sectionIds.faq, labelKey: 'nav.faq' },
] as const;

const linkClass =
  'text-sm text-slate-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-400 rounded-md';

export function Footer() {
  const { t } = useTranslation();
  const [documentId, setDocumentId] = useState<LegalDocumentId | null>(null);

  const closeDocument = useCallback(() => {
    setDocumentId(null);
  }, []);

  return (
    <footer className="bg-ink-950/60 relative mt-4 border-t border-white/[0.08]">
      <Container className="py-12 sm:py-16">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6 lg:col-span-7">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              {t('footer.description')}
            </p>
            <div className="mt-5">
              <Badge tone="neutral" icon={<Sparkles className="size-3" aria-hidden="true" />}>
                {t('footer.phase')}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 md:col-span-6 lg:col-span-5">
            <div>
              <h2 className="heading-xs">{t('footer.explore')}</h2>
              <ul className="mt-4 space-y-2.5">
                {EXPLORE_LINKS.map((link) => (
                  <li key={link.id}>
                    <a href={`#${link.id}`} className={linkClass}>
                      {t(link.labelKey)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="heading-xs">{t('footer.company')}</h2>
              <ul className="mt-4 space-y-2.5">
                {LEGAL_LINKS.map((link) => (
                  <li key={link.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setDocumentId(link.id);
                      }}
                      className={linkClass}
                    >
                      {t(link.labelKey)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/[0.08] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            <bdi>
              © {site.copyrightYear} {site.name}.
            </bdi>{' '}
            {t('footer.rights')}
          </p>
          <p className="text-xs text-slate-500">{t('footer.trademarks')}</p>
        </div>
      </Container>

      <LegalDocumentDialog documentId={documentId} onClose={closeDocument} />
    </footer>
  );
}
