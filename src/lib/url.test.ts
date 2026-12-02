import { describe, expect, it } from 'vitest';

import { findPlatformByHostname, validateVideoUrl } from './url';

describe('findPlatformByHostname', () => {
  it('matches a platform domain and its subdomains', () => {
    expect(findPlatformByHostname('tiktok.com')?.id).toBe('tiktok');
    expect(findPlatformByHostname('www.tiktok.com')?.id).toBe('tiktok');
    expect(findPlatformByHostname('VM.TikTok.com')?.id).toBe('tiktok');
    expect(findPlatformByHostname('youtu.be')?.id).toBe('youtube');
    expect(findPlatformByHostname('fb.watch')?.id).toBe('facebook');
  });

  it('does not match look-alike domains', () => {
    expect(findPlatformByHostname('nottiktok.com')).toBeUndefined();
    expect(findPlatformByHostname('tiktok.com.evil.example')).toBeUndefined();
    expect(findPlatformByHostname('youtube.example')).toBeUndefined();
  });
});

describe('validateVideoUrl', () => {
  it('reports empty input', () => {
    expect(validateVideoUrl('')).toEqual({ ok: false, issue: 'empty' });
    expect(validateVideoUrl('   ')).toEqual({ ok: false, issue: 'empty' });
  });

  it.each([
    'hello world',
    'tiktok',
    'https://',
    'javascript:alert(1)',
    'https://user:pass@youtube.com/watch?v=x',
    'https://youtube.com:8080/watch?v=x',
    'ftp://tiktok.com/@user/video/1',
  ])('reports %s as malformed', (input) => {
    expect(validateVideoUrl(input)).toEqual({ ok: false, issue: 'malformed' });
  });

  it('reports unsupported platforms', () => {
    const result = validateVideoUrl('https://vimeo.com/123456');
    expect(result).toEqual({ ok: false, issue: 'unsupported' });
  });

  it.each([
    'https://www.tiktok.com/',
    'https://www.tiktok.com/@creator',
    'https://www.youtube.com/',
    'https://www.youtube.com/watch?v=',
    'https://www.youtube.com/@channel',
    'https://www.youtube.com/playlist?list=PL123',
    'https://www.instagram.com/creator',
  ])('reports %s as not a video link', (input) => {
    const result = validateVideoUrl(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe('not_video');
      expect(result.platform).toBeDefined();
    }
  });

  it.each([
    ['https://www.tiktok.com/@creator/video/7300000000000000000', 'tiktok'],
    ['https://vm.tiktok.com/ZMabcdef/', 'tiktok'],
    ['tiktok.com/@creator/video/7300000000000000000', 'tiktok'],
    ['https://www.instagram.com/reel/Cabc123/', 'instagram'],
    ['https://www.instagram.com/p/Cabc123/', 'instagram'],
    ['https://www.facebook.com/watch/?v=123456789', 'facebook'],
    ['https://fb.watch/abc123/', 'facebook'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
    ['https://www.youtube.com/shorts/abc123', 'youtube'],
    ['http://m.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
  ])('accepts %s as a %s video link', (input, platformId) => {
    const result = validateVideoUrl(input);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.platform.id).toBe(platformId);
      expect(result.normalized.startsWith('http')).toBe(true);
    }
  });

  it('adds a scheme when the user pastes a bare domain', () => {
    const result = validateVideoUrl('www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.normalized).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    }
  });

  it('extracts a link from shared text', () => {
    const result = validateVideoUrl(
      'Check this out https://www.tiktok.com/@creator/video/7300000000000000000 via app',
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.normalized).toBe('https://www.tiktok.com/@creator/video/7300000000000000000');
    }
  });

  it('ignores surrounding whitespace', () => {
    const result = validateVideoUrl('  https://youtu.be/dQw4w9WgXcQ  ');
    expect(result.ok).toBe(true);
  });
});
