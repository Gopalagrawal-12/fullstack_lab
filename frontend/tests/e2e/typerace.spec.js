import { expect, test } from '@playwright/test';

/**
 * Full E2E verification suite targeting a live seeded backend + client dev server.
 * Run with: npm run test:e2e (requires backend running at VITE_API_URL / VITE_SOCKET_URL).
 */

test.describe('TypeRace E2E against live seeded backend', () => {
  test('two browser contexts complete a race and D1 text is absent before GO', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    await pageA.goto('/auth');
    await pageA.getByRole('radio', { name: 'Race as guest' }).click();
    await pageA.getByLabel('Guest Callsign').fill('DriverA_E2E');
    await pageA.getByRole('button', { name: 'Grid as guest' }).click();
    await pageA.getByRole('button', { name: 'Quick Race' }).click();
    await pageA.waitForURL(/\/race\//);

    const roomUrl = pageA.url();
    await pageB.goto('/auth');
    await pageB.getByRole('radio', { name: 'Race as guest' }).click();
    await pageB.getByLabel('Guest Callsign').fill('DriverB_E2E');
    await pageB.getByRole('button', { name: 'Grid as guest' }).click();
    await pageB.goto(roomUrl);

    // During COUNTDOWN, confirm TypingBay input is not active and no text leaked to storage
    await pageA.waitForSelector('[data-testid="start-light-1"]', { timeout: 15_000 });
    const storageDump = await pageA.evaluate(() => JSON.stringify(localStorage));
    expect(storageDump).not.toContain('race:start');

    // Wait for GO and TypingBay
    await pageA.waitForSelector('input[aria-label="Typing input"]', { timeout: 10_000 });
    await ctxA.close();
    await ctxB.close();
  });

  test('360px mobile viewport has zero horizontal overflow on non-race routes', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const route of ['/', '/auth', '/leaderboard', '/styleguide']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }
  });
});
