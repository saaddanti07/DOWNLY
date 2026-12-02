# DOWNLY REST API

Phase 3 uses the four adapters and explicitly authorized-original catalog described in [PLATFORM_INTEGRATIONS.md](PLATFORM_INTEGRATIONS.md). There is no active platform-page extraction or official API/OAuth connector. The shipped empty configuration intentionally returns no downloadable results.

Base path: `/api`. JSON request bodies require `Content-Type: application/json`. Unknown fields are rejected; passwords, session cookies and extractor options are not accepted. Source URLs are at most 4096 characters. JSON bodies are limited to 8192 bytes.

Errors use a stable envelope:

```ts
{
  error: {
    code: string;
    message: string;
  }
}
```

Frontend copy is localized by `code`; raw extractor diagnostics are never returned. Error responses are not disguised as successful media responses.

## GET /api/health

Returns the actual backend liveness status: `status`, `service`, `version`. It does **not** claim that a platform is currently reachable or that a format is downloadable.

## POST /api/validate-url

Body: `{ "url": "<full HTTP(S) URL>" }`.

Checks URL syntax, credentials/port policy, and public DNS answers. Returns `valid: true`, normalized `url`, `platform` (or `null`), and `supported` (boolean). A syntactically valid public URL can be unsupported. This endpoint does not fetch the page or establish rights/existence. Invalid/unsafe URLs fail with 422; DNS failure can return 503.

## POST /api/detect-platform

Same body. Returns normalized `url` and `platform`: `tiktok | instagram | facebook | youtube`. Domain/subdomain matching is boundary-aware; look-alike domains are not accepted. A supported hostname is also checked for safe public DNS answers. Unsupported hosts return `unsupported_platform` (422).

## POST /api/analyze

Body: `{ "url": "<source URL>", "authorized": true }`.

`authorized` must be an actual boolean. Missing/false confirmation is not accepted. The confirmation is the user's declaration of ownership/permission, **not independent verification**. A false assertion of rights is prohibited by the service's terms.

A valid request returns **202 Accepted** with:

- `jobId`: cryptographically random, 43-character bearer capability
- `status`: `queued`
- `pollAfterMs`: recommended polling interval (1000)
- `expiresInSeconds`: configured job lifetime from creation

Processing validates the adapter's content URL, matches a current operator-reviewed public original-file grant, and performs a real guarded HEAD request for the independently hosted original. No formats are returned until authorization, accessibility, MIME/size checks and filtering succeed. No permanent media storage or media GET occurs during analysis. No catalog means `integration_unavailable`, not invented metadata; no matching grant means `permission_required`. Short links needing resolution return `operation_not_supported` rather than being scraped.

## GET /api/jobs/{job_id}

Returns `jobId`, `status`, `error`, `result`, `expiresInSeconds`.

States: `queued → processing → succeeded | failed`.

- While pending: `result` and `error` are null.
- On failure: `error` contains the safe code/message; `result` is null.
- On success: `result` contains `platform`, `sourceUrl`, `title`, `durationSeconds`.

The status response remains HTTP 200 for a known failed job; inspect its `status` and `error`. Unknown/expired IDs return 404. Invalid ID syntax returns 422. There is no public job-listing endpoint. Treat job IDs like temporary download secrets; possessing one grants access to its status/results/downloads. The frontend cancels its requests/polling on edit/reset/unmount; an already accepted server job may continue until its bounded completion or expiry.

## GET /api/download-options?job_id={job_id}

Requires a succeeded, unexpired job. Returns `jobId`, `expiresInSeconds`, and `formats`, each with:

```ts
interface VideoFormat {
  id: string;
  label: string;
  container: 'mp4' | 'webm' | 'mov';
  quality: string | null;
  sizeBytes: number;
  url: string; // Real same-origin /api/download/{job_id}/{format_id} route
}
```

Only reviewed original-file catalog metadata plus a measured HEAD size is used. Original media URLs/rights references remain server-side. Eligible originals must be operator-attested standalone audio+video, non-DRM, non-manifest and non-fragmented, with positive size within policy. Resolution is not invented (`quality` may be null). A successful check is not a promise the original will remain accessible; downloads reauthorize the grant and check the actual GET response.

Pending jobs return 409 `job_not_ready`. Failed jobs preserve the original error status and code (for example 403 for restricted content, 413 for size limits, 503 for temporary errors, 504 for deadlines, or 422 for no eligible formats); unknown/expired jobs return 404.

## GET /api/download/{job_id}/{format_id}

Additional real transfer endpoint used by the frontend. Revalidates outbound connections/redirects through the SSRF-guarded proxy. Requires an eligible format from an unexpired successful job; arbitrary source URLs are not accepted here. The operator catalog is re-read before each transfer, including grants used by older jobs. Revoked/expired/changed-URL grants fail with 403 before GET. Original HTTPS redirect hosts must also be approved; platform page redirects are forbidden.

The upstream must return an allowed media content type and a positive Content-Length within the configured file limit. The backend streams bytes as an attachment, enforces the declared/configured byte cap and deadline, and closes all upstream resources when the stream ends or the client disconnects. Upstream cookies, authorization headers and credentials are never accepted from the user.

