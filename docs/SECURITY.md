# Security model and operational limits

This is an explicitly authorized public-original utility, not an authenticated social-media client, independent legal rights-verification service, or access-control bypass tool. **Phase 3 no longer calls platform-page extraction/yt-dlp from jobs or HTTP routes.** Four adapters and an operator-controlled original-file catalog replace that path; see [the integration trust boundary](PLATFORM_INTEGRATIONS.md). Any legacy worker-specific descriptions below apply only to retained regression code, not the active production path.

## Inbound policy

- Strict JSON models; unknown fields rejected. No password, cookie, browser-profile, arbitrary headers, extractor arguments, or API-key input fields.
- HTTP/HTTPS only. No URL userinfo, control characters, backslashes, nonstandard ports, or local hostnames. Platform detection uses exact domains or a dot-delimited subdomain suffix.
- Input syntax/public-DNS validation does not imply content existence, permission, or a downloadable format.
- Permission must be confirmed before analysis, but that checkbox is not a grant. A trusted operator must independently verify and provision a current public original-file grant; malformed/missing/expired/ambiguous grants deny access. No public grant-upload endpoint exists.
- 8 KiB JSON body cap is enforced before parsing, including chunked bodies.
- Same-origin browser API calls; CORS is closed by default and never enables credentials. Do not configure wildcard origins for production.
- Titles and messages are rendered as escaped React text, never HTML. Download routes/IDs and format types are validated by the frontend at runtime.

## SSRF defenses

1. Submitted URLs have a supported platform hostname. All DNS answers must be globally routable; any mixed public/private answer rejects the request.
2. Private, loopback, link-local (including cloud metadata), unspecified, reserved, multicast, shared-address-space and IPv4-mapped/transition addresses are excluded.
3. Original accessibility probes and transfer connections go through a **private, authenticated, per-operation egress proxy** bound only to loopback. It is not an API route or an exposed open proxy.
4. For every new outbound connection the proxy resolves the destination, validates **all** answers, and connects to a validated **sockaddr** directly. There is no second name lookup between the check and connect. All redirects must pass through the same policy.
5. HTTP forwarding is parsed by the proxy; HTTPS uses a validated, pinned CONNECT tunnel on port 443, preserving upstream TLS certificate verification. Plain HTTP is limited to port 80. Arbitrary CONNECT ports are denied.
6. The worker's Python socket guard permits direct TCP connections only to its assigned proxy port. Plugins, external processes, remote components, JS runtimes, cookie jars, `.netrc`, browser-cookie imports and user-site/PYTHONPATH are disabled or excluded. The subprocess receives a minimal environment, then clears it, rather than inheriting deployment secrets.
7. The media route accepts only a job/format capability, never an arbitrary URL, and rechecks DNS at transfer time. CDN URLs are kept server-side. Redirect bodies are not buffered; redirect count is bounded.

Application defenses are **not an OS sandbox for arbitrary hostile Python code**. The installed extractor is trusted, pinned dependency code. Do not install plugins or optional network backends that could bypass the Python socket guard. Keep the container/dependencies patched, run as non-root (Dockerfile does), restrict outbound network access at infrastructure level where possible, and exclude internal networks/metadata endpoints with an egress firewall too. Infrastructure routing must not map public destinations to sensitive internal services.

Direct literal IPv6 source URLs are conservatively rejected by URL syntax policy; public IPv6 DNS answers for allowed hostnames are supported. No custom ports or generic/direct-file source platforms are enabled.

## Authentication, DRM and privacy

