/** Binary units match the actual 1024-based calculation, including small files. */
export function formatFileSize(
  bytes: number,
  locale: string,
  units: { bytes: string; kibibytes: string; mebibytes: string },
): string {
  if (!Number.isSafeInteger(bytes) || bytes <= 0) return '—';
  const [value, unit] =
    bytes < 1024
      ? [bytes, units.bytes]
      : bytes < 1024 ** 2
        ? [bytes / 1024, units.kibibytes]
        : [bytes / 1024 ** 2, units.mebibytes];
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${unit}`;
}
