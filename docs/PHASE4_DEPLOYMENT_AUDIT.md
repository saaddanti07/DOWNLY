# Phase 4 deployment-readiness audit

Date: 2026-12-02. Initial inspection performed **before implementation changes**, on baseline `b90e64e`, branch `arena/4a34f0bd-downly`. The requested branch name cannot be created in this Arena session; all changes remain on its fixed working branch. No push to main, automatic merge, Render provisioning, plan change or deployment is authorized/performed.

## Architecture inspected

Reviewed the tracked repository structure and existing application, adapter/catalog, URL/DNS/proxy, job/streaming/middleware, frontend analyzer/i18n/layout, tests, package/dependency/build, CI, Docker/Render and documentation files. Generated dependency/build/cache directories are not application source.

- React 19, TypeScript, Vite, Tailwind, local fonts, Lucide, EN LTR / AR RTL. Browser requests relative `/api` URLs. Vite proxies locally; production FastAPI serves built `dist` and API on the same origin.
- FastAPI/Uvicorn, Python 3.11+, HTTPX, Pydantic settings, AnyIO. Four adapters recognize TikTok/Instagram/Facebook/YouTube URLs. No official API/OAuth provider or public platform-page downloading. Retained yt-dlp worker code/dependency is legacy regression code, not an active fallback.
- Operator-only public-distribution catalog maps platform identities to independently hosted approved HTTPS originals. Metadata is reviewed creator metadata plus a real HEAD length. Grants are re-read before GET; no cookies/credentials/platform referrer are sent.
- Jobs, task/transfer admission, IDs, expiry and rate buckets are bounded but **in-memory in one process**. Redeploy clears them. No Redis/database/disk-media retention.
- Browser uses backpressured staged-file writes where supported, otherwise a native attachment handoff. Native progress/completion/cancellation is controlled by Chrome, not observable by the page. No full-video JavaScript Blob.

## Actual build and startup

Production Dockerfile: Node 22 builder runs `npm ci --include=dev` and `npm run build`; Python 3.11 slim runtime installs **only** `backend/requirements.txt`, copies `backend/app` and built `dist`, runs as UID 10001/non-root. Tests, `.env*`, `.private/`, development dependencies and generated local media are not copied to the runtime image.

Actual production command (Docker CMD):

```sh
exec python -m uvicorn app.main:app --app-dir backend \
  --host 0.0.0.0 --port ${PORT:-8000} --workers 1 \
  --timeout-graceful-shutdown 15 --no-access-log --no-proxy-headers
```

Run from repository/image root. `DOWNLY_ENVIRONMENT=production` and `DOWNLY_SERVE_FRONTEND=true` are image defaults. The build is necessary before enabling static serving; startup fails if `dist` is absent. No local `.venv`, node_modules, catalog, .env or dev server is needed at runtime. No missing active production Python dependency was identified. FFmpeg will be added as a **test-only** wheel/binary dependency to generate/decode test-owned video, not as a runtime media conversion feature.

## Environment inventory

All application variables use `DOWNLY_`; values/ranges are validated in `backend/app/config.py`. `.env.example` is development-oriented and is **not** a production env file.

| Variable                           | Default / deployment requirement                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                             | Render supplies it; shell falls back to 8000 locally                                                                              |
| `DOWNLY_ENVIRONMENT`               | `development`; must be `production` on Render (already image/Blueprint default)                                                   |
| `DOWNLY_SERVE_FRONTEND`            | false locally; must be true for combined service (image/Blueprint true)                                                           |
| `DOWNLY_CORS_ORIGINS`              | `[]`; correct for same-origin. For a separate frontend only, explicitly reviewed origin JSON array; no wildcard/credentials/paths |
| `DOWNLY_TRUSTED_PROXY_CIDRS`       | `[]`; safe shared peer rate bucket. Configure only independently verified actual ingress CIDRs, never universal trust             |
| `DOWNLY_AUTHORIZED_CATALOG_PATH`   | unset; optional private operator file, readable by UID 10001; no catalog means honest refusal, not broken startup                 |
| `DOWNLY_AUTHORIZED_MEDIA_HOSTS`    | `[]`; exact independent HTTPS original-host JSON array, required only to enable catalog operation                                 |
| `DOWNLY_ANALYSIS_TIMEOUT_SECONDS`  | 45 (+5 overall envelope)                                                                                                          |
| `DOWNLY_SOCKET_TIMEOUT_SECONDS`    | 10                                                                                                                                |
| `DOWNLY_DOWNLOAD_TIMEOUT_SECONDS`  | 120                                                                                                                               |
| `DOWNLY_MAX_FILE_BYTES`            | 104857600 (100 MiB)                                                                                                               |
| `DOWNLY_MAX_DURATION_SECONDS`      | 1800                                                                                                                              |
| `DOWNLY_MAX_METADATA_BYTES`        | 16777216; retained legacy extraction setting                                                                                      |
| `DOWNLY_MAX_CONCURRENT_REQUESTS`   | 32                                                                                                                                |
| `DOWNLY_MAX_CONCURRENT_ANALYSES`   | 2 locally, 1 in Render Blueprint                                                                                                  |
| `DOWNLY_MAX_CONCURRENT_DOWNLOADS`  | 3 locally, 2 in Render Blueprint                                                                                                  |
| `DOWNLY_MAX_JOBS`                  | 200                                                                                                                               |
| `DOWNLY_JOB_TTL_SECONDS`           | 600                                                                                                                               |
| `DOWNLY_RATE_REQUESTS_PER_MINUTE`  | 120 per client bucket                                                                                                             |
| `DOWNLY_RATE_ANALYSES_PER_MINUTE`  | 5 per client bucket                                                                                                               |
| `DOWNLY_RATE_DOWNLOADS_PER_MINUTE` | 10 per client bucket                                                                                                              |
| `DOWNLY_BACKEND_URL`               | Vite-only local server proxy target; not used in browser/Render                                                                   |

