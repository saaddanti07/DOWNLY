# Security model and operational limits

This is a restrictive public-source utility, not an authenticated social-media client, rights-verification service, or access-control bypass tool.

## Inbound policy

- Strict JSON models; unknown fields rejected. No password, cookie, browser-profile, arbitrary headers, extractor arguments, or API-key input fields.
- HTTP/HTTPS only. No URL userinfo, control characters, backslashes, nonstandard ports, or local hostnames. Platform detection uses exact domains or a dot-delimited subdomain suffix.
- Input syntax/public-DNS validation does not imply content existence, permission, or a downloadable format.
- Permission must be explicitly confirmed before analysis. False confirmation is prohibited, but the application cannot independently establish ownership or license terms.
- 8 KiB JSON body cap is enforced before parsing, including chunked bodies.
- Same-origin browser API calls; CORS is closed by default and never enables credentials. Do not configure wildcard origins for production.
- Titles and messages are rendered as escaped React text, never HTML. Download routes/IDs and format types are validated by the frontend at runtime.

## SSRF defenses

1. Submitted URLs have a supported platform hostname. All DNS answers must be globally routable; any mixed public/private answer rejects the request.
2. Private, loopback, link-local (including cloud metadata), unspecified, reserved, multicast, shared-address-space and IPv4-mapped/transition addresses are excluded.
3. Actual extraction and transfer connections go through a **private, authenticated, per-operation egress proxy** bound only to loopback. It is not an API route or an exposed open proxy.
4. For every new outbound connection the proxy resolves the destination, validates **all** answers, and connects to a validated **sockaddr** directly. There is no second name lookup between the check and connect. All redirects must pass through the same policy.
5. HTTP forwarding is parsed by the proxy; HTTPS uses a validated, pinned CONNECT tunnel on port 443, preserving upstream TLS certificate verification. Plain HTTP is limited to port 80. Arbitrary CONNECT ports are denied.
6. The worker's Python socket guard permits direct TCP connections only to its assigned proxy port. Plugins, external processes, remote components, JS runtimes, cookie jars, `.netrc`, browser-cookie imports and user-site/PYTHONPATH are disabled or excluded. The subprocess receives a minimal environment, then clears it, rather than inheriting deployment secrets.
7. The media route accepts only a job/format capability, never an arbitrary URL, and rechecks DNS at transfer time. CDN URLs are kept server-side. Redirect bodies are not buffered; redirect count is bounded.

Application defenses are **not an OS sandbox for arbitrary hostile Python code**. The installed extractor is trusted, pinned dependency code. Do not install plugins or optional network backends that could bypass the Python socket guard. Keep the container/dependencies patched, run as non-root (Dockerfile does), restrict outbound network access at infrastructure level where possible, and exclude internal networks/metadata endpoints with an egress firewall too. Infrastructure routing must not map public destinations to sensitive internal services.

Direct literal IPv6 source URLs are conservatively rejected by URL syntax policy; public IPv6 DNS answers for allowed hostnames are supported. No custom ports or generic/direct-file source platforms are enabled.

## Authentication, DRM and privacy

- No social account login or user/session cookie import. Anonymous upstream Set-Cookie values are rejected too. Requests cannot supply authorization/cookie headers.
- No DRM-capable formats, geo-bypass, challenge solvers, external JS runtimes, merging, manifests, live sources or separate-track downloads.
- Public source/CDN HTTP requests do not establish permission. Rights remain the user's responsibility; respect source/provider restrictions.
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

The actual download response must declare a positive size within policy. Streaming enforces byte limits regardless of metadata. Invalid/oversized/unknown-size formats are excluded. Once headers are sent, an upstream error necessarily aborts the stream; clients must treat interruption as failure, not a complete file. The browser buffers a completed blob before saving, so choose a file limit suitable for mobile memory.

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
