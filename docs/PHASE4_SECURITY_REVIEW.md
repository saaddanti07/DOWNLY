# Phase 4 — focused security and beta release review

Date: 2026-12-02. Scope: active Phase 3 adapters/authorized originals, existing guarded streaming/jobs, production configuration, generated-media application E2E, beta UI and Android workflow. This is a code/regression review, **not a formal penetration test or unconditional production certification**.

## Changes and preserved boundaries

- No platform scraper/API/OAuth connector was enabled. The four adapters still fail closed without a valid operator-reviewed public original-file grant. Public visibility, source identity and the user's declaration are not download authorization.
- Existing SSRF, pinned DNS/special-network exclusions, independent HTTPS original-host/redirect policy, cookie rejection, body/file/deadline/admission/rate limits and exact-length EOF guard remain in force.
- Catalog reads now reject FIFO/device/directory inputs without waiting for a FIFO writer; only regular files are read, with the existing 1 MiB/1,000-record cap. A private secret-file symlink to a regular file remains supported. Production catalog paths must be absolute. Exact approved-host settings now reject malformed DNS labels, uppercase/wildcard/URL/literal-IP entries.
- Existing grants past their expiry return distinct `authorization_expired` (403). Missing/revoked/changed-URL grants remain `permission_required` (403), without revealing previous private grant details. The API returns generic `server_error` (500) for unexpected exceptions, never raw exception text.
- Liveness reports the beta channel and returns 503 once the job manager is closing. Resolver close runs in `finally` even if job shutdown fails. Health does not probe media hosts/catalogs or imply a platform is working.
- Staged file transfers report actual written bytes, expose cancellation, check aborts between bounded writes and distinguish local storage failures from network failures. Picker cancellation is explicit. No Blob buffering, fabricated progress or pre-verification saved message was added. Native-manager completion/cancellation remains outside page control.
- Render remains **PAID `starter`**, one instance/one worker. Blueprint now explicitly records default global API admission and empty original hosts; no plan change, service creation, deployment or new paid infrastructure.

## Focused verification matrix

| Concern                                    | Implementation / evidence                                                                                                              | Remaining caveat                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| SSRF/private/metadata IPs                  | `security.py`, guarded proxy, security/egress regression tests                                                                         | Infrastructure must not route public IPs to internal services; add egress firewall when available                   |
| DNS rebinding/special/NAT64/transition IPs | All answers validated; pinned sockaddr; bounded native DNS leases                                                                      | libc DNS cannot be interrupted portably; bounded slots can remain held until OS returns                             |
| Original HTTPS/approved hosts              | Catalog validation and every redirect hop in `open_public_stream`                                                                      | Operator must approve genuinely independent original hosting, not a copied platform playback URL                    |
| Redirect credentials/host changes          | Per-hop scheme/host checks before send; no auth/cookies/referrer; redirect bodies closed                                               | Actual deployment/CDN redirect/TLS chain still needs live verification                                              |
| CORS                                       | Same-origin `[]`; explicit-origin allow/deny regression                                                                                | CORS is not authentication; public grants must be public                                                            |
| Body/source limits                         | 8 KiB request body, strict schemas/URL length                                                                                          | Edge-level slow-client/distributed abuse controls still needed                                                      |
| File/MIME/framing                          | Positive single Content-Length, canonical container/MIME, no encoded/ranged/chunked ambiguity, exact EOF/final-byte guard              | MIME is not an independent codec/copyright scan; approved objects must remain immutable                             |
| Timeouts                                   | Analysis envelope, sockets, stream and ASGI-send deadlines                                                                             | Ingress/mobile OS may interrupt earlier; local file I/O cannot be forcibly cancelled by asyncio                     |
| Admission/rates                            | Global requests, bounded jobs/analyses/transfers, duplicate active same-format prevention                                              | Not distributed. Empty proxy trust can conservatively share client buckets behind ingress                           |
| Shutdown/cancellation                      | Task tracking, purge cleanup leases, managed response finally-release, closed proxy sockets                                            | Accepted server jobs may finish after client polling stops; native browser downloads are independent                |
| Storage/filesystem                         | No API file browsing/upload/path parameter; trusted private catalog only; regular-file bounded read                                    | Trusted operators control catalog path/content; use local readable files, not blocking/network filesystems          |
| Temporary media                            | App never writes media; generated/received test videos in test-owned directories, teardown verifies cleanup                            | Browser/OS can retain partial files; generator outputs are intentional operator files to delete manually            |
| Secret handling                            | No secrets in source changes; `.env*`/`.private/` excluded; private rights/media URL not serialized; no outbound cookies/auth/referrer | Do not enable HTTPX/httpcore debug/INFO request logging; review Uvicorn/edge/provider logs and retention separately |
| Honest metadata                            | Required reviewed title/duration/grant + actual HEAD length, never fallback sample results                                             | Catalog is a trusted human-reviewed integration, not automated legal rights verification                            |
| Genuine playability                        | Generated H.264/AAC file → real app → received exact bytes/hash → full audio+video decoder pass                                        | External HTTP/DNS transport is test-controlled. This does not certify Chrome/Redmi hardware playback                |

No production security check was disabled to make the playable test pass. Test-only external HTTP transport and public DNS fixtures are isolated to pytest. They do not reconfigure production guards or turn on local/private media access. Existing tests separately exercise SSRF/redirect/proxy behavior. The production image does not copy `backend/tests`, scripts, test FFmpeg dependencies or private test media.

