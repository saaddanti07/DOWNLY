# DOWNLY · Phase 4 Beta

**Download videos. Simply and quickly.**

The existing premium React/TypeScript interface, now connected to a real **FastAPI REST backend**. The visual design, responsive sections, English LTR and Arabic RTL remain intact.

## Controlled beta status

**Prepared, not deployed. No real Android-device test is complete.** The existing paid Render Starter plan is unchanged; creating/deploying/upgrading services requires explicit owner approval. The BETA label is informational, not authentication or proof of platform availability.

- [Deployment audit, exact startup and environment inventory](docs/PHASE4_DEPLOYMENT_AUDIT.md)
- [Redmi 9 / Android Chrome manual testing guide and fillable results](docs/ANDROID_BETA_TESTING.md)
- [Focused security review, exact local tests and remaining release gates](docs/PHASE4_SECURITY_REVIEW.md)

## What is connected

- Analyze Link submits the URL and an explicit ownership/permission confirmation.
- Four independent platform adapters validate content URL shapes and run bounded, asynchronous authorization/accessibility jobs.
- With no authorized integration configured, analysis fails clearly and offers official platform tools. Public-platform scraping/downloading is not enabled.
- An optional operator-reviewed catalog supports creator-/licensor-provided originals on approved independent HTTPS hosting; public download grants, expiry and actual HEAD/GET access are checked.
- The frontend polls actual job status and displays real errors or available formats.
- Download options reference working backend routes, not fabricated or exposed CDN URLs.
- Downloads are streamed through size/time-limited backend transfers. No media is saved to server disk. The browser uses a staged streaming file writer when available or its native download manager; no full-video JavaScript blob is allocated. Native handoff is not represented as verified completion.

**Public availability is not proof of permission.** The user's checkbox alone never grants a download. An operator must verify and provision an explicit public-distribution grant for each original. No official API/OAuth provider is implemented or configured; the authorized-original workflow is separate from platform APIs. See **[supported operations, adapter contracts and setup](docs/PLATFORM_INTEGRATIONS.md)**.

### Intentional limitations

Only explicitly granted public originals, non-DRM standalone MP4/WebM/MOV files **with audio**, are eligible. A real HEAD request must establish accessibility, allowed MIME and positive size within policy; the metadata title/duration must come from the reviewed creator catalog. The download route checks the actual response length again and enforces the byte limit during streaming.

There is **no login, cookie import, password collection, geo-bypass, DRM removal, challenge solving, external JS runtime, track merging, or segmented-stream download**. Age-gated, private, subscription-only, live, or otherwise restricted sources fail. Platforms may block server access or offer no eligible formats, including for public videos. Listing a platform is not a guarantee that a particular link can be analyzed or downloaded. Nothing falls back to simulated results.

## Local setup

Requirements: **Python 3.11+**, **Node.js 22.12+**, npm. The provided deployment image uses Linux; platform extraction workers are not part of the active Phase 3 path.

From the repository root:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
npm ci
cp .env.example .env
```

Windows activation: `.venv\Scripts\activate`. Check limits and behavior on your actual deployment environment.

Terminal 1 (virtual environment activated):

```sh
npm run dev:api
```

Terminal 2:

```sh
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`. The browser uses relative `/api` URLs; Vite proxies them to the backend on port 8000. No browser code calls `localhost` to reach a separate service. For a different backend port, set the **server-only** `DOWNLY_BACKEND_URL` in `.env` and restart Vite.

- API health: `http://localhost:8000/api/health`
- Development API docs: `http://localhost:8000/api/docs`
- No API keys are required. `/api/platforms` reports capabilities. No catalog means no downloadable results; configure only real reviewed originals as documented. Never put signed media URLs, rights documents or secrets in frontend code or `VITE_*` variables.
- Clipboard access depends on HTTPS/localhost and browser permission; manual paste remains available.
- The preview/dev servers listen on all interfaces for hosted development. Keep development servers on trusted networks.

## Tests and checks

```sh
npm run typecheck
npm run lint
npm test
npm run format:check
npm run build

# With the virtual environment activated:
python -m pytest -c backend/pyproject.toml backend/tests
ruff check backend
ruff format --check backend
```

`npm run test:watch` and `npm run format` are also available. Backend dependencies are pinned in `backend/requirements.txt`; development dependencies are in `backend/requirements-dev.txt`.

Tests include URL policy, DNS pinning/rebinding defenses, proxy redirects and authentication, limits, permission checks, actual worker startup/failure, job lifecycle, streaming contracts, client polling/cancellation, format-response validation, and translation parity. Controlled test fixtures/mocked transports exist **only in tests**, not in the running service.

This sandbox can run the servers, health checks, security checks and UI/API integration. The earlier Phase 2 platform attempt failed; Phase 3 no longer calls that extraction path. **No live creator-original download or official platform API access has been verified here**. Test real operator-approved originals from the target network before launch. Passing unit tests is not a platform-availability guarantee or a full security/accessibility audit.

## Production / Render

See **[Render deployment instructions](docs/DEPLOYMENT.md)**. **The existing `starter` configuration is a paid Render service. Its plan is unchanged; this audit creates no services and performs no deployment.** `Dockerfile` and `render.yaml` deploy the built frontend and API on **one origin**, without CORS or frontend API secrets.

For a local production-style run:

```sh
npm run build
# With the virtual environment activated, from the repository root:
DOWNLY_SERVE_FRONTEND=true DOWNLY_ENVIRONMENT=production \
  python -m uvicorn app.main:app --app-dir backend \
  --host 0.0.0.0 --port 8000 --workers 1 --timeout-graceful-shutdown 15 --no-access-log --no-proxy-headers
```

