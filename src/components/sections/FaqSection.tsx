import { Container } from '@/components/layout/Container';
import { Section } from '@/components/layout/Section';
import { Accordion, type AccordionItem } from '@/components/ui/Accordion';
import { Reveal } from '@/components/ui/Reveal';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FAQ_IDS } from '@/config/content';
import { sectionIds } from '@/config/site';
import { useTranslation } from '@/i18n/useTranslation';

export function FaqSection() {
  const { t, dictionary } = useTranslation();

  const items: AccordionItem[] = FAQ_IDS.map((id) => ({
    id,
    question: dictionary.faq.items[id].question,
    answer: dictionary.faq.items[id].answer,
  }));

  return (
    <Section id={sectionIds.faq} divider>
      <Container className="max-w-3xl">
        <Reveal>
          <SectionHeading
            eyebrow={t('faq.eyebrow')}
            title={t('faq.title')}
            description={t('faq.description')}
          />
        </Reveal>

        <Reveal delay={100} className="mt-10 lg:mt-12">
          <Accordion items={items} defaultOpenId={FAQ_IDS[0]} />
        </Reveal>
      </Container>
    </Section>
  );
}
