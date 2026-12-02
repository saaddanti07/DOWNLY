# Deploy DOWNLY to Render

The included **Docker deployment serves the existing frontend and FastAPI on the same origin**. Do not deploy only `dist/`: Analyze and Download require the Python service.

> **Paid-service warning:** `render.yaml` retains the existing **PAID `starter` plan**, one instance. This audit has not changed that plan, deployed, provisioned a service, or incurred Render charges. Do not approve a Blueprint/apply action without reviewing and explicitly accepting its cost.

## 1. Prepare

- Ensure the repository containing these files is available to your Render account.
- Run the frontend and backend checks listed in README.md.
- Replace `hello@downly.example`, review both policy translations, and establish a real contact/copyright process before public launch.
- Review hosting costs/bandwidth, platform terms, permissions, service region, and resource limits. Platform availability may differ by hosting region/IP; no login/DRM/restriction bypass is supported.

## 2. Create the service

### Blueprint (recommended)

1. In Render, choose **New → Blueprint** and select this repository and the branch containing this implementation.
2. Render reads `render.yaml`, which creates one Docker Web Service with `/api/health` as its health check.
3. Review/approve the plan before provisioning. The supplied blueprint uses the starter plan and low concurrency; adjust resources/limits to your workload and Render's current plan offerings.
4. Deploy. The multi-stage Dockerfile runs `npm ci && npm run build`, installs `backend/requirements.txt`, and starts a non-root Python process serving the built site.

### Manual Web Service

1. Choose **New → Web Service**, connect the repository, and select **Docker** as the runtime.
2. Use repository root as the build context and `./Dockerfile` as the Dockerfile path. Do not set a `backend` root directory for this combined build.
3. Keep **one instance**. The Docker CMD already uses one worker, binds to `0.0.0.0`, and reads Render's `PORT` environment variable.
4. Set Health Check Path to `/api/health`.
5. Set the environment values below. Do not override the Docker command with a multi-worker/autoscaling configuration.

## 3. Environment

The Dockerfile already defaults to production/same-origin serving; set or verify:

```dotenv
DOWNLY_ENVIRONMENT=production
DOWNLY_SERVE_FRONTEND=true
DOWNLY_CORS_ORIGINS=[]
DOWNLY_TRUSTED_PROXY_CIDRS=[]
DOWNLY_MAX_CONCURRENT_REQUESTS=32
DOWNLY_MAX_CONCURRENT_ANALYSES=1
DOWNLY_MAX_CONCURRENT_DOWNLOADS=2
DOWNLY_MAX_FILE_BYTES=104857600
DOWNLY_ANALYSIS_TIMEOUT_SECONDS=45
```

Optional settings and valid ranges are defined in `backend/app/config.py`, with a full example in `.env.example`. Render environment variables override `.env`; no `.env` file needs to be uploaded or committed. No secret/API-key environment variables are required. Required deployment overrides are `DOWNLY_ENVIRONMENT=production` and `DOWNLY_SERVE_FRONTEND=true` (the Docker image already supplies both); Render supplies `PORT`. All numeric limits have validated defaults. No API keys are required. Never put backend secrets in `VITE_*`, JavaScript, build arguments, source-control files or frontend configuration.

`DOWNLY_BACKEND_URL` is **only a local Vite proxy setting**. It is unnecessary on Render because the API and frontend share an origin. The browser always calls relative `/api/...` paths.

### Reverse-proxy rate limits

`DOWNLY_TRUSTED_PROXY_CIDRS=[]` is intentionally safe: arbitrary client forwarding headers are ignored. On Render, requests may therefore share an ingress-proxy client bucket. For distinct client budgets, first establish the **actual ingress CIDRs** for your service/topology using platform documentation/support, then configure those ranges as a JSON array. Do not invent ranges or use `0.0.0.0/0` / `::/0`. Keep `--no-proxy-headers`; application middleware performs its own trusted-hop parsing. Verify spoofed X-Forwarded-For cannot change a direct client's identity. See SECURITY.md.

## 4. Verify the deployment

Using the real service origin printed by Render:

1. Open `/api/health`: expect HTTP 200 and actual service status. Production `/api/docs` is intentionally disabled.
2. Open `/`: verify the existing DOWNLY UI, styles/fonts, English/Arabic switch, mobile menu, and same-origin requests.
3. Submit malformed URLs, localhost/private IPs, unsupported platforms, and a missing permission confirmation: expect meaningful errors, never a download option.
4. Inspect `/api/platforms`: official API/public-platform downloading must be false. With no catalog, analyze a valid content link and verify an honest failed job plus official alternative. To test success, provision a real reviewed public original-file grant using [PLATFORM_INTEGRATIONS.md](PLATFORM_INTEGRATIONS.md); inspect actual `/api/analyze` 202 and `/api/jobs/{id}` progress.
5. If analysis succeeds, request the returned `/api/download-options?job_id=...` and download an eligible real file. Check the file bytes, size and playback. Also test expiry, oversized content, and interrupted transfers.
6. If the provider requires login, blocks the hosting IP, offers only segmented/protected content, or extraction fails, the honest outcome is an error/no eligible formats. Do not add cookies, challenge solvers, fabricated results, or restriction bypasses to make a smoke test appear successful.

