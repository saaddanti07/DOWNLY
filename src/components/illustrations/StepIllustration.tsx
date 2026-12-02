import type { StepId } from '@/config/content';

import { CopyLinkIllustration } from './CopyLinkIllustration';
import { DownloadIllustration } from './DownloadIllustration';
import { PasteAnalyzeIllustration } from './PasteAnalyzeIllustration';

/** Illustration for each "How It Works" step. */
export function StepIllustration({ step }: { step: StepId }) {
  switch (step) {
    case 'copy':
      return <CopyLinkIllustration />;
    case 'analyze':
      return <PasteAnalyzeIllustration />;
    case 'download':
      return <DownloadIllustration />;
  }
}
