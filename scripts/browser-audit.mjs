// Optional local audit. Requires a Chromium executable and the test-only transport
// server documented in docs/AUDIT.md. NEVER treat these bytes as real media evidence.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
if (!executablePath)
  throw new Error('Set CHROMIUM_EXECUTABLE_PATH; no browser is downloaded automatically.');
const base = process.env.TRANSPORT_AUDIT_URL || 'http://127.0.0.1:8060';
const browser = await chromium.launch({
  executablePath,
  args: JSON.parse(process.env.CHROMIUM_ARGS || '[]'),
  headless: true,
});
const scratch = await mkdtemp(join(tmpdir(), 'downly-audit-'));
const expected = createHash('sha256');
for (let i = 0; i < 64; i++)
  expected.update(Buffer.from('DOWNLY transport fixture\n'.repeat(2048)));
const digest = expected.digest('hex');
let transports = 0,
  layouts = 0;
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
      ...(mobile
        ? {
            userAgent:
              'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
          }
        : {}),
    });
    const page = await context.newPage();
    await page.goto(base);
    const complete = page.waitForEvent('download');
    await page.locator('#complete').click();
    const file = await complete;
    const path = join(scratch, `${mobile ? 'android-emulated' : 'desktop'}.bin`);
    await file.saveAs(path);
    assert.equal(await file.failure(), null);
    const actual = createHash('sha256');
    for await (const chunk of createReadStream(path)) actual.update(chunk);
    assert.equal(actual.digest('hex'), digest);
    const truncated = page.waitForEvent('download');
    await page.locator('#short').click();
    const broken = await truncated;
    assert.ok(
      await broken.failure(),
      'A truncated response must not be a successful native download',
    );
    await page.waitForFunction(async () => {
      const result = await fetch('/__test/resources').then((r) => r.json());
      return result.downloads === 0 && result.transfers === 0;
    });
    transports += 2;
    console.log(
      `PASS ${mobile ? 'Android-emulated Chromium (NOT a real Android device)' : 'desktop headless Chromium'}: complete SHA-256, truncated transfer failure, resource release`,
    );
    await context.close();
  }
  if (process.env.FRONTEND_AUDIT_URL) {
    for (const width of [320, 390, 768, 1440])
      for (const lang of ['en', 'ar']) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`${process.env.FRONTEND_AUDIT_URL}/?lang=${lang}`, {
          waitUntil: 'networkidle',
        });
        assert.equal(await page.locator('h1').count(), 1);
        assert.ok(await page.getByText('BETA', { exact: true }).first().isVisible());
        assert.equal(await page.locator('html').getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        let requests = 0;
        page.on('request', (r) => {
          if (r.url().includes('/api/analyze')) requests++;
        });
        await page.locator('#video-url').fill('https://youtu.be/Abcdef_12-3');
        await page.locator('button[type=submit]').click();
        await page.locator('#video-url-feedback [role=alert]').waitFor();
        assert.equal(requests, 0, 'Missing consent must not reach the API');
        // Explicit negative-response fixture: tests presentation, not live platform access.
        await page.route('**/api/analyze', (route) =>
          route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({
              error: {
                code: 'permission_required',
                officialAlternativeUrl: 'https://untrusted.example.org/',
              },
            }),
          }),
        );
        await page.getByRole('checkbox').check();
        await page.locator('button[type=submit]').click();
        await page
          .getByRole('alert')
          .filter({ hasText: lang === 'en' ? 'No current download grant' : 'لا يوجد تصريح تنزيل' })
          .waitFor();
        const official = page.locator('#video-url-feedback a');
        assert.equal(await official.getAttribute('href'), 'https://studio.youtube.com/');
        assert.equal(await page.locator('a[download]').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (width < 768) {
          await page.locator('button[aria-controls="mobile-menu"]').click();
          await page.locator('#mobile-menu button[aria-pressed="false"]').click();
          assert.equal(
            await page.locator('html').getAttribute('dir'),
            lang === 'ar' ? 'ltr' : 'rtl',
          );
        }
        assert.deepEqual(errors, []);
        layouts++;
        console.log(
          `PASS actual UI ${width}px ${lang}: consent, localized refusal/official link (negative fixture), direction, no overflow, menu, no JS exceptions`,
        );
        await context.close();
      }
  }
  console.log(
    `RESULT: ${transports} transport cases; ${layouts} actual UI cases. NO social-platform success or real-device claim.`,
  );
} finally {
  await browser.close();
  await rm(scratch, { recursive: true, force: true });
}
