import { Background } from '@/components/layout/Background';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { FaqSection } from '@/components/sections/FaqSection';
import { FeaturesSection } from '@/components/sections/FeaturesSection';
import { HeroSection } from '@/components/sections/HeroSection';
import { HowItWorksSection } from '@/components/sections/HowItWorksSection';
import { PlatformsSection } from '@/components/sections/PlatformsSection';
import { I18nProvider } from '@/i18n/I18nProvider';
import { useTranslation } from '@/i18n/useTranslation';

const MAIN_CONTENT_ID = 'main-content';

function SkipLink() {
  const { t } = useTranslation();

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="focus:text-ink-950 sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:shadow-lg"
    >
      {t('skipToContent')}
    </a>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <div className="relative flex min-h-dvh flex-col">
        <Background />
        <SkipLink />
        <Navbar />
        <main id={MAIN_CONTENT_ID} className="flex-1">
          <HeroSection />
          <PlatformsSection />
          <HowItWorksSection />
          <FeaturesSection />
          <FaqSection />
        </main>
        <Footer />
      </div>
    </I18nProvider>
  );
}
