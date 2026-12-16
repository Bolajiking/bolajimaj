import { expect, test } from '@playwright/test';

/**
 * Guards the reading experience against silent stylesheet loss.
 *
 * `prose.css` was originally imported only by the temporary font-proof route.
 * Deleting that route removed the reading styles from every page without
 * producing an error anywhere — paragraphs simply ran together. These tests
 * assert the rendered result rather than the import.
 */

test.describe('reading typography', () => {
  test('paragraphs in a case study are separated', async ({ page }) => {
    await page.goto('/work/chainfren');

    const gap = await page.locator('.prose > p').nth(1).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).marginBlockStart),
    );

    expect(gap).toBeGreaterThan(12);
  });

  test('a body heading is set off from the paragraph above it', async ({ page }) => {
    await page.goto('/work/chainfren');

    const gap = await page.locator('.prose > h2').nth(1).evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).marginBlockStart),
    );

    expect(gap).toBeGreaterThan(24);
  });

  test('body copy never renders below 16px', async ({ page }) => {
    for (const route of ['/', '/work', '/work/chainfren']) {
      await page.goto(route);

      const smallest = await page.evaluate(() => {
        const candidates = document.querySelectorAll('main p, main li');
        let min = Number.POSITIVE_INFINITY;
        for (const node of candidates) {
          // Metadata and captions are intentionally smaller; body copy is not.
          if (node.closest('.meta, .status, dl, .index__meta')) continue;
          if (node.classList.contains('meta')) continue;
          const size = Number.parseFloat(getComputedStyle(node).fontSize);
          if (size < min) min = size;
        }
        return min;
      });

      expect(smallest, `body copy on ${route}`).toBeGreaterThanOrEqual(16);
    }
  });

  test('the archive uses the approved editorial and system faces', async ({ page }) => {
    await page.goto('/work/chainfren');

    const heading = await page
      .getByRole('heading', { level: 1 })
      .evaluate((element) => getComputedStyle(element).fontFamily);
    expect(heading).toContain('Literata');

    const meta = await page
      .locator('.meta')
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily);
    expect(meta).toContain('Manrope');
  });
});

test.describe('responsive floor', () => {
  test('320px renders without horizontal scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });

    for (const route of ['/', '/work', '/work/chainfren']) {
      await page.goto(route);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );

      expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
    }
  });
});