Use **one process and one instance** with the current in-memory job store and limiter. Jobs expire (10 minutes by default), and restart/redeployment invalidates all jobs. Horizontal scaling requires a shared job/result store, distributed rate limits, and a worker queue first. No autoscaling is configured.

## API and security

- **[API contracts and errors](docs/API.md)**
- **[Security design, limits and operational caveats](docs/SECURITY.md)**

Configuration is environment-based; `.env.example` lists every supported setting. A configured production catalog path must be absolute and point to an operator-controlled regular file (a secret-file symlink is supported); FIFOs/devices are rejected. There is no public catalog/file upload endpoint. The backend reads `.env` relative to the working directory, so run commands from the repository root. Environment variables override the file.

Defaults: 100 MiB/file, 30-minute source duration, 50-second analysis envelope (45 + 5), 120-second download deadline, 2 concurrent analyses, 3 concurrent downloads, and 200 retained jobs. Original accessibility HEAD probes have a 256 KiB wire budget; catalogs are limited to 1 MiB/1,000 entries. Legacy worker settings remain for regression coverage only. The Render starter blueprint conservatively reduces concurrency to 1 analysis / 2 downloads. No extraction worker is spawned by the active job path. Health is a liveness check, not a test of upstream platforms.

## Playable authorized-original application E2E

```sh
# Install all dev requirements first; the FFmpeg wheel is test-only.
python -m pip install -r backend/requirements-dev.txt
python -m pytest -c backend/pyproject.toml backend/tests/test_phase4_end_to_end.py -v
# Optional operator test artifact, never commit or put real grants into the frontend:
python scripts/generate_beta_video.py --output .private/beta-test.mp4
```

The new E2E creates a real synthetic H.264/AAC original and an actual test grant, runs the app's validation/analyze/options/download flow, checks bytes/SHA-256, fully decodes the received audio/video, and tests expiry/revocation/unauthorized/redirect/interruption/cleanup. **Only the external DNS/HTTP transport is a test fixture**; no real platform, live original hosting or TLS/deployment/device success is implied. The app still performs no runtime transcoding and writes no media files.

For the running production-style app: `python scripts/smoke_beta.py --origin http://127.0.0.1:8000`. For remote HTTPS, use the real origin only after an approved deployment. This smoke command does not deploy.

Staged saves expose real transfer percentage/cancel and close only after verification; native browser downloads must be checked/cancelled in Chrome Downloads. Expired authorization is distinct from missing/revoked grants; network, file, cancellation and internal server errors are localized. Never label native handoff or 100% transferred alone as a completed save.

## Final Phase 2 audit

See **[the detailed audit report](docs/AUDIT.md)** for changed files, confirmed bugs/fixes, exact test results and remaining release gates. The design/section layout/theme/animation files are unchanged. Native attachment transport is tested with controlled non-media fixtures in desktop headless Chromium and Android emulation; this is not a real-Android or social-platform download claim.

## Structure

```text
backend/
  app/
    main.py              FastAPI endpoints and transfer lifecycle
    downloads.py         Strict headers, bounded exact-length streaming
    resolver.py          Bounded native DNS work admission
    config.py            Typed environment-based configuration
    security.py          URL validation, public-IP policy, pinned DNS connections
    egress.py            Authenticated, bounded internal egress proxy
    integrations/        Four adapters, registry and authorized-original catalog
    extract_worker.py    Legacy isolated worker; NOT used by Phase 3 routes
    extractor.py         Reused format filtering; legacy extraction tests only
    http_client.py       Cookie-rejecting clients and bounded redirects
    jobs.py              Bounded, expiring asynchronous jobs
    middleware.py        Request-size/rate limits and trusted-proxy IP handling
    errors.py            Safe, structured error codes/messages
  tests/                 Backend/security/contract tests
  requirements.txt
  requirements-dev.txt
src/
  components/            Existing reusable UI, sections, illustrations and layouts
    analyzer/            URL form, status views and real download controls
  hooks/                 Abortable analyzer flow, state reducer, UI helpers
  services/analyzer.ts   Real typed REST client, polling and download handling
  i18n/                  English/Arabic content and locale provider
  config/                Site and platform metadata
  lib/                   Immediate client-side checks (not a security boundary)
  styles/                Existing Tailwind theme, animations and RTL rules
public/                  Favicon
Dockerfile               Multi-stage frontend build and non-root Python runtime
render.yaml              Single-service Render Blueprint
```

## Before public launch

1. Review/provision real authorized original-file grants and test from the deployment region/IP. Verify that unconfigured/ungranted/unsupported links fail and show official alternatives. Do not enable scraping to make a platform test succeed.
2. Review operational limits, memory usage, outbound bandwidth and hosting costs.
3. Configure **actual trusted ingress CIDRs** if using per-client limits behind a reverse proxy. Without them, the safe default limits the proxy's TCP peer address, so multiple users may share a bucket. Never trust arbitrary forwarded headers.
4. Add infrastructure-level egress restrictions, edge abuse controls and monitoring before exposing a high-traffic service.
5. Replace the placeholder `hello@downly.example` in `src/config/site.ts`; obtain legal review of both policy translations and configure a real copyright/contact process.
6. Review host/provider logs and retention, dependencies, platform terms and any applicable privacy obligations. Keep `yt-dlp` updated through reviewed, tested dependency changes, not automatic runtime updates.

## Assets

Custom inline SVG logo and illustrations; CC0 Simple Icons platform glyphs; Lucide icons; locally bundled Inter, Sora and IBM Plex Sans Arabic fonts. Upstream assets retain their licenses. Platform names and marks belong to their owners; DOWNLY is not affiliated with or endorsed by those platforms.
