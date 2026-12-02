# Phase 3 — platform integration contracts

## What is implemented (and what is not)

DOWNLY now has **four independent adapters** in `backend/app/integrations/`:

| Module / adapter                    | Recognized content URLs                                                                                                        | Permitted implemented operation                                                                               | Official alternative                                                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `youtube.py` / `YouTubeAdapter`     | Watch URLs, youtu.be, Shorts, Live and Embed URLs with an 11-character video ID                                                | Reviewed creator-/licensor-provided original files on independent hosting; no YouTube player media extraction | [YouTube Studio](https://studio.youtube.com/) for your own uploads; ask the creator for an original                                            |
| `tiktok.py` / `TikTokAdapter`       | `@creator/video/ID`; vm/vt and `/t/` short links are recognized but cannot be resolved here                                    | Reviewed authorized originals only; no TikTok page scraping or watermark processing                           | [TikTok](https://www.tiktok.com/): use Save video where the creator/platform enables it, or ask the creator                                    |
| `instagram.py` / `InstagramAdapter` | `/p/`, `/reel/`, `/reels/`, `/tv/`, `/stories/creator/ID`                                                                      | Reviewed authorized originals only; no private account access, Instagram login or Graph media fetching        | [Meta Accounts Center](https://accountscenter.instagram.com/info_and_permissions/) for your own information, or request the creator's original |
| `facebook.py` / `FacebookAdapter`   | Watch/video.php numeric IDs, creator/videos, Reels; fb.watch and share/v or share/r are recognized but cannot be resolved here | Reviewed authorized originals only; no page scraping, private video fetching or Graph media fetching          | [Meta Accounts Center](https://accountscenter.facebook.com/info_and_permissions/), official creator tools, or the owner's original             |

**No official platform API connector/OAuth flow is implemented or configured in this phase.** No app approvals, credentials, access tokens, platform permissions or live integration success are implied. The implemented explicitly authorized integration is an **operator-controlled catalog of public original-file grants**, not a general-purpose platform downloader. A catalog entry does not magically authorize a platform extraction operation.

With the shipped default configuration, recognized direct links fail with `integration_unavailable` and no download options. Short links needing platform resolution fail with `operation_not_supported`. Unsupported URL shapes fail with `unsupported_url`. A public link or the user's consent checkbox is never enough to enable a download.

The former Phase 2 arbitrary platform-page yt-dlp job path is **no longer called by the application**. `extract_worker.py` and the extraction helpers remain for historical regression coverage, with their pinned dependency; they are not adapters and are not a fallback. Existing job polling, expiration, bounded streaming, rate limits, and EN/AR UI remain in use.

## Adapter architecture

- `base.py`: immutable `ContentRef`, strict per-platform recognition contract, common capability/error shape, authorization/metadata methods shared by inheritance.
- Each of the four modules owns its exact supported hosts, URL patterns, content identity, official alternative and API documentation URL. Other subdomains, profiles, search pages and ambiguous duplicate identity parameters are rejected. Recognizing a URL does not assert that the referenced content is a video, public, available or downloadable.
- `__init__.py`: registry and `recognize`, `analyze`, `reauthorize`, `capabilities` functions. Jobs use this registry exclusively. Adapters can override `analyze`/`authorize` for a future reviewed integration without changing the streaming/UI contracts.
- `catalog.py`: the implemented authorized-original integration. It validates a private operator catalog, exact content-ID match and current grant, then performs a real guarded HEAD request. Only reviewed catalog metadata plus a measured positive Content-Length produces a format. Accessibility means **the independently hosted authorized original is accessible**, not that a platform account/post is accessible. No claim is made about the latter.
- Before each download, the catalog is re-read: missing, expired, revoked, ambiguous or media-URL-changed grants deny access before any GET. The job's TTL is checked again after asynchronous authorization. Existing exact-length streaming enforces the actual GET response and cleans up failures.
- `GET /api/platforms` and `POST /api/platform-capabilities` expose capabilities without making network requests or revealing grants, signed original URLs or rights documents.

## Provision an explicitly authorized original (operator only)

This is for originals whose creator/rightsholder explicitly permits **public downloading through this service** and whose independent hosting terms permit this use. It is **not suitable for private/member-only/per-user files**: DOWNLY has no user-account authorization. Do not enter a platform playback/CDN URL, restricted source, copied cookie, account token, or a file obtained by bypassing platform rules.

1. Verify the creator's identity/control and original file, and obtain a grant that covers DOWNLY public distribution, applicable territories/time period, copyright and hosting terms. Record the evidence out of band. Neither the checkbox nor the software verifies legal rights for you.
2. Put the original muxed non-DRM MP4/WebM/MOV file on an independent approved HTTPS host you control or are authorized to use. Preserve it unchanged; DOWNLY does not remove watermarks, transcode, merge tracks or strip copyright information.
3. Verify its actual title/duration/container/audio-video properties, and that an anonymous HEAD and GET return the allowed media type and positive Content-Length without authentication or compression.
4. Create a **private JSON catalog**, outside the repository and served frontend. Set `DOWNLY_AUTHORIZED_CATALOG_PATH` to its absolute path and `DOWNLY_AUTHORIZED_MEDIA_HOSTS` to an exact lowercase-host JSON array. Host wildcards, URL-shaped host entries and arbitrary client host selection are not accepted. Redirect destinations must also be explicitly approved HTTPS hosts and cannot be recognized platform hosts.
5. Review privacy, permissions, expiry and usage costs. Restart to change environment/host settings. Use atomic file replacement to update/revoke catalog entries; no process restart is needed for grant changes.

Configuration shape only — use your real private file and real approved independent hostname, not these placeholders:

```dotenv
DOWNLY_AUTHORIZED_CATALOG_PATH=/run/secrets/downly-originals.json
DOWNLY_AUTHORIZED_MEDIA_HOSTS=["originals.your-domain.example"]
```

An empty catalog is `[]` and authorizes nothing. Each actual record must have these fields (no extras):

| Field                | Requirement                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `platform`           | `youtube`, `tiktok`, `instagram` or `facebook`                                                                |
| `source_url`         | Supported direct platform content URL; short-resolution-only links are not grant targets                      |
| `media_url`          | Actual independent HTTPS original, exact approved hostname; signed query strings are allowed but kept private |
| `title`              | Actual reviewed title, nonblank, at most 300 characters; no fabricated fallback                               |
| `duration_seconds`   | Actual reviewed finite positive duration; must meet configured duration limit                                 |
| `container`          | `mp4`, `webm` or `mov`; checked against HEAD/GET MIME, not inferred from URL suffix                           |
| `muxed_audio_video`  | Actual JSON `true`; operator attests standalone audio+video/non-DRM original                                  |
| `download_permitted` | Actual JSON `true`; operator has verified permission for this specific distribution                           |
| `audience`           | Must be `public`; no user-specific authorization is implemented                                               |
| `rights_basis`       | `creator_original` or `licensed_original`                                                                     |
| `rights_reference`   | Nonblank private reference to reviewed evidence; at most 500 characters; never returned to clients            |
| `expires_at`         | Integer Unix timestamp; denies new requests when expired                                                      |

Catalog reads are bounded to **1 MiB and 1,000 entries**. Duplicate JSON fields, malformed records, missing/unreadable files and ambiguous duplicate grants fail closed. Filesystem permissions must limit writing to trusted operators; signed media URLs and rights references are sensitive. `.private/` is ignored by Git and the Docker context as a convenience, not a substitute for secure storage. Do not commit a production catalog or bake it into the image. There is deliberately no public catalog upload/edit endpoint.

Grants are public distribution grants, not access to the original user's platform account. Removing/replacing a grant blocks **new** download starts, including old successful jobs. It does not terminate a transfer already admitted, nor delete files already downloaded. A URL/host grant cannot detect if an operator replaces the file at that URL with different bytes: operators must keep approved objects immutable and revoke/rotate URLs when content changes. HEAD/GET MIME validation is not a codec scan or copyright verification.

## Capability API

`GET /api/platforms` returns `{ "platforms": [...] }`, with each adapter reporting:

- `platform`, `recognizedUrlFormats`;
- `officialApiConfigured: false`, `publicPlatformDownload: false`;
- `authorizedOriginalIntegrationConfigured`: presence of catalog path and approved-host configuration, **not health or a matching grant**;
- `configurationStatus`: `not_configured` or `configured_not_verified`;
- `authorizedOriginalDownload`: `unavailable` or `per_grant`;
- `metadata`: `unavailable` or `authorized_catalog_only`;
- `access: checked_per_request`, `permission: operator_verified_grant_required`;
- fixed `officialAlternativeUrl` and `integrationDocumentationUrl`.

`POST /api/platform-capabilities` takes `{ "url": "..." }`. It performs strict adapter recognition only, adds `urlRecognized: true`, `requiresOfficialResolution`, `downloadPermitted: false` and `permissionStatus: not_checked`. It does **not** probe the platform/catalog or grant permission. Use Analyze for per-content authorization/accessibility checks.

## Errors and user experience

| Code                      | HTTP | Meaning                                                                                                       |
| ------------------------- | ---- | ------------------------------------------------------------------------------------------------------------- |
| `unsupported_url`         | 422  | Supported platform, unsupported/malformed content URL shape                                                   |
| `operation_not_supported` | 422  | Short/share link needs resolution not provided by an approved connector                                       |
| `integration_unavailable` | 503  | Catalog/host settings absent, unreadable or invalid integration configuration                                 |
| `permission_required`     | 403  | No unique current public download grant, grant revoked, changed media URL, unapproved host or HTTPS downgrade |
| `content_unavailable`     | 404  | Authorized-original transport failure                                                                         |
| `restricted_content`      | 403  | Original host denies access; no authentication fallback                                                       |
| `source_expired`          | 502  | Original unavailable or invalid media/status/framing response                                                 |
| `temporary_error`         | 503  | Temporary upstream failure                                                                                    |

Other existing size/time/job/rate/security errors remain unchanged. Known failed-job polling still returns HTTP 200 with `status: failed`; its error contains the code. Failed download-options requests preserve the underlying error status. Adapter errors include `platform` and a fixed `officialAlternativeUrl`. They never disclose the private media URL, rights reference, file path, raw upstream errors or credentials.

The existing status panel localizes new errors in **English and Arabic** and offers a fixed official-tools link with platform-specific instructions. It does not render arbitrary server-supplied links. No fake format or download action appears on refusal. The full-file writer/native-manager behavior from Phase 2 remains unchanged.

## Phase 4 beta preparation

See [the deployment audit](PHASE4_DEPLOYMENT_AUDIT.md), [focused review/results](PHASE4_SECURITY_REVIEW.md) and [Redmi 9 testing workflow](ANDROID_BETA_TESTING.md). The beta is not deployed by this task; physical-device results remain unexecuted.

A matching grant whose timestamp has elapsed now returns **`authorization_expired` (403)**; missing/revoked grants still return `permission_required` (403). This does not expose previous private grant contents. Unexpected internal failures use `server_error` (500). Browser-side `download_cancelled` distinguishes a cancelled picker/staged transfer; native-manager cancellation remains visible in Chrome Downloads, not detectable by this page.

Production catalog paths must be **absolute**. The reader accepts only regular files (including a private secret-file symlink to a regular file), rejects FIFO/device inputs, and retains the existing byte/record/schema caps. The operator-only generator and new `test_phase4_end_to_end.py` verify a genuinely generated/decoded H.264/AAC original through the application with test-controlled external transport; they are not platform/TLS/Render/device certification.

## Future official API integrations

Review each platform's current documentation, app review, account types, scopes, API versions and terms before implementing a connector. Official metadata access alone must never imply download permission or authorize extracting player streams.

- YouTube: [Data API](https://developers.google.com/youtube/v3). Do not interpret a metadata API response as a media-download grant; keep creator originals separate.
- TikTok: [Developer platform](https://developers.tiktok.com/). Only expose operations permitted by the approved product/scopes; no watermark-free extraction fallback.
- Instagram: [Instagram Platform](https://developers.facebook.com/docs/instagram-platform/). Explicit account/media permissions, app approval and current supported account types need implementation and verification.
- Facebook: [Graph API](https://developers.facebook.com/docs/graph-api/). Respect page/account ownership, access scopes and per-operation permission; no session scraping.

These links are starting points, not a claim that any current official API grants general video downloading. No OAuth/account connector is silently simulated. Future connectors need server-side credential storage, user/account binding, scope/expiry/revocation checks, least privilege and contract/live tests before enabling capabilities.

## Validation and limitations

Automated tests cover all four parsers, host spoofing, profile/unsupported shapes, short-link refusal, no-extractor fallback, per-grant originals, HEAD accessibility/framing/status, catalog schema/size/duplicate/expiry failures, HTTPS/redirect allowlists, revocation, changed-URL rejection, expiry during authorization, API capability/error contracts and EN/AR official-alternative rendering. All successful upstream responses in the test suite are explicitly labeled fixtures; none is live-platform evidence.

No real creator catalog, platform credentials, approved platform app, authorized live original or physical-device test was provided. Do not claim live platform/API integration success. Docker/Render have not been built/deployed here; the existing **paid Render starter plan remains unchanged**, and no paid service has been provisioned. Phase 2 launch limitations still apply; see [the historical audit](AUDIT.md).

### Executed Phase 3 checks

- Backend: **242 tests passed** (including 81 new integration tests); Ruff lint and format passed. One pre-existing Starlette TestClient/httpx deprecation warning remains.
- Frontend: **81 tests passed across six files**; TypeScript, ESLint, Prettier and production build passed.
- Browser: **four controlled native transport cases passed** (complete SHA-256/truncated failure/resource release in desktop Chromium and Android emulation), plus **eight production-built EN/AR UI cases** at 320/390/768/1440 px. The new refusal-panel checks use an explicit negative HTTP fixture, verify fixed official links rather than untrusted error URLs, and check overflow/direction/menu/consent/no JavaScript exceptions. These are not live platform or physical-device claims.
- Actual local production HTTP smoke: built index/health, four platform descriptors and four URL capability recognitions passed. A real default-mode analysis job failed with `integration_unavailable`, returned no metadata/options, and preserved the official alternative in the options error. This checks honest refusal, not upstream download success.
- `git diff --check` passed. Docker build, Render deployment, official platform app/OAuth access and a live creator-original download remain unverified.

Run the standard commands in README.md. The optional `npm run test:browser` requires Chromium, the explicitly test-only `backend/tests/browser_transport.py` server and `FRONTEND_AUDIT_URL`; reproduction is documented in the historical audit. The fixture's permission and upstream stand-ins are confined to tests and are not copied into the production image.
