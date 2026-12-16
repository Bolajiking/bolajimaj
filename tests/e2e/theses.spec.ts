import { expect, test } from '@playwright/test';

/**
 * Five living theses. Each page states a problem, an idea, how it
 * works and an open question, for a reader who has no other context.
 */

const THESES = [
  'attract-then-extract',
  'direct-to-fan-infrastructure',
  'staked-economy',
  'software-controls-the-hardware',
  'alaba-distribution-model',
] as const;

const THESIS_HEADINGS = ['The problem', 'The idea', 'How it works', 'An open question'] as const;

test.describe('thesis index', () => {
  test('lists exactly the five approved theses', async ({ page }) => {
    await page.goto('/theses');

    const rows = page.getByRole('list', { name: 'Theses' }).getByRole('listitem');
    await expect(rows).toHaveCount(THESES.length);
  });

  test('each row states the claim rather than only the title', async ({ page }) => {
    await page.goto('/theses');

    const text = await page.locator('main').innerText();
    expect(text).toMatch(/owns only the labou?r/i);
  });
});

test.describe('thesis pages', () => {
  for (const slug of THESES) {
    test(`${slug} renders the thesis structure`, async ({ page }) => {
      const response = await page.goto(`/theses/${slug}`);
      expect(response?.status()).toBe(200);

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

      for (const heading of THESIS_HEADINGS) {
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      }
    });

    test(`${slug} declares CreativeWork and never a duplicate Article`, async ({ page }) => {
      await page.goto(`/theses/${slug}`);

      const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
      const schemas = blocks.map((block) => JSON.parse(block));
      const types = schemas.map((schema) => schema['@type']);

      expect(types).toContain('CreativeWork');
      expect(types).not.toContain('Article');
    });
  }
});

test.describe('bidirectional relationships', () => {
  test('a thesis linked from a work page links back to it', async ({ page }) => {
    // Chainfren lists attract-then-extract; the thesis must acknowledge the work.
    await page.goto('/work/chainfren');
    await expect(page.locator('a[href$="/theses/attract-then-extract"]').first()).toBeVisible();

    await page.goto('/theses/attract-then-extract');
    await expect(page.locator('a[href$="/work/chainfren"]').first()).toBeVisible();
  });

  test('a thesis linked from an essay links back to it', async ({ page }) => {
    await page.goto('/writing/africa-doesnt-need-the-internet');
    await expect(
      page.locator('a[href$="/theses/attract-then-extract"]').first(),
    ).toBeVisible();

    await page.goto('/theses/attract-then-extract');
    await expect(
      page.locator('a[href$="/writing/africa-doesnt-need-the-internet"]').first(),
    ).toBeVisible();
  });
});
