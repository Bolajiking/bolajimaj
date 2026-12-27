import { expect, test } from '@playwright/test';

/**
 * The first visit: who Bolaji is, the work, a contact route, and recovery from a bad URL.
 */

test.describe('the first-visit journey', () => {
  test('the homepage runs the approved sequence in order', async ({ page }) => {
    await page.goto('/');

    const sections = await page
      .locator('main section[aria-labelledby], main section[aria-label]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('aria-label') ?? node.querySelector('h2')?.textContent?.trim() ?? ''),
      );

    const joined = sections.join(' | ').toLowerCase();
    const order = ['introduction', 'selected work', 'forward deployed work', 'writing', 'contact'];
    let cursor = -1;
    for (const marker of order) {
      const found = joined.indexOf(marker, cursor + 1);
      expect(found, `"${marker}" appears after the previous scene`).toBeGreaterThan(cursor);
      cursor = found;
    }
  });

  test('identity, thesis, and availability are visible immediately', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'I build products and the operations behind them.',
    );

    // Metadata lines render uppercase via text-transform, so `innerText`
    // returns them uppercased. Match on content, not on casing.
    const main = (await page.locator('main').innerText()).toLowerCase();
    expect(main).toContain('strategic operator across ai, fintech, streaming, web3 infrastructure and the creator economy');
    expect(main).toContain('lagos based, globally operational, remote first');
    expect(main).toContain('available for selected advisory appointments');
  });

  test('the homepage shows work with a role and a route into the archive', async ({
    page,
  }) => {
    await page.goto('/');

    const deployed = page.locator('section[aria-labelledby="deployed-heading"]');
    await expect(deployed.locator('a[href$="/work/gmi-agent-system"]')).toBeVisible();
    await expect(deployed.locator('a[href$="/work/fyi-media"]')).toBeVisible();

    await expect(page.locator('a[href$="/work/chainfren"]').first()).toBeVisible();
    await expect(page.locator('a[href$="/work"]').first()).toBeVisible();

    const main = (await page.locator('main').innerText()).toLowerCase();
    expect(main).toContain('founder and product lead');
  });

  test('a contact route is reachable from the homepage without scripting', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');

    await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible();
    await expect(page.locator('a[href*="x.com/0xCntrl"]').first()).toBeVisible();

    await context.close();
  });
});

test.describe('the About page', () => {
  test('carries the professional summary, interests, and contact routes', async ({ page }) => {
    await page.goto('/about');

    const main = await page.locator('main').innerText();
    expect(main).toMatch(/electrical engineering/i);
    expect(main).toMatch(/football/i);
    expect(main).toMatch(/African history/i);

    await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
    await expect(page.locator('main a[href*="x.com/0xCntrl"]').first()).toBeVisible();
  });

  test('does not repeat the entire work index', async ({ page }) => {
    await page.goto('/about');

    const workLinks = await page.locator('main a[href*="/work/"]').count();
    expect(workLinks).toBeLessThan(6);
  });

  test('claims no crypto origin story, because no source narrates one', async ({ page }) => {
    await page.goto('/about');
    const main = await page.locator('main').innerText();

    // Duration is verified; a beginning is not.
    expect(main).toMatch(/five years|About five/i);
  });
});

test.describe('recovery', () => {
  test('the 404 page returns a visitor to the archive', async ({ page }) => {
    await page.goto('/404.html');

    for (const target of ['/', '/work', '/writing', '/theses']) {
      await expect(page.locator(`main a[href$="${target}"]`).first()).toBeVisible();
    }
    await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
  });

  /*
   * Fetched rather than navigated: the meta refresh fires immediately, so
   * `page.goto` lands on the homepage and would inspect the wrong document.
   * Both halves matter — the raw page must be correct, and navigating it must
   * actually arrive somewhere useful.
   */
  test('the legacy portfolio URL serves a base-independent redirect', async ({ request }) => {
    const response = await request.get('/project/Portfolio.html');
    expect(response.status()).toBe(200);

    const html = await response.text();

    // Relative targets resolve correctly under both `/` and `/bolajimaj/`.
    expect(html).toContain('<link rel="canonical" href="../" />');
    expect(html).toContain('content="0; url=../"');
    expect(html).toContain('<a href="../">');

    // It must duplicate no portfolio content.
    const bodyText = (html.match(/<body>([\s\S]*?)<\/body>/u)?.[1] ?? '')
      .replace(/<[^>]+>/gu, '')
      .trim();
    expect(bodyText.length).toBeLessThan(200);
  });

  test('following the legacy URL arrives at the archive', async ({ page }) => {
    await page.goto('/project/Portfolio.html');
    await page.waitForURL((url) => !url.pathname.includes('Portfolio.html'));

    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'I build products and the operations behind them.',
    );
  });
});
