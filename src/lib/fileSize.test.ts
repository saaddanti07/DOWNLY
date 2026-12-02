import { describe, expect, it } from 'vitest';
import { formatFileSize } from './fileSize';
const units = { bytes: 'B', kibibytes: 'KiB', mebibytes: 'MiB' };
describe('actual file-size display', () => {
  it('does not display zero MB for a small file', () => {
    expect(formatFileSize(512, 'en', units)).toBe('512 B');
    expect(formatFileSize(1024, 'en', units)).toBe('1 KiB');
    expect(formatFileSize(1048576, 'en', units)).toBe('1 MiB');
  });
  it('localizes Arabic numbers and rejects invalid values', () => {
    expect(formatFileSize(1024, 'ar', units)).toContain(new Intl.NumberFormat('ar').format(1));
    expect(formatFileSize(NaN, 'en', units)).toBe('—');
  });
});
