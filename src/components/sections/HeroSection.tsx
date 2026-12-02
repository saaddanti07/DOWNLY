import { Check, ShieldCheck } from 'lucide-react';

import { UrlAnalyzer } from '@/components/analyzer/UrlAnalyzer';
import { Container } from '@/components/layout/Container';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/Badge';
import { Reveal } from '@/components/ui/Reveal';
import { sectionIds } from '@/config/site';
import { useTranslation } from '@/i18n/useTranslation';

export function HeroSection() {
  const { t } = useTranslation();

  const trustItems = [t('hero.trust.noAccount'), t('hero.trust.mobile'), t('hero.trust.platforms')];

  return (
    <Section id={sectionIds.home} className="pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24">
      <Container>
        <div className="mx-auto max-w-3xl text-center">
          <Reveal>
            <Badge icon={<ShieldCheck className="size-3.5" aria-hidden="true" />}>
              {t('hero.badge')}
            </Badge>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight text-balance text-white sm:text-5xl lg:text-6xl xl:text-[4.25rem] xl:leading-[1.06]">
              {t('hero.titleStart')} <span className="text-gradient">{t('hero.titleAccent')}</span>
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-pretty text-slate-300 sm:text-lg">
              {t('hero.subtitle')}
            </p>
          </Reveal>

          <Reveal delay={240} className="mt-8 sm:mt-10">
            <div className="relative">
              <div
                aria-hidden="true"
                className="from-brand-600/30 via-electric-600/25 to-brand-600/30 pointer-events-none absolute inset-x-0 -top-8 h-44 rounded-full bg-gradient-to-r blur-3xl sm:-inset-x-6"
              />
              <div className="glass-panel shadow-panel relative rounded-3xl p-4 text-start sm:p-6">
                <UrlAnalyzer />
              </div>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-400">
              {trustItems.map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <Check className="text-brand-400 size-4" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </Container>
    </Section>
  );
}