## Exact executed local checks

| Check                                                                   | Result                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full backend `python -m pytest -c backend/pyproject.toml backend/tests` | **264 passed**, one existing Starlette TestClient/httpx deprecation warning                                                                                                                                                                           |
| New `backend/tests/test_phase4_end_to_end.py` alone                     | **22 passed**, same warning; includes actual generated and fully decoded H.264/AAC bytes                                                                                                                                                              |
| Frontend `npm test`                                                     | **87 passed**, six files                                                                                                                                                                                                                              |
| `npm run typecheck`                                                     | Passed                                                                                                                                                                                                                                                |
| `npm run lint`                                                          | Passed                                                                                                                                                                                                                                                |
| `npm run format:check`                                                  | Passed                                                                                                                                                                                                                                                |
| `ruff check backend scripts`                                            | Passed                                                                                                                                                                                                                                                |
| `ruff format --check backend scripts`                                   | Passed                                                                                                                                                                                                                                                |
| `npm run build`                                                         | Passed                                                                                                                                                                                                                                                |
| `git diff --check`                                                      | Passed                                                                                                                                                                                                                                                |
| Actual local production-style Uvicorn + `scripts/smoke_beta.py`         | Passed: index/beta health, disabled docs/OpenAPI, API 404, capabilities, consent/unsafe-URL/CORS rejection                                                                                                                                            |
| Optional Chromium audit                                                 | **4 controlled transport cases + 8 production-built UI cases passed**; desktop + Android emulation, byte hash/truncation/resource release, EN/AR 320/390/768/1440, BETA, consent, official refusal links, direction/menu/no overflow/no JS exceptions |

Playability E2E reproducibility:

```sh
python -m pip install -r backend/requirements-dev.txt
python -m pytest -c backend/pyproject.toml backend/tests/test_phase4_end_to_end.py -v
```

This is a complete **application-level** grant → validation → accessibility → analysis → options → byte stream → file decode flow. Only external DNS/HTTP is test-controlled; it is not a real upstream TLS/CDN/deployment test. Expired/revoked/unauthorized/redirect/unavailable/truncated/late-failure paths, retries, TTL/store/transfer/file cleanup, configuration, regular-file/symlink/FIFO behavior, CORS and generic errors are included. FFmpeg is a pinned **development-only** wheel dependency, not a production converter.

Local HTTP reproduction after `npm run build` and documented production startup:

```sh
python scripts/smoke_beta.py --origin http://127.0.0.1:8000
# After an explicitly approved real deployment only:
# python scripts/smoke_beta.py --origin https://YOUR_ACTUAL_BETA_ORIGIN
```

Browser reproduction uses `npm run test:browser`, compatible Chromium, the test-only transport fixture and `FRONTEND_AUDIT_URL`, as documented in `docs/AUDIT.md`. Neither non-media native transport fixtures nor negative UI error fixtures are platform-success evidence.

## Separate execution environments

- **Local sandbox:** results above. No Docker executable was available, so no local container build/run was performed.
- **GitHub Actions:** workflow includes frontend checks, backend/playable tests and a new **build-only** Docker job (no image publication/deploy). Check the Phase 4 PR's checks for the exact commit/run; earlier green Phase 3 checks do not validate Phase 4. Remote status is reported separately at delivery, not inferred from local results.
- **Render:** **not deployed**, no service created/upgraded, no subscription change. Requires explicit approval and real health/static/host/grant/network/load verification.
- **Physical Android/Redmi 9:** **not executed**. The prepared guide/checklist has intentionally blank/unrun results. Emulation and FFmpeg decode are not physical-device acceptance.
- **Official platform APIs/live originals:** no API connector or live permitted original-host success verified. Public platform-page downloading remains unavailable.

## Beta release gates and remaining risks

1. Explicit deployment/cost approval; actual container/Render health/static/restart/ingress smoke. Review the new Docker CI job, do not assume its result.
2. Approved public synthetic/owned original, actual independent HTTPS hosting, valid reviewed grant and private readable absolute catalog path. No private/per-user files: there are no user accounts, and a secret beta link is not an access-control boundary.
3. Actual Redmi 9 Chrome EN/AR acceptance, completed file size/hash/playback, native cancellation, backgrounding and interruption/retry. Block if partial files appear successful.
4. Measure peak RSS/load/bandwidth/costs on the approved single instance. Catalogs and requests are bounded but this is not a capacity benchmark; do not enable extra workers/instances/autoscaling. A future shared job store/queue/Redis-style distributed limits and coordination are needed before multi-instance deployment, not provisioned here.
5. Replace placeholder contact/policy addresses and review rights/copyright/privacy/abuse processes before inviting external users. Edge abuse protections, ingress rate identity, logging/retention and dependency patching require ongoing operator review.
6. Grant removal/expiry stops **new** requests, not already admitted transfers or saved copies. Operators must use immutable original objects and revoke/rotate URLs when content changes. A browser cancellation racing a completed save cannot recall local bytes.
7. Production CSP is deliberately limited to preserve existing styles/locale initialization; it is not a complete script/style allowlist. No formal pentest, full accessibility audit, broad browser matrix or sustained mobile-memory benchmark was executed.

**Verdict:** prepared for controlled beta review and an explicitly authorized deployment attempt, not an unqualified beta-release sign-off. Deployment, real-device acceptance, real hosting/grant verification and operational/policy gates remain manual blockers.
