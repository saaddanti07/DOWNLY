import { useCallback, useState } from 'react';

export type ClipboardStatus = 'idle' | 'success' | 'denied';

/**
 * Read text from the clipboard.
 *
 * Browsers may refuse `clipboard.readText()` (permissions, insecure context,
 * embedded webviews). The hook reports that as `denied` so the UI can suggest
 * pasting manually instead of failing silently.
 */
export function useClipboard() {
  const [status, setStatus] = useState<ClipboardStatus>('idle');

  const isSupported =
    typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

  const readText = useCallback(async (): Promise<string | null> => {
    if (!isSupported) {
      setStatus('denied');
      return null;
    }

    try {
      const text = await navigator.clipboard.readText();
      setStatus('success');
      return text;
    } catch {
      setStatus('denied');
      return null;
    }
  }, [isSupported]);

  const reset = useCallback(() => {
    setStatus('idle');
  }, []);

  return { status, isSupported, readText, reset };
}
