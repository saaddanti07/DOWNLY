import { platforms, type Platform, type PlatformId } from '@/config/platforms';

/**
 * Client-side link check.
 *
 * This is intentionally a *local* check: it never touches the network and it
 * is not a guarantee that a link points to a downloadable video. The Phase 2
 * backend will be the authority; this only gives immediate, honest feedback
 * while the user types.
 */

export type ValidationIssue = 'empty' | 'malformed' | 'unsupported' | 'not_video';

export type ValidationResult =
  | { ok: true; platform: Platform; url: URL; normalized: string }
  | { ok: false; issue: ValidationIssue; platform?: Platform };

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;
const HOST_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const EMBEDDED_URL_PATTERN = /https?:\/\/\S+/i;
const YOUTUBE_VIDEO_PREFIXES = ['shorts', 'live', 'embed', 'v', 'e'];

function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, '');
}

/** Find the supported platform that owns a hostname (exact match or subdomain). */
export function findPlatformByHostname(hostname: string): Platform | undefined {
  const host = normalizeHostname(hostname);
  return platforms.find((platform) =>
    platform.domains.some((domain) => host === domain || host.endsWith(`.${domain}`)),
  );
}

function pathSegments(url: URL): string[] {
  return url.pathname.split('/').filter(Boolean);
}

/**
 * Heuristic: does this look like a direct link to a video rather than a
 * homepage, profile or search page? Kept permissive on purpose — URL shapes
 * change often, and a false "not a video" would be more annoying than a
 * false "looks fine".
 */
function looksLikeVideoLink(platformId: PlatformId, url: URL): boolean {
  const segments = pathSegments(url);

  switch (platformId) {
    case 'youtube': {
      if (normalizeHostname(url.hostname) === 'youtu.be') {
        return segments.length > 0;
      }
      if (url.searchParams.get('v')?.trim()) {
        return true;
      }
      return segments.some((segment) => YOUTUBE_VIDEO_PREFIXES.includes(segment.toLowerCase()));
    }

    case 'tiktok': {
      if (segments.length >= 2) {
        return true;
      }
      // Short links such as vm.tiktok.com/<code> have a single opaque segment.
      // A lone profile handle ("/@user") does not.
      const [first] = segments;
      return first !== undefined && !first.startsWith('@');
    }

    case 'instagram':
      // /p/<id>, /reel/<id>, /reels/<id>, /tv/<id>, /stories/<user>/<id>
      return segments.length >= 2;

    case 'facebook':
      // /watch/?v=<id>, /<user>/videos/<id>, /reel/<id>, /share/v/<id>, fb.watch/<id>
      return segments.length >= 1;
  }
}

/**
 * Validate a user-supplied video link.
 *
 * Accepts full URLs, URLs without a scheme ("tiktok.com/@user/video/1") and
 * text that contains a URL (common when sharing from a mobile app).
 */
export function validateVideoUrl(raw: string): ValidationResult {
  const trimmed = raw.trim();
  if (raw.length > 4096) return { ok: false, issue: 'malformed' };
  if (!trimmed) {
    return { ok: false, issue: 'empty' };
  }

  let candidate = trimmed;
  const embedded = EMBEDDED_URL_PATTERN.exec(trimmed)?.[0];

  if (embedded && /\s/.test(trimmed)) {
    candidate = embedded;
  } else if (!SCHEME_PATTERN.test(candidate)) {
    const host = candidate.split(/[/?#]/)[0] ?? '';
    if (!HOST_PATTERN.test(host)) {
      return { ok: false, issue: 'malformed' };
    }
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, issue: 'malformed' };
  }

  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.port
  ) {
    return { ok: false, issue: 'malformed' };
  }

  if (url.href.length > 4096) return { ok: false, issue: 'malformed' };
  const platform = findPlatformByHostname(url.hostname);
  if (!platform) {
    return { ok: false, issue: 'unsupported' };
  }

  if (!looksLikeVideoLink(platform.id, url)) {
    return { ok: false, issue: 'not_video', platform };
  }

  return { ok: true, platform, url, normalized: url.href };
}
