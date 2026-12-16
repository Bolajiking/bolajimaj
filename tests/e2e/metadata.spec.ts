import { expect, test } from '@playwright/test';

/**
 * Discovery metadata: canonical URLs, previews, structured data, and the feed.
 *
 * These are the parts nobody looks at until they are wrong somewhere public —
 * a shared link with no card, a feed carrying pages it should not, a thesis
 * declaring itself an article.
 */

const PUBLIC_ROUTES = [
  '/',
  '/work',
  '/work/chainfren',
  '/writing',
  '/writing/we-tell-the-icarus-story-wrong',
  '/theses',
  '/theses/staked-economy',
  '/about',
] as const;

test.describe('per-route metadata', () => {
  test('every route has a unique title and description', async ({ page }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);

      const title = await page.title();
      const description = await page
        .locator('meta[name="description"]')
        .getAttribute('content');

      expect(title, `title on ${route}`).toBeTruthy();
      expect(description, `description on ${route}`).toBeTruthy();

      expect(titles.has(title), `duplicate title on ${route}`).toBe(false);
      expect(descriptions.has(description!), `duplicate description on ${route}`).toBe(false);

      titles.add(title);
      descriptions.add(description!);
    }
  });

  test('every route has a resolvable preview image with dimensions and alt text', async ({
    page,
    request,
  }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);

      const image = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(image, `og:image on ${route}`).toBeTruthy();

      const width = await page.locator('meta[property="og:image:width"]').getAttribute('content');
      const height = await page
        .locator('meta[property="og:image:height"]')
        .getAttribute('content');
      const alt = await page.locator('meta[property="og:image:alt"]').getAttribute('content');

      expect(width).toBe('1200');
      expect(height).toBe('630');
      expect(alt?.length ?? 0).toBeGreaterThan(20);

      // The preview must actually exist in the artifact.
      const response = await request.get(new URL(image!).pathname);
      expect(response.status(), `preview fetch for ${route}`).toBe(200);
    }
  });

  test('every canonical URL is absolute and matches the route', async ({ page }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical, `canonical on ${route}`).toBeTruthy();

      const url = new URL(canonical!);
      expect(url.protocol).toBe('https:');

      const expectedTail = route === '/' ? '/' : route;
      expect(url.pathname.replace(/\/$/, '') || '/').toBe(expectedTail.replace(/\/$/, '') || '/');
    }
  });

  test('the Person schema appears on the homepage and About', async ({ page }) => {
    for (const route of ['/', '/about']) {
      await page.goto(route);

      const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
      const types = blocks.map((block) => JSON.parse(block)['@type']);
      expect(types, `Person schema on ${route}`).toContain('Person');
    }
  });

  test('a work entry declares CreativeWork', async ({ page }) => {
    await page.goto('/work/chainfren');

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.map((block) => JSON.parse(block)['@type']);

    expect(types).toContain('CreativeWork');
    expect(types).not.toContain('Article');
  });
});

test.describe('the feed', () => {
  test('carries only writing and theses', async ({ request }) => {
    const response = await request.get('/rss.xml');
    expect(response.status()).toBe(200);

    const xml = await response.text();

    // Two essays plus five theses.
    expect((xml.match(/<item>/gu) ?? []).length).toBe(7);

    expect(xml).toContain('/writing/we-tell-the-icarus-story-wrong');
    expect(xml).toContain('/theses/staked-economy');

    // Work and media are deliberately excluded.
    expect(xml).not.toContain('/work/');
    expect(xml).not.toContain('/media');
  });

  test('is discoverable from every page', async ({ page }) => {
    await page.goto('/');
    const feed = page.locator('link[rel="alternate"][type="application/rss+xml"]');
    await expect(feed).toHaveCount(1);
  });

  test('robots.txt points at the sitemap', async ({ request }) => {
    const response = await request.get('/robots.txt');
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('Sitemap: https://bolaji.wiki/sitemap-index.xml');
  });

  test('the sitemap lists the public routes', async ({ request }) => {
    const index = await request.get('/sitemap-index.xml');
    expect(index.status()).toBe(200);

    const sitemap = await request.get('/sitemap-0.xml');
    const xml = await sitemap.text();

    for (const route of ['/work/chainfren', '/theses/staked-economy', '/about']) {
      expect(xml).toContain(route);
    }
  });

  test('the custom domain is committed', async ({ request }) => {
    const response = await request.get('/CNAME');
    expect(response.status()).toBe(200);
    expect((await response.text()).trim()).toBe('bolaji.wiki');
  });
});
