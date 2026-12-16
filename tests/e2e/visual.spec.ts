import { expect, test } from '@playwright/test';

/**
 * Visual baselines for every route class, at mobile and desktop.
 *
 * Captured with reduced motion so the page is settled rather than mid-reveal;
 * a baseline taken during an animation is different on every run and the suite
 * becomes noise. Reduced motion also removes the ambient loop, which would
 * otherwise never let a screenshot be deterministic.
 */

const PAGES = [
  ['home', '/'],
  ['work-index', '/work'],
  ['work-entry', '/work/chainfren'],
  ['writing-index', '/writing'],
  ['essay', '/writing/we-tell-the-icarus-story-wrong'],
  ['theses-index', '/theses'],
  ['thesis', '/theses/staked-economy'],
  ['about', '/about'],
  ['not-found', '/404.html'],
] as const;

const VIEWPORTS = [
  ['mobile', { width: 390, height: 844 }],
  ['desktop', { width: 1440, height: 900 }],
] as const;

for (const [viewportName, viewport] of VIEWPORTS) {
  test.describe(viewportName, () => {
    test.use({ viewport });

    for (const [name, route] of PAGES) {
      test(`${name} matches its baseline`, async ({ page }) => {
        // Reduced motion settles the page. A baseline captured mid-reveal, or
        // with the ambient loop running, differs on every run.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(route);
        await page.waitForLoadState('networkidle');

        // Fonts must be resolved before capture, or the baseline records the
        // fallback face on a cold run and the web font on a warm one.
        await page.evaluate(() => document.fonts.ready);

        await expect(page).toHaveScreenshot(`${name}-${viewportName}.png`, {
          fullPage: true,
          animations: 'disabled',
          maxDiffPixelRatio: 0.01,
        });
      });
    }
  });
}