If failure happens before streaming, a JSON error/status is returned. If the upstream fails **after headers have been sent**, HTTP cannot replace the response with a new JSON error: the stream terminates instead. The server verifies the exact received count and withholds one final byte until EOF verification, so a late upstream error cannot look like a complete attachment. It streams in at most 64 KiB chunks and never buffers entire media. `Content-Length` enables client truncation detection.

Where the File System Access API is available, the frontend streams with backpressure into a staged file and closes it only after exact-length verification; errors abort it. Otherwise (including many Android browsers), a same-origin link hands the response to the native download manager, without a JavaScript blob or a forced `download` filename on a JSON error. The page cannot observe native completion and explicitly says so; errors can open separately, and users check the browser Downloads UI. Native transfers are not cancelled by changing the analyzer field. Real-device/browser compatibility remains a manual release check.

Only one active transfer per job/format is admitted; duplicates return 409 `download_in_progress`. Transfers accepted before job expiry may finish within their original deadline, but no new transfer can start after expiry.

## Error codes

| Code                    | Typical response / meaning                                          |
| ----------------------- | ------------------------------------------------------------------- |
| `invalid_url`           | 422 — malformed URL, credentials, scheme or port policy             |
| `unsupported_platform`  | 422 — host not in supported platform domains                        |
| `unsafe_url`            | 422 — local/private/special IP or unsafe DNS destination            |
| `invalid_request`       | 422 / 413 / 415 — invalid fields/JSON, oversized body, content type |
| `unauthorized_download` | 403 — permission confirmation absent/false                          |
| `restricted_content`    | 403 or failed job — private, login/age/region restricted, DRM       |
| `no_formats`            | Failed job — no eligible progressive video+audio                    |
| `file_too_large`        | 413 or failed job — duration/bytes exceed configured limits         |
| `processing_failed`     | Failed job — unavailable source or extraction failure               |
| `processing_timeout`    | Failed job — actual processing deadline exceeded                    |
| `temporary_error`       | 503 / failed job — upstream, DNS or internal temporary failure      |
| `rate_limited`          | 429 — request budget exceeded; inspect Retry-After                  |
| `server_busy`           | 503 — analysis/download/job-store capacity exhausted                |
| `job_not_found`         | 404 — unknown or expired capability                                 |
| `job_not_ready`         | 409 — still queued/processing                                       |
| `format_not_found`      | 404 — unknown format                                                |
| `source_expired`        | 502 — upstream URL expired, bad response, or transfer unavailable   |

The API also returns `download_in_progress` (409) for a duplicate active transfer, and structured `not_found`/`method_not_allowed` errors for missing endpoints/unsupported methods. The frontend uses `save_failed` for local save-file permission/storage errors and `network_error` for fetch/transfer failures. Individual upstream private-content errors are sometimes indistinguishable from unavailable content; fixed safe messages replace raw provider diagnostics. No authentication or retry-bypass fallback is attempted.

## Manual verification

```sh
curl -i http://localhost:8000/api/health

# Set this to a real URL you are authorized to use; not a placeholder download.
export SOURCE_URL='your-authorized-source-url'
# Use the interactive /api/docs UI, or submit JSON with your tool of choice:
python -c 'import json,os; print(json.dumps({"url":os.environ["SOURCE_URL"],"authorized":True}))' \
  | curl -i http://localhost:8000/api/analyze \
      -H 'Content-Type: application/json' --data-binary @-
```

Poll the returned job ID, then request download options only after success. Do not substitute a fabricated format if an upstream request fails.

## Phase 3 capabilities and errors

- `GET /api/platforms`: four independent adapter capability descriptors. No API credentials/grants/rights documents or private original URLs are exposed. `officialApiConfigured` and `publicPlatformDownload` are false.
- `POST /api/platform-capabilities`: body `{ "url": "..." }`; strict adapter URL recognition only. Returns the descriptor plus `urlRecognized`, `requiresOfficialResolution`, `downloadPermitted: false`, `permissionStatus: not_checked`. It does not grant permission or check content accessibility.
- New errors: `unsupported_url` (422), `operation_not_supported` (422), `integration_unavailable` (503), `permission_required` (403), `content_unavailable` (404). Existing upstream/rate/size/TTL errors still apply.
- Adapter errors add fixed `platform` and `officialAlternativeUrl` fields to the existing `error` object. These fields survive failed-job polling and download-options errors. Clients should localize by code, never render raw error HTML or arbitrary links.

See [the integration guide](PLATFORM_INTEGRATIONS.md) for exact fields, recognized URL formats, permission semantics, configuration and official alternatives. Domain-level `supported` in `/api/validate-url` remains recognition of a supported platform, **not** a capability/download-permission claim.

## Phase 4 beta behavior

Health remains process liveness, now with `releaseChannel: beta` on 200; a closing job manager returns 503 `status: shutting_down`. This does not assert catalog/host/platform readiness.

A matching expired grant returns `authorization_expired` (403), distinct from absent/revoked `permission_required` (403); both prevent new transfers. Unexpected internal exceptions return generic `server_error` (500), not raw diagnostics. The frontend additionally localizes `download_cancelled` for picker/staged cancellation. Native browser downloads have no page-observable completion/cancellation callback.

See `PHASE4_SECURITY_REVIEW.md` for executed checks and `ANDROID_BETA_TESTING.md` for physical-device acceptance. The original GET response framing, SSRF, HTTPS/redirect, byte/time, rate/admission and private-grant boundaries are unchanged.
