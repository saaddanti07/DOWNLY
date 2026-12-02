# Phase 2 final audit — DOWNLY

> Historical Phase 2 report. Phase 3 supersedes the platform extraction path with four permission-gated adapters and authorized originals. See [current capabilities and limitations](PLATFORM_INTEGRATIONS.md); the test counts below are the Phase 2 audit run, not the latest Phase 3 totals.

Audit date: 2026-12-02. Scope: existing React/TypeScript/Vite frontend and FastAPI backend; no redesign, paid provisioning, deployment, or restriction bypass. All work stays on `arena/4a34f0bd-downly`, targeting main. The earlier implementation PR #1 is already merged; this audit is a separate follow-up change.

**Verdict:** ready for review and Phase 3 development; **not certified for unrestricted public production launch**. Authorized real-platform downloads, physical-device/browser acceptance, Docker build, deployment-region smoke tests, resource measurements under load, and launch policy/contact review remain release gates.

## 1. Files changed

Paths below are relative to the repository root; this lists the audit changes, not the earlier Phase 2 implementation.

- Backend application: `backend/app/config.py`, `downloads.py` (new), `egress.py`, `errors.py`, `extractor.py`, `jobs.py`, `main.py`, `middleware.py`, `resolver.py` (new), `responses.py`, `security.py`.
- Backend regression/transport fixtures: `backend/tests/test_api.py`, `test_audit_lifecycle.py` (new), `test_audit_streaming.py` (new), `browser_transport.py` (new).
- Frontend integration: `src/components/analyzer/DownloadOptions.tsx`, `src/hooks/useUrlAnalyzer.ts`, `src/services/analyzer.ts`, `src/lib/url.ts`, `src/lib/fileSize.ts` (new), `src/i18n/en.ts`, `src/i18n/ar.ts`.
- Frontend tests: `src/components/analyzer/analyzer.test.tsx` (new), `src/services/analyzer.test.ts`, `src/lib/url.test.ts`, `src/lib/fileSize.test.ts` (new).
- Browser audit: `scripts/browser-audit.mjs` (new).
- Tooling/configuration: `package.json`, `package-lock.json`, `vite.config.ts`, `eslint.config.js`, `.env.example`, `Dockerfile`, `render.yaml`.
- Documentation: `README.md`, `docs/API.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/AUDIT.md` (this file).

Styles, section/layout/brand/UI primitives, illustrations, public assets, colors, animations and responsive classes are unchanged. Analyzer functionality and honest/localized status copy changed without replacing the design.

## 2. Confirmed bugs discovered

1. Frontend downloads allocated an entire media Blob, unsuitable for large files on memory-constrained devices.
2. Transfer caps alone did not verify exact EOF/declared size; a late upstream failure could look complete. Unexpected framing/status/content headers needed tighter rejection.
3. Expired jobs could free analysis admission before cancelled work finished cleaning up; transfer admission lacked a duplicate job/format guard.
4. Stream resources needed guaranteed release even before generator iteration, on client cancellation, or while ASGI send stalled.
5. Cancellation during subprocess creation could leave a subsequently spawned extractor worker unreaped; synchronous proxy shutdown could block the event loop.
6. Native DNS could outlive async request timeouts without a separate bounded lease, enabling accumulating background work.
7. Failed download-options requests flattened meaningful job error statuses to 422.
8. Malformed JSON/metadata (including nonfinite values, wrong types and extremely large integers), special translation addresses, malformed percent escapes, Unicode URL encoding and invalid CORS/environment settings needed explicit handling.
9. Request-body replay needed to preserve the original disconnect receiver; early admission failures needed consistent security headers. API admission needed a global ceiling in addition to per-client budgets.
10. Frontend needed immediate duplicate-submission guards, stricter option validation/membership/expiry checks, correct sub-MiB size labels and rejection of empty YouTube video IDs.

These are confirmed code/lifecycle defects and hardening gaps; this is not evidence that a remote attack was successfully exploited.

## 3. Fixes implemented

