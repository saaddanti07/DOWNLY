import { useEffect, useState } from 'react';

/**
 * Track which section is currently in view, for highlighting the nav.
 * `ids` must be a stable reference (define it at module level).
 */
export function useActiveSection(ids: readonly string[], fallbackId: string): string {
  const [activeId, setActiveId] = useState(fallbackId);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);

    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        const mostVisible = visible[0];
        if (mostVisible) {
          setActiveId(mostVisible.target.id);
        }
      },
      {
        // A band across the middle of the viewport decides the active section.
        rootMargin: '-30% 0px -55% 0px',
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    );

    elements.forEach((element) => {
      observer.observe(element);
    });

    return () => {
      observer.disconnect();
    };
  }, [ids]);

  return activeId;
}
