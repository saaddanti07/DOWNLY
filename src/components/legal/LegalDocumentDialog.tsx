import { Info, Mail } from 'lucide-react';

import { Dialog } from '@/components/ui/Dialog';
import type { LegalDocumentId } from '@/config/content';
import { site } from '@/config/site';
import { useTranslation } from '@/i18n/useTranslation';

interface LegalDocumentDialogProps {
  /** Document to show, or `null` when the dialog is closed. */
  documentId: LegalDocumentId | null;
  onClose: () => void;
}

/** Renders About, Contact, Privacy Policy, Terms of Service or Copyright. */
export function LegalDocumentDialog({ documentId, onClose }: LegalDocumentDialogProps) {
  const { t, dictionary } = useTranslation();

  if (!documentId) {
    return null;
  }

  const legalDocument = dictionary.legal[documentId];
  const updated = documentId === 'privacy' ? dictionary.legal.privacy.updated : null;

  return (
    <Dialog open onClose={onClose} title={legalDocument.title} closeLabel={t('legal.close')}>
      <div className="space-y-6">
        <p className="flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3.5 py-3 text-xs leading-relaxed text-amber-200/90">
          <Info className="mt-px size-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{t('legal.notice')}</span>
        </p>

        {updated && <p className="text-xs text-slate-500">{updated}</p>}

        {legalDocument.sections.map((section) => (
          <section key={section.heading}>
            <h3 className="font-display text-sm font-semibold text-white sm:text-base">
              {section.heading}
            </h3>
            <div className="mt-2 space-y-2">
              {section.body.map((paragraph, index) => (
                <p key={index} className="text-sm leading-relaxed text-slate-300">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}

        {documentId === 'contact' && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Mail className="size-3.5" aria-hidden="true" />
              {t('legal.contactEmailLabel')}
            </p>
            <p dir="ltr" className="mt-1.5 text-start font-mono text-sm text-white">
              {site.contactEmail}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              {t('legal.contactPlaceholderNote')}
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
