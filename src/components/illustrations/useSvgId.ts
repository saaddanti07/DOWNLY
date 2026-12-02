import { useId } from 'react';

/** Stable, CSS-safe id for SVG gradient references. */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}