- Removed full-video JavaScript Blob allocation. A supported File System Access writer receives bounded chunks with backpressure; only exact EOF verification followed by successful writer close marks a save complete. Failed/cancelled writes abort the staged file.
- Other browsers use a same-origin native attachment link, not a forced download name for a possible JSON error. The UI explicitly reports **handoff**, not verified saving/completion. Errors may open in a separate tab. This fallback preserves compatibility without pretending the page can monitor a native download manager.
- Server validates full unencoded 200 responses, canonical MIME/container, and a single positive known Content-Length within policy. It rejects ranged, compressed, ambiguous or unexpected responses, checks exact bytes and total deadlines, streams at most 64 KiB per chunk and withholds one final byte until EOF verification. No server media storage was introduced.
- Response-wide deadline includes slow ASGI sends, not only upstream reads. Managed release closes upstream/client/proxy and releases transfer leases on cancellation and pre-iteration disconnect.
- Job capacity remains occupied until actual analysis cleanup; tracked tasks are cancelled/joined at shutdown. Duplicate active job/format downloads return 409; global capacity failures return 503. Failed options preserve the original error status. Public options explicitly project safe fields.
- Shielded subprocess creation/kill/wait and off-event-loop proxy teardown prevent worker/socket leaks. Accepted and upstream proxy sockets are tracked and closed.
- New bounded DNS executor/admission retains native-call leases through timeout/cancellation, observes late exceptions and rejects saturation. Native OS DNS is not claimed to be immediately cancellable.
- Added strict metadata/header/URL/config validation, global API admission, proper body replay/disconnect handling, outer security headers and generic HTTP error envelopes.
- Added immediate frontend submission refs, stricter runtime parsers, local file-size units and EN/AR messages. No fabricated platform results or success URLs were introduced into the product.

## 4. Security improvements

- Retained DNS-to-IP pinned guarded egress, redirect revalidation, private-network restrictions, isolated extractor proxy routing, no cookies/login/DRM/segmented-media bypass.
- Explicitly excluded special/NAT64/transition networks independently of Python patch-level IP classification.
- Four request/format DNS workers with bounded admission plus eight process-wide native lookup leases; no unlimited timeout-driven replacement queue. Default 32 concurrent API requests, health exempt.
- Bounded analysis jobs, per-transfer socket/wire budgets, global download admission, duplicate-download protection, exact payload limits and cleanup-aware capacity.
- CORS allows only explicit valid HTTP(S) origins; universal trusted-proxy ranges remain forbidden. Unknown environment names fail startup instead of silently enabling development docs.
- No upstream URLs, raw diagnostics, credentials or arbitrary upstream filenames are returned. Production adds anti-framing/HSTS and a limited CSP; early errors receive no-store/nosniff/no-referrer headers. The CSP is deliberately not a full script/style allowlist.
- IDs remain unpredictable temporary bearer capabilities. Default proxy trust remains empty; behind shared ingress, users can conservatively share a rate bucket until actual trusted CIDRs are established.

This is an application audit, not a formal penetration test or proof against every denial-of-service scenario.

## 5. Executed checks and exact results

Final full local check run:

| Check                                                                | Result                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run typecheck`                                                  | Passed                                                                         |
| `npm run lint`                                                       | Passed; includes browser audit script                                          |
| `npm test`                                                           | **74 passed, 6 files**                                                         |
| `npm run format:check`                                               | Passed                                                                         |
| `npm run build`                                                      | Passed; production JS 350.00 kB / 109.41 kB gzip, CSS 66.41 kB / 11.41 kB gzip |
| `.venv/bin/ruff check backend`                                       | Passed                                                                         |
| `.venv/bin/ruff format --check backend`                              | Passed; 22 files formatted                                                     |
| `.venv/bin/python -m pytest -c backend/pyproject.toml backend/tests` | **161 passed, 1 warning, 3.07s**                                               |
| `git diff --check`                                                   | Passed                                                                         |

Warning: installed Starlette TestClient emits a deprecation warning about its httpx integration recommending httpx2. It does not fail these tests; upgrading that test transport needs a coordinated dependency change, not removal of assertions.

Regression coverage includes unsafe/unsupported URLs, missing consent, restricted/unavailable sources, jobs/expiry/cleanup admission, download options, redirects/SSRF, malformed framing/status/MIME, exact/short/oversized/late-failure streams, duplicate/global transfers, response deadlines, DNS leases, proxy socket cleanup, worker spawn cancellation, malformed metadata, body replay, CORS/security headers, frontend polling/parsing, writer abort/byte checks, duplicate submission, expiry and EN/AR behavior. Transport fixtures do not prove platform availability.

Additional executed local checks:

- **4 native-browser transport cases passed:** complete and truncated responses in desktop headless Chromium and Android-emulated Chromium. Complete downloads matched SHA-256; truncated downloads reported failure; resource counters returned to zero. Bytes are explicitly labeled deterministic **non-media test fixtures**, served through the real download route with a mocked upstream transport. No social-platform analysis was faked.
- **8 actual production-built UI cases passed:** widths 320/390/768/1440 × EN/AR. Correct RTL/LTR, no horizontal overflow, missing-consent validation blocks API submission, mobile menu/language switching where applicable, no JavaScript exceptions. Also ran these cases against Vite earlier in the audit.
- Production-style FastAPI/TestClient smoke passed for built index/assets, headers, health, disabled docs/OpenAPI, and permission rejection.
- Actual local Uvicorn HTTP smoke passed: health 200, docs/OpenAPI/unknown API 404, private-IP validation 422, unsupported platform 422, missing permission 403; structured errors and nosniff verified.
- npm dependency installation reported zero known vulnerabilities at audit time; this is not a comprehensive supply-chain assessment.

### Reproduce the optional browser transport check

After installing dependencies, with a locally installed compatible Chromium:

```sh
# Terminal 1: LOCAL TEST FIXTURE ONLY; never deploy this entrypoint.
PYTHONPATH=backend .venv/bin/python -m uvicorn browser_transport:app \
  --app-dir backend/tests --host 0.0.0.0 --port 8060 \
  --no-access-log --no-proxy-headers

