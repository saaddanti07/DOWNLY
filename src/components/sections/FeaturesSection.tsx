import { MousePointerClick, Smartphone, UserRoundX, Zap, type LucideIcon } from 'lucide-react';

import { Container } from '@/components/layout/Container';
import { Section } from '@/components/layout/Section';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { FEATURE_IDS, type FeatureId } from '@/config/content';
import { useTranslation } from '@/i18n/useTranslation';

const FEATURE_ICONS: Record<FeatureId, LucideIcon> = {
  simple: MousePointerClick,
  mobile: Smartphone,
  fast: Zap,
  noAccount: UserRoundX,
};

export function FeaturesSection() {
  const { t } = useTranslation();

  return (
    <Section id="features" divider>
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow={t('features.eyebrow')}
            title={t('features.title')}
            description={t('features.description')}
          />
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4 lg:gap-6">
          {FEATURE_IDS.map((id, index) => {
            const Icon = FEATURE_ICONS[id];

            return (
              <Reveal key={id} delay={index * 80} className="h-full">
                <SpotlightCard className="h-full">
                  <div className="flex h-full flex-col p-6">
                    <span className="border-brand-400/25 from-brand-500/25 to-electric-500/15 text-brand-300 relative grid size-12 place-items-center rounded-2xl border bg-gradient-to-br transition-transform duration-300 group-hover:scale-105">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display mt-5 text-lg font-semibold text-white">
                      {t(`features.items.${id}.title`)}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">
                      {t(`features.items.${id}.description`)}
                    </p>
                  </div>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}