No platform keys/tokens/passwords are required or accepted. Catalog signed media URLs and rights references are sensitive server-only data; do not bake them into images, commit them, put them in `VITE_*`, or paste them into test reports. Store grants using the operator's approved private file provisioning; no paid disk/service is introduced.

## Initial findings and planned minimal changes

1. Render startup/port/static/dependency topology already fits the combined service. Keep the **existing PAID Starter plan**, one instance, one worker. Make safe empty integration config/admission explicit; no deployment action.
2. Existing health endpoint is real process liveness, not catalog/platform readiness. Preserve this distinction; report shutdown safely rather than claiming download availability.
3. Existing expired and missing grants share `permission_required`; split expired authorization into its own safe code. Revoked/missing grants remain deliberately indistinguishable (403, no disclosure of previous grant contents).
4. Add visible unobtrusive beta status, honest capability copy, staged-download progress/cancel behavior and localized cancellation/server-error states. Native Chrome downloads still require Downloads UI cancellation/progress.
5. Existing tests use non-media fixtures. Add an actually generated H.264/AAC original, byte/hash/decoder verification and full app grant/analyze/options/download/revocation/expiry/redirect/cleanup coverage. Explicitly distinguish mocked external transport from a live hosting/TLS test.
6. Catalog paths are operator configuration, not user input. Harden reads against non-regular files (FIFO/device) and require absolute production paths; preserve private secret-file symlink compatibility. Do not permit public file browsing/upload.
7. No physical phone, FFmpeg or Docker executable initially detected. Supply test-only FFmpeg tooling and a manual Redmi 9/Chrome acceptance workflow; do not label emulation as device testing.

## Job/storage and security review

Existing 5-second purge cancels expired tasks but retains analysis leases until cleanup completes. Shutdown cancels/joins analysis/transfer tasks and closes DNS resolver admission; streaming finally-release closes sockets/clients/proxies. Accepted native transfers cannot be cancelled by editing the page. Same-format concurrent transfers are rejected; separate analysis requests are not globally URL-deduplicated, but admission/rate/store bounds apply and UI blocks double submit. No server media temporary files exist in normal operation.

Retain exact-byte/EOF guard, strict media framing/MIME, canonical filenames, absolute stream/send deadlines, global admission, body limits, no credential forwarding, trusted-hop rate identity, special-IP/NAT64 bans, DNS pinning and per-hop HTTPS/host restrictions. Jobs are bearer capabilities, not user accounts; catalog grants must permit public distribution. In-memory behavior is not multi-instance safe. Redis/shared jobs/queues/distributed admission would be required before multi-instance operation; not needed or provisioned for a small one-instance beta.

## Render compatibility and release gates

Configuration is structurally compatible with a Render Docker Web Service. `render.yaml` remains `plan: starter` (**paid**), one instance, `/api/health`, no auto-scaling and no extra paid resources. Empty CORS is correct for same-origin HTTPS. No arbitrary proxy trust is introduced. Production disables docs/OpenAPI and retains security headers. A process liveness check must not contact external platforms or require a catalog.

**Preparation is not deployment verification.** Container build, actual Render service/health/static verification, ingress timeout/trust settings, resource/RSS/bandwidth measurements, approved original-host tests, policy/contact review and explicit cost/deployment approval remain required. No Render account/service identifiers or secrets have been requested.

## Android requirements

Owner needs a Redmi 9, actual Chrome/Android version, deployed HTTPS beta origin, approved public synthetic original and catalog, expected file byte count/hash, free storage and network controls. Test portrait/small-screen EN/AR, slow network, airplane-mode interruption, background/return, native cancellation/retry, duplicate taps, grant expiry/revocation and playback. Capture failures without signed URLs/job capabilities. Chrome may use its own download manager rather than a file picker: the page must never announce that handoff means a saved file. See `ANDROID_BETA_TESTING.md` for manual cases and fillable results.

## Evidence status

This document records the initial audit and intended corrections. Final executed checks, remote CI status and remaining blockers are recorded in `PHASE4_SECURITY_REVIEW.md`. No actual Render or physical Android success is implied by local tests.