A live upstream attempt in this development sandbox returned an access/network error, so successful platform downloads **still need verification from your Render environment**. The Docker recipe was supplied and production same-origin serving is testable locally; no Render account deployment is performed automatically by this coding task.

## Operations

- **One worker, one instance:** jobs, short-lived results, capacity counters and rate limits are in memory. Restart/redeploy clears them; users must analyze again. Before horizontal scaling, introduce a shared store, queue, distributed limits and durable job coordination.
- **Memory:** Phase 3 does not spawn extraction workers. The parent holds bounded catalogs/jobs, dependencies and network buffers. Monitor actual RSS/load and lower concurrency/limits or explicitly approve a different plan if needed; no production capacity guarantee has been measured.
- **Storage:** no persistent disk is needed; no media is permanently stored. Files pass through the server to the browser, which uses a streamed save-file writer where supported or its native download manager. No full-video JavaScript blob is allocated. Large transfers consume outbound bandwidth and may incur costs.
- **Logging/privacy:** the Docker start command disables Uvicorn access logs. Audit Render/edge/provider logs and retention separately; capability URLs and source URLs must not be logged in custom telemetry. Never log raw provider errors or request bodies.
- **Timeouts/proxies:** ensure ingress timeouts support configured transfers. A platform or ingress disconnect can abort a stream even below application limits. The streamed save-file path aborts incomplete staged files. In the native-manager path, the browser owns progress/failure reporting; the page only reports handoff, never completion. Test real mobile/desktop download-manager behavior before launch.
- **Dependency maintenance:** no extraction fallback is active in Phase 3. Retained legacy worker dependencies still need reviewed updates/security checks; the application never self-updates. Official APIs/OAuth need separate reviewed implementation before enabling capabilities.
- **Health is liveness only:** a green health check does not imply any platform is reachable or that content is authorized/downloadable.
- **TLS and network:** use Render's HTTPS URL. Add infrastructure egress controls and edge-level abuse protection where available. Do not expose the internal loopback egress proxy or enable unreviewed extractor plugins/network backends.

## Audit evidence and remaining checks

See [the final audit](AUDIT.md) for exact local test results and limitations. Native attachment transport has been exercised in desktop headless Chromium and Android-emulated Chromium, **not on physical Android devices or all desktop browsers**. The save-picker path has contract tests, not a real OS save-dialog certification. There is no new evidence that any social platform successfully downloads. Docker is not available in this sandbox, and no Render deployment has been performed.

Production adds HSTS (for HTTPS clients), anti-framing, nosniff, referrer policy and a limited CSP (`base-uri`, `object-src`, `frame-ancestors`); it intentionally does not disable existing inline styles/locale initialization. Development previews remain embeddable. Keep the single-worker shutdown command, now with a 15-second graceful-shutdown ceiling; unfinished transfers can be interrupted on redeploy and must not be treated as completed.

## Local Docker check (optional)

```sh
docker build -t downly .
docker run --rm -p 8000:8000 --env-file .env \
  -e DOWNLY_SERVE_FRONTEND=true -e DOWNLY_ENVIRONMENT=production downly
```

Docker must be available locally. The project can also be tested without Docker using the production-style command in README.md. No successful container build or Render deployment is implied until you run and verify it in that environment.

## Optional Phase 3 operator catalog

No catalog is required for the safe default mode: valid platform links fail clearly and show official alternatives. To enable approved originals only, securely provision a readable private catalog at `DOWNLY_AUTHORIZED_CATALOG_PATH` and set `DOWNLY_AUTHORIZED_MEDIA_HOSTS` to exact independent HTTPS hosts. These are server-only settings, not frontend variables. Follow [the grant setup/revocation guide](PLATFORM_INTEGRATIONS.md); never commit real grants, bake signed media URLs into an image, or expose catalog content via static assets. No new disk/service/paid plan is provisioned by this change.

## Phase 4 controlled beta gates

Review [the deployment audit/environment inventory](PHASE4_DEPLOYMENT_AUDIT.md) and [security results/remaining gates](PHASE4_SECURITY_REVIEW.md) before explicitly approving a deployment. No paid Render deployment is performed automatically by this work. The new GitHub Actions container job builds an image only; it never publishes/deploys/provisions a service.

Use a private **absolute** catalog path readable by the non-root runtime; only regular files (including secret-file symlinks) are supported, not named pipes/devices. The Blueprint deliberately leaves authorized hosts empty until the operator provisions real approved originals. Same-origin `DOWNLY_CORS_ORIGINS=[]` is correct; add only actual reviewed frontend origins if deliberately separating hosting.

After approval and an actual deployment, run `python scripts/smoke_beta.py --origin https://YOUR_ACTUAL_BETA_ORIGIN`, verify host/grant/download behavior and resource usage, and complete [the Redmi 9/Chrome checklist](ANDROID_BETA_TESTING.md). Do not substitute local/CI/emulated success for these deployment/device gates. A beta link alone is not access control; use only public-distribution grants.
