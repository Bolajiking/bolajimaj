import { expect, test } from '@playwright/test';

/** The essay index and the two essay pages. */

const ESSAYS = [
  'africa-doesnt-need-the-internet',
  'we-tell-the-icarus-story-wrong',
] as const;

test.describe('writing index', () => {
  test('lists exactly the two finished essays', async ({ page }) => {
    await page.goto('/writing');

    const rows = page.getByRole('list', { name: 'Essays' }).getByRole('listitem');
    await expect(rows).toHaveCount(ESSAYS.length);
  });
});

test.describe('essay pages', () => {
  for (const slug of ESSAYS) {
    test(`${slug} renders as an article`, async ({ page }) => {
      const response = await page.goto(`/writing/${slug}`);
      expect(response?.status()).toBe(200);

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.locator('.prose')).toBeVisible();
    });

    test(`${slug} declares Article structured data, not CreativeWork`, async ({ page }) => {
      await page.goto(`/writing/${slug}`);

      const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
      const schemas = blocks.map((block) => JSON.parse(block));
      const types = schemas.map((schema) => schema['@type']);

      expect(types).toContain('Article');
      expect(types).not.toContain('CreativeWork');
    });
  }

  test('the definitive essay opens and closes on its real sentences', async ({ page }) => {
    await page.goto('/writing/africa-doesnt-need-the-internet');
    const body = await page.locator('.prose').innerText();

    expect(body).toContain('In 1971, the philosopher John Rawls proposed a thought experiment.');
    expect(body).toContain('on the continent where the human story began in the first place.');
    // The full essay is published, never a summary.
    expect(body.length).toBeGreaterThan(8000);
  });

  test('the Icarus essay is the full canonical body', async ({ page }) => {
    await page.goto('/writing/we-tell-the-icarus-story-wrong');
    const body = await page.locator('.prose').innerText();

    expect(body).toContain('We tell the Icarus story wrong.');
    expect(body).toContain('Your sun is waiting.');
    expect(body.length).toBeGreaterThan(7000);
  });

  test('source frontmatter never leaks into the published page', async ({ page }) => {
    for (const slug of ESSAYS) {
      await page.goto(`/writing/${slug}`);
      const html = await page.content();

      // The Icarus source carries `status: draft` and a cleaning note; neither
      // is publication metadata and neither may appear.
      expect(html).not.toContain('status: draft');
      expect(html).not.toContain('cleaning_note');
      expect(html).not.toContain('source_url');
      expect(html).not.toContain('docs.google.com');
    }
  });
});
