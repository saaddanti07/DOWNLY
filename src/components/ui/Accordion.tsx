import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/cn';

export interface AccordionItem {
  id: string;
  question: string;
  answer: string;
}

interface AccordionProps {
  items: readonly AccordionItem[];
  /** Item open on first render; pass `null` to start fully collapsed. */
  defaultOpenId?: string | null;
}

/** Expandable list of questions. One item is open at a time. */
export function Accordion({ items, defaultOpenId = null }: AccordionProps) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);

  return (
    <div className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
      {items.map((item) => {
        const isOpen = openId === item.id;
        const buttonId = `accordion-button-${item.id}`;
        const panelId = `accordion-panel-${item.id}`;

        return (
          <div key={item.id} className={cn('transition-colors', isOpen && 'bg-white/[0.025]')}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => {
                  setOpenId(isOpen ? null : item.id);
                }}
                className="group flex w-full items-center justify-between gap-4 px-5 py-5 text-start sm:px-7"
              >
                <span className="font-display text-base font-medium text-slate-100 transition-colors group-hover:text-white sm:text-lg">
                  {item.question}
                </span>
                <span
                  className={cn(
                    'group-hover:border-brand-400/50 group-hover:text-brand-300 grid size-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-slate-400 transition-all duration-300',
                    isOpen && 'border-brand-400/40 bg-brand-500/12 text-brand-300 rotate-180',
                  )}
                >
                  <ChevronDown className="size-4" aria-hidden="true" />
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className={cn(
                'grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out',
                isOpen
                  ? 'visible grid-rows-[1fr] opacity-100'
                  : 'invisible grid-rows-[0fr] opacity-0',
              )}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-5 text-sm leading-relaxed text-slate-400 sm:px-7 sm:text-base">
                  {item.answer}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
