import { StepIllustration } from '@/components/illustrations/StepIllustration';
import { Container } from '@/components/layout/Container';
import { Section } from '@/components/layout/Section';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { STEP_IDS } from '@/config/content';
import { sectionIds } from '@/config/site';
import { useTranslation } from '@/i18n/useTranslation';

export function HowItWorksSection() {
  const { t } = useTranslation();

  return (
    <Section id={sectionIds.howItWorks} divider>
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow={t('howItWorks.eyebrow')}
            title={t('howItWorks.title')}
            description={t('howItWorks.description')}
          />
        </Reveal>

        <div className="relative mt-12 lg:mt-16">
          <ol className="grid gap-10 lg:grid-cols-3 lg:gap-10">
            {STEP_IDS.map((id, index) => (
              <li key={id}>
                <Reveal delay={index * 100}>
                  <div className="flex flex-col items-center text-center">
                    <div className="relative w-full max-w-[18rem]">
                      <StepIllustration step={id} />
                      <span className="bg-ink-900 font-display shadow-glow-sm absolute start-0 top-0 grid size-10 -translate-y-1/2 place-items-center rounded-xl border border-white/15 text-sm font-bold text-white">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="font-display mt-6 text-xl font-semibold text-balance text-white">
                      {t(`howItWorks.steps.${id}.title`)}
                    </h3>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400 sm:text-base">
                      {t(`howItWorks.steps.${id}.description`)}
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </Section>
  );
}
