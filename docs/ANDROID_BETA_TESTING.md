# DOWNLY controlled beta — Redmi 9 / Android Chrome

**Status: workflow prepared; no physical Redmi 9 or other Android device has been tested by this coding session.** Chromium Android emulation is not physical-device certification. Render has not been deployed by this task. Fill the results below on the actual phone after an explicitly approved deployment.

## 1. Operator prerequisites (before inviting testers)

1. Review `PHASE4_DEPLOYMENT_AUDIT.md`, `PHASE4_SECURITY_REVIEW.md` and the open Phase 4 PR. Approve any Render deployment/cost separately. Existing `starter` is **paid**; no plan change or new infrastructure is required/authorized here.
2. Build/deploy only after explicit approval; verify the actual HTTPS origin, `/api/health`, static assets, disabled `/api/docs` and `/api/openapi.json`, same-origin API and one instance/one worker. Do not give testers localhost, a private sandbox address, an HTTP-only server or a test-only fixture entrypoint.
3. Check `/api/platforms`: all four platforms are recognized; `officialApiConfigured` and `publicPlatformDownload` remain false. The safe unconfigured beta is useful for refusal/error/UI tests, **not successful download acceptance**.
4. To test a successful download, prepare an original you own and explicitly designate for public beta testing. This repository can generate a synthetic pattern/tone without any third-party footage:

   ```sh
   python -m pip install -r backend/requirements-dev.txt
   python scripts/generate_beta_video.py --output .private/beta-test.mp4
   ```

   The command generates one second of H.264 video/AAC audio, decodes both completely, and prints the title, duration, byte count and SHA-256. It refuses to overwrite an existing file. `.private/` is ignored by Git/Docker; this is a local **test tool**, not a server transcoder. Keep the printed expected size/hash for comparison. A decoder check is not a Redmi playback test.

5. Host that exact file on an independent approved **public HTTPS** host you control/are licensed to use. Check anonymous HEAD/GET, allowed MIME and exact length. Do not change DNS/SSRF/host checks to use a private LAN URL. Do not use a user's private footage or a scraped platform/CDN URL.
6. Associate it with a genuine source link for content you control (e.g. publish the synthetic clip yourself using official creator tools), then provision a reviewed public grant according to `PLATFORM_INTEGRATIONS.md`. The automated tests use a synthetic platform identity without contacting a platform; do not represent that identity as a verified real post. Record rights evidence privately, choose a short expiry, set the approved host and a private absolute catalog path readable by the runtime user. Never put signed media URLs, rights evidence or passwords in frontend config, chat, Git or tester screenshots.
7. Give testers the **platform source URL**, beta HTTPS origin, expected display title/duration/size, and expected SHA-256 via an appropriate trusted channel. Do not share job capability URLs. Share the direct original URL only with operators who need it.
8. For interruption/cancellation tests, the one-second sample may finish too fast. Use a larger separately generated synthetic/owned original with accurate metadata and a valid grant, or USB remote-debug network throttling; keep it below the configured 100 MiB limit and 120-second transfer deadline. Do not increase limits or use a third party's media just to test.

A beta URL is not authentication. The application has no tester accounts/access gate. Limit invitations and monitor use, but grant **only public distribution** rights. If a genuinely private closed beta is required, reviewed infrastructure access controls are a release prerequisite; secrecy of the link is not sufficient.

## 2. Open on your Redmi 9