# Terminal 2: actual production-built frontend/API
npm run build
DOWNLY_ENVIRONMENT=production DOWNLY_SERVE_FRONTEND=true \
  .venv/bin/python -m uvicorn app.main:app --app-dir backend \
  --host 0.0.0.0 --port 8000 --workers 1 \
  --timeout-graceful-shutdown 15 --no-access-log --no-proxy-headers

# Terminal 3
CHROMIUM_EXECUTABLE_PATH=/path/to/chromium \
  FRONTEND_AUDIT_URL=http://127.0.0.1:8000 npm run test:browser
```

`TRANSPORT_AUDIT_URL` optionally changes the default fixture origin (port 8060). `CHROMIUM_ARGS` optionally supplies a JSON argument array for sandbox-specific Chromium installations. No browser download is automatic. In this sandbox a pre-existing `/tmp/pw` Chromium installation supplied the executable/launch arguments; that scratch installation is not a repository dependency. `backend/tests` is excluded from the production Docker context and never copied into the runtime image.

## 6. Not executed / not verified

- No successful authorized YouTube/TikTok/Instagram/Facebook media download. The previous real upstream attempt failed honestly with a temporary/access/network error. No new success is asserted.
- No physical Android/iOS device, Safari/Firefox/Edge matrix, or real OS save-picker end-to-end certification. Android emulation is Chromium desktop emulation only.
- No video playback/codec correctness certification from the deterministic non-media transport fixture.
- No Docker build/run: no Docker executable in this sandbox. No Render service creation, deployment or region-specific provider test.
- No sustained production load, ingress timeout validation, measured peak RSS/bandwidth/cost benchmark, external penetration test, or complete accessibility audit.
- GitHub-hosted CI results are separate from these local commands and must be reviewed on the PR; no remote green-check claim is made here.

## 7. Remaining limitations

- Only authorized public, non-live, non-DRM, standalone muxed MP4/WebM/MOV formats with known/probed positive size are eligible. No login, cookies, challenge solving, segments, separate-track merging or geo/access-control bypass.
- Platform/CDN/IP/region restrictions can legitimately produce errors or no formats. A green health check is not an extractor/platform availability test.
- In-memory single-process jobs/limits reset on restart. One instance/one worker only until shared storage, coordination and distributed limits exist.
- Native-manager fallback cannot expose progress, completion or cancellation to this page. Changing/resetting the analyzer does not cancel a browser-owned transfer. Browser temporary/partial files are outside application control.
- Native libc DNS can outlive timeout/shutdown and hold bounded slots until the OS returns; the application cannot portably interrupt it. Uvicorn's graceful-shutdown ceiling does not guarantee that OS DNS threads exit immediately.
- Limits are bounded but not a measured low-memory capacity guarantee. Real deployment needs load/RSS monitoring and infrastructure egress/abuse controls.
- Permission confirmation is a declaration, not independent proof of rights. Placeholder contact addresses/policy review must be resolved before public launch.

## 8. Render readiness

- Existing `render.yaml` uses **PAID `plan: starter`**, one instance, one analysis/two downloads. The plan is **unchanged**; a warning comment and deployment documentation now make cost explicit. No service was created and no deployment was performed.
- Multi-stage Node 22/Python 3.11 Dockerfile builds the frontend and serves same-origin API/static files as a non-root user. Existing one-worker/0.0.0.0/`PORT` behavior remains; graceful Uvicorn shutdown is capped at 15 seconds before cancellation.
- Health path `/api/health`; production docs disabled. No API keys or frontend secrets needed. Docker supplies production/static defaults; Render supplies `PORT`; `.env.example` documents admission/size/time/proxy limits.
- Local build and production-style serving pass. **Container and Render readiness are conditional**, pending actual image build, plan/cost approval, deployment-origin smoke, safe ingress trust configuration, resource measurements, authorized provider tests and real-browser/device downloads.

## 9. Phase 3 readiness

**Yes for continued engineering/review; no unconditional public-launch sign-off.** The preserved UI is connected to real endpoints, tests cover the confirmed audit defects, downloads are bounded/backpressured and failures are honest. Next work should prioritize the unverified acceptance matrix, production operations/observability and policy/contact readiness rather than redesigning the frontend or weakening upstream protections.