- No social account login or user/session cookie import. Anonymous upstream Set-Cookie values are rejected too. Requests cannot supply authorization/cookie headers.
- No DRM-capable formats, geo-bypass, challenge solvers, external JS runtimes, merging, manifests, live sources or separate-track downloads.
- Public source/original HTTP requests do not establish permission. Operator rights references/expiry and public audience are required. Grants are checked again before downloads; there is no platform-account authorization or private/per-user grant support. Operators must keep approved originals immutable and are responsible for legal verification.
- No permanent media files, metadata cache, browser-cookie files, or extraction configs are written. Linux workers cannot write regular output files through the extraction path.
- Short-lived jobs contain source URLs, metadata and CDN URLs in process memory; they expire from creation (default 600 seconds, with a cleanup sweep every 5 seconds) or vanish on restart.
- High-entropy job IDs are bearer capabilities. There is no public job listing. This avoids enumeration; it is **not user-account authorization**. Do not share or log these IDs.
- API responses use no-store and no-referrer. The application does not intentionally log source URLs or raw extractor diagnostics; unexpected exception logs still require review. Uvicorn access logs are disabled in the supplied start command. Review Render/edge/provider access logs and retention separately; do not assume they contain no request paths.

## Defaults

| Limit                                                  | Default                                             |
| ------------------------------------------------------ | --------------------------------------------------- |
| Source URL / JSON body                                 | 4096 characters / 8192 bytes                        |
| Metadata extraction deadline                           | 45 seconds                                          |
| Metadata proxy wire budget                             | 16 MiB total, both directions                       |
| Worker Linux address-space / CPU limit                 | 384 MiB / 35 CPU seconds                            |
| Worker open file descriptors / regular output filesize | 64 / 0 bytes                                        |
| Proxy active connections / connections per operation   | 8 / 80                                              |
| Socket timeout                                         | 10 seconds                                          |
| Metadata + eligibility total deadline                  | extraction timeout + 5 seconds                      |
| Source duration                                        | 1800 seconds                                        |
| File size                                              | 100 MiB                                             |
| Download wall deadline                                 | 120 seconds (proxy also bounds pre-header activity) |
| Pending/running analysis jobs                          | 2                                                   |
| Simultaneous downloads                                 | 3                                                   |
| Retained jobs / TTL                                    | 200 / 600 seconds                                   |
| General API requests / analyses / downloads            | 120 / 5 / 10 per minute per client                  |

Metadata bytes are a **wire** budget; worker address-space limits also bound decompression/parsing overhead on Linux. Linux resource limits are additional to the parent's hard timeout, not a complete container isolation mechanism. Failed/timeout workers are terminated and awaited. Limits can cause a source to fail even when it is otherwise public and authorized. Size/processing failures are not replaced by demo results.

The actual download response must declare a positive size within policy. Streaming enforces byte limits regardless of metadata. Invalid/oversized/unknown-size formats are excluded. Once headers are sent, an upstream error necessarily aborts the stream; clients must treat interruption as failure, not a complete file. The browser no longer builds a full-video JavaScript blob. It uses an abortable staged file writer when supported, or the native download manager otherwise. Only the former has application-observable completion; a native handoff is never labeled as success. Native download managers may leave a partial temporary file after failures; that is not a completed media download.

## Rate limits and deployment topology

The current job store, capacity counters and sliding-window limiter are bounded **in-memory, single-process** implementations. Jobs and limits reset on restart. Use one process/instance; add Redis/durable jobs/queue and distributed limits before scaling. The Render blueprint uses one instance and reduces concurrency for its starter plan. Multiple users behind one NAT share a client budget.

The limiter normally keys the TCP peer address and ignores X-Forwarded-For. Behind a reverse proxy, that can intentionally collapse users into the proxy's bucket (safe but conservative). If real per-client limits are needed:

- Set `DOWNLY_TRUSTED_PROXY_CIDRS` to a JSON array of the **actual trusted ingress CIDRs**.
- Keep Uvicorn `--no-proxy-headers`; the middleware validates the peer and peels only configured trusted hops from the **right** of X-Forwarded-For.
- Ensure your ingress overwrites or correctly appends the forwarding chain and that attackers cannot connect through a trusted-network side path.
- Never set a universal trust range. Validate the behavior from the deployed host, including forged forwarding headers.