1. Charge the phone, allow several hundred MB free storage, connect to Wi-Fi, update Chrome if supported, and note the actual Android/MIUI/Chrome versions below. Do not assume the phone's versions from its model name.
2. Open **Chrome**, paste the actual deployed `https://...` beta origin in the address bar and load it directly (not in another app's embedded browser). Verify HTTPS has no certificate warning. Never bypass a certificate warning.
3. Confirm the existing DOWNLY design and unobtrusive **BETA** label. Rotate back to portrait; use normal text size first. Try a larger Android font size afterward and record clipping.
4. Use the mobile menu/language control to test English LTR and Arabic RTL. Verify buttons, focus, copied URLs and error text remain readable without horizontal scrolling; video URLs remain LTR.
5. Long-press the URL field → Paste. Also test the Paste button: clipboard permission may be denied; manual paste must continue to work. Do not grant extra browser permissions unrelated to saving/downloading.

## 3. Baseline refusal cases — no authorization shortcuts

- Empty/malformed URL: clear validation message, no job/download option.
- Unsupported platform: clear platform error, no fabricated metadata.
- Recognized but unsupported content/short-link operation: clear explanation/official alternative, no download action.
- Supported direct link with no configured integration: unavailable-integration explanation and correct official tools (YouTube Studio, TikTok, or Meta Accounts Center), no fake format.
- Valid source without a current catalog grant: missing/revoked authorization, distinct from an **expired** existing grant.
- Unchecked permission declaration: validation stops submission. Checking it must **not** make an ungranted file downloadable.
- Repeated Analyze taps: one client submission/loading flow. Editing/resetting while checking stops local polling; the accepted server job may finish within its limits and expires later.

Use only your controlled source/test URLs. Do not probe private networks or another user's private files. Operator/automated security tests cover unsafe destinations.

## 4. Successful authorized-original download

1. Paste the operator-provided controlled source URL, read/check the declaration, tap Analyze once. Confirm loading is real and eventually resolves to the known original title and positive size. This is a separately hosted authorized original, **not extracted YouTube/TikTok/Instagram/Facebook media**.
2. Tap Download once. Determine which path Chrome actually uses:
   - **Native browser download manager (likely on Android):** site says handed to browser, not saved. Open Chrome **⋮ → Downloads**, or the download notification, to observe actual progress/completion. The page cannot show reliable native progress, confirm saving or cancel this transfer. A JSON failure may open a separate tab instead of saving a misleading `.mp4`.
   - **Save-file picker, if provided by this browser:** choose a writable location. Page percentage is actual bytes written to a staged file, not elapsed time. Even 100% transferred is not a success message until EOF/length verification and successful close. Use the page's Cancel download button while pending; cancelling the picker also shows a friendly cancellation message.
3. Do not mark the test passed because a button or notification appeared. In Chrome Downloads/file manager, confirm the file is completed (not `.crdownload`/pending/failed), inspect its size, open it and play **both moving picture and audible tone**. Confirm duration approximately one second for the generator sample.
4. Compare SHA-256 to the operator's value using a trusted existing tool or by transferring the completed file to your computer. If Android only shows rounded size, record that and verify exact bytes/hash on the computer. Do not install an unknown hashing app or upload private files to a hash website.
5. Clean up test downloads after recording results. This is synthetic media; the application does not delete local phone files.

## 5. Mobile failure/retry matrix

- **Slow connection:** use a sufficiently large approved test original and mobile data/USB DevTools throttling. Loading indicators must remain readable; no synthetic progress, full-file JS Blob or early success. A configured deadline may fail a very slow transfer legitimately.
- **Interruption:** turn airplane mode on mid-transfer, or disconnect Wi-Fi/mobile data. Inspect Chrome Downloads for incomplete/failure. On staged saves, expect an abort/error, not Save again. Restore connectivity and explicitly retry/reanalyze as needed; interrupted files must not be treated as verified success.
- **Background/return:** during analysis and a larger transfer, switch to another app or lock the phone, wait, return. Android may suspend the page or network. Accept honest timeout/job expiry/failure; do not accept an invented completion. Native manager may continue independently. Never promise background persistence.
- **Cancel:** native path → cancel in Chrome Downloads/notification. Staged path → page Cancel download or cancel save dialog. Verify no page success after cancellation; a retry should be possible after actual cleanup. Cancellation racing a completed native save cannot recall the file; inspect storage.
- **Repeated taps/retry:** double-tap Analyze and Download. Page blocks duplicate active staged submissions; backend rejects same-format concurrent transfers. Native handoff cannot prevent every sequential browser retry—check/cancel existing Chrome downloads before starting another. Respect 429/503 messages; do not repeatedly retry to bypass limits.
- **Expiry/revocation:** operator expires an existing grant, then reanalyze/Download → expired authorization message. Operator removes/revokes grant → missing/revoked authorization. Neither starts a new GET. Already admitted transfers and saved files are not recalled. Job TTL expiry instead asks for reanalysis.
- **Unavailable original/server error:** operator uses a test-owned unavailable object or a controlled staging failure, never disables production security. Friendly file/network/server messages, no fabricated options or misleading successful save.
- **Small screen/orientation:** portrait, landscape, larger text, keyboard open, EN/AR. Verify no clipped error, hidden cancel control, overlapping BETA badge, scroll lock or accidental form resubmission.

Optional desktop Chrome USB debugging: enable Android Developer options/USB debugging temporarily, connect your own computer, open `chrome://inspect/#devices`, inspect the phone tab, apply network throttling/offline only on the controlled test origin, and disable USB debugging afterward. This helps observe relative API requests and JS errors but does not replace native Downloads/file playback checks. Do not paste console logs containing job IDs/signed URLs.

## 6. Fillable physical-device results

All cells are intentionally unexecuted. Use `Pass / Fail / Blocked`, actual observations and evidence, not estimates.

- Tester/date/timezone: __________
- Actual deployed beta origin / commit: __________
- Device: Redmi 9; Android: ______; MIUI: ______; Chrome: ______
- Network/operator/throttling: __________
- Free storage / font scale / orientation: __________
- Approved test title / bytes / SHA-256 (no private URL): __________
- Download mode observed (native / staged): __________

| ID  | Case                                                   | EN result | AR result | Actual observation / evidence / issue |
| --- | ------------------------------------------------------ | --------- | --------- | ------------------------------------- |
| A01 | HTTPS, BETA, production index/health                   | Not run   | Not run   |                                       |
| A02 | Portrait layout, keyboard, no horizontal overflow      | Not run   | Not run   |                                       |
| A03 | Landscape and increased font size                      | Not run   | Not run   |                                       |
| A04 | Language switch, RTL/LTR, mobile menu                  | Not run   | Not run   |                                       |
| A05 | Manual paste / clipboard denied fallback               | Not run   | Not run   |                                       |
| A06 | Invalid/unsupported URL, no fake metadata              | Not run   | Not run   |                                       |
| A07 | Integration unavailable + correct official alternative | Not run   | Not run   |                                       |
| A08 | Missing/revoked authorization                          | Not run   | Not run   |                                       |
| A09 | Expired authorization distinct from missing grant      | Not run   | Not run   |                                       |
| A10 | Declaration alone never grants permission              | Not run   | Not run   |                                       |
| A11 | Analyze loading, duplicate tap, edit/reset             | Not run   | Not run   |                                       |
| A12 | Approved original title/size/options                   | Not run   | Not run   |                                       |
| A13 | Native handoff vs actual completion distinction        | Not run   | Not run   |                                       |
| A14 | Staged percentage/cancel if supported (else N/A)       | Not run   | Not run   |                                       |
| A15 | Completed file exact size/hash comparison              | Not run   | Not run   |                                       |
| A16 | Actual moving video and audio playback                 | Not run   | Not run   |                                       |
| A17 | Slow mobile transfer and deadline handling             | Not run   | Not run   |                                       |
| A18 | Airplane-mode interruption and retry                   | Not run   | Not run   |                                       |
| A19 | Background/lock and return, no false success           | Not run   | Not run   |                                       |
| A20 | Native/staged cancellation and repeat attempts         | Not run   | Not run   |                                       |
| A21 | Job TTL expiry / reanalysis                            | Not run   | Not run   |                                       |
| A22 | 429/503 friendly response (operator-coordinated)       | Not run   | Not run   |                                       |
| A23 | File unavailable / network / server error distinction  | Not run   | Not run   |                                       |
| A24 | Test downloads removed; no sensitive logs shared       | Not run   | Not run   |                                       |

## 7. Release decision and evidence handling

Do not mark real Android testing complete until mandatory cases have actual observations. Record N/A for staged-only features if Chrome uses native downloads; still test native cancellation/failure/completion. Record Blocked for missing deployment/host/grant, never Pass. Upload redacted screenshots (crop notifications/account details) and issue IDs, not cookies, source query tokens, private catalogs or bearer job URLs.

Block beta sign-off for certificate warnings, unauthorized downloads, partial files reported as complete, unreadable critical controls, lost cancel/retry state or broken playback of the approved original. If deployed service, original hosting/rights or a real phone is unavailable, the workflow is ready but device acceptance remains **blocked/not executed**.
