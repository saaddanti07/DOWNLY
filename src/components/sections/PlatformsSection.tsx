import { Check } from 'lucide-react';

import { PlatformIcon } from '@/components/brand/PlatformIcon';
import { Container } from '@/components/layout/Container';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/Badge';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { platforms } from '@/config/platforms';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * The four supported platforms. These cards are informational only — they are
 * not links or buttons.
 */
export function PlatformsSection() {
  const { t } = useTranslation();

  return (
    <Section id="platforms" divider>
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow={t('platforms.eyebrow')}
            title={t('platforms.title')}
            description={t('platforms.description')}
          />
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4 lg:gap-6">
          {platforms.map((platform, index) => (
            <Reveal key={platform.id} delay={index * 80} className="h-full">
              <SpotlightCard className="h-full" spotlightColor={platform.accent.glow}>
                <div className="flex h-full flex-col p-6">
                  <div className="flex items-start justify-between gap-3">
                    <span className="relative grid size-14 place-items-center rounded-2xl border border-white/10">
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-2xl opacity-20"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${platform.accent.from}, ${platform.accent.to})`,
                        }}
                      />
                      <PlatformIcon
                        platform={platform.id}
                        className="relative size-7 text-white transition-transform duration-300 group-hover:scale-110"
                      />
                    </span>
                    <Badge tone="success" icon={<Check className="size-3" aria-hidden="true" />}>
                      {t('platforms.supported')}
                    </Badge>
                  </div>

                  <h3 className="font-display mt-5 text-xl font-semibold text-white">
                    {t(`platforms.${platform.id}.name`)}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    {t(`platforms.${platform.id}.description`)}
                  </p>

                  <p dir="ltr" className="mt-auto pt-5 text-start font-mono text-xs text-slate-500">
                    https://{platform.displayDomain}
                  </p>
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </Container>
    </Section>
  );
}
