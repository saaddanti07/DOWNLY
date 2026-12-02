# DOWNLY REST API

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

Processing performs actual metadata extraction. No formats are returned until extraction and filtering succeed. No permanent media storage or media downloading occurs during analysis (HEAD requests may be used to establish format size).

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

Only actual extractor results are used. Source/CDN URLs are retained server-side and are not serialized into this response. Eligible formats are standalone video+audio, non-DRM, non-manifest, non-fragmented, with a known/reported size within policy. A missing size is checked with a real public HEAD request (at most 8 probes). Unknown sizes are excluded. Resolution and size are source metadata, not a promise that the upstream will remain accessible. No eligible result returns `no_formats`, never a fabricated option.

Pending jobs return 409 `job_not_ready`. Failed jobs preserve the original error status and code (for example 403 for restricted content, 413 for size limits, 503 for temporary errors, 504 for deadlines, or 422 for no eligible formats); unknown/expired jobs return 404.

## GET /api/download/{job_id}/{format_id}

Additional real transfer endpoint used by the frontend. Revalidates outbound connections/redirects through the SSRF-guarded proxy. Requires an eligible format from an unexpired successful job; arbitrary source URLs are not accepted here.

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