Limiter maps fail closed at 10,000 active client/category buckets. Expired entries are removed opportunistically. Configure edge limits, connection/body-read timeouts and abuse monitoring as well; application limits alone do not protect against distributed denial of service.

## Before exposing publicly

Test real authorized samples from your deployment network, rejected/private/oversized inputs, upstream redirects, job expiry, concurrent requests, interrupted downloads, and cold starts. Update dependencies through reviewed changes and re-run tests. Obtain appropriate legal/security review and replace placeholder contact details. This document describes implemented defenses and known constraints, not a guarantee of perfect security or platform availability.

## Final-audit hardening

- Native DNS work is bounded independently of async timeouts: four request/format-check workers with no unbounded waiting queue, plus eight process-wide native lookup leases shared with proxy DNS calls. A timed-out libc lookup cannot be interrupted portably and retains its lease until the OS returns. Saturation fails closed with 503 rather than admitting endless replacement work.
- NAT64 translation ranges and special address allocations are explicitly excluded independently of Python patch-level `ipaddress` tables. DNS-to-sockaddr pinning and all existing private-IP restrictions remain in force.
- A process-wide 32-request API admission ceiling (configurable) supplements per-client limits, transfer limits and analysis-worker limits; real GET health remains available. Expired jobs retain their worker lease until cancellation cleanup actually finishes. Shutdown joins tracked analysis and transfer tasks.
- Proxy teardown closes owned client/upstream sockets immediately and stops its listener off the event loop. Native DNS system calls can outlive proxy cancellation, but their global admission is bounded.
- Ambiguous/duplicate/invalid Content-Length, transfer-encoding/partial responses, compressed responses, mismatched MIME/container, nonfinite/ill-typed metadata, and unexpected status codes fail closed. MIME and filenames are canonical server choices, not upstream-supplied strings. No increase to the payload size limit; the separate wire allowance scales slightly for TLS overhead at the largest configured file sizes.
- Streaming verifies exact payload length, keeps at most bounded chunks plus a one-byte EOF guard, and releases connections/slots even before first iteration or during slow-client sends. Duplicate transfers of the same job/format receive 409.
- `Cache-Control: no-store`, nosniff and no-referrer cover early API errors and CORS responses. Production adds HSTS and anti-framing plus a limited CSP; CORS origin configuration rejects wildcards/credentials/paths, and invalid environment names fail startup rather than accidentally enabling development docs. The CSP is deliberately not a complete script/style allowlist, to preserve existing styles and locale bootstrapping.

These are application defenses and regression tests, not a formal penetration test or a claim that all resource exhaustion attacks are solved. See AUDIT.md for evidence and outstanding real-device, upstream and deployment checks.

## Phase 3 original-file boundary

Catalog files are operator-only, bounded to 1 MiB/1,000 strict records, read off the event loop and never served by the API. Only reviewed title/duration metadata is returned; byte length is measured via HEAD. Rights references, catalog paths and signed original URLs are not returned. Store the catalog outside source control/frontend; protect its write permissions and use atomic replacement. The operator is trusted to attest actual original, standalone non-DRM media and public distribution rights. MIME/length checks do not independently establish copyright or codecs.

Only independent approved HTTPS original hosts are allowed. Each redirect hop must remain HTTPS/on an exact approved host and cannot be a recognized platform host, in addition to the existing DNS-pinned SSRF policy. No arbitrary client URL can select original hosting. Catalog grant removal/expiry or a changed original URL prevents new downloads even from already-succeeded jobs; admitted streams and already-saved files cannot be recalled. Job expiry is checked again after asynchronous reauthorization.

No official API connector, OAuth/account tokens, cookie import, watermark removal or platform scraping fallback is implemented. Capabilities explicitly distinguish URL recognition, configuration presence and per-content permission. Future official connectors require reviewed scopes/terms, secure server-side tokens/account binding and tests before capabilities may enable them.
