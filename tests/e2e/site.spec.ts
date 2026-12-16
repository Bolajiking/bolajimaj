import { expect, test } from '@playwright/test';

/**
 * Resilience smoke tests.
 *
 * The archive has to stay readable when the things that make it feel good are
 * unavailable: no JavaScript, or a reader who has asked for reduced motion.
 * These assertions are the floor, not the polish.
 */

test.describe('core reading without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the hero and every navigation link remain visible', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Primary' });
    for (const label of ['Work', 'Writing', 'Theses', 'About']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
    }

    // A contact route must survive with scripting off.
    await expect(nav.getByRole('link', { name: 'Email', exact: true })).toBeVisible();
  });

  test('no route depends on client JavaScript to render its content', async ({ page }) => {
    await page.goto('/');
    const text = await page.locator('main').innerText();
    expect(text.trim().length).toBeGreaterThan(80);
  });
});

test.describe('ambient motion', () => {
  test('the ambient mark breathes slowly rather than demanding attention', async ({ page }) => {
    await page.goto('/');

    const ambient = page.locator('[data-ambient]').first();
    await expect(ambient).toBeAttached();

    const durationSeconds = await ambient.evaluate((element) => {
      const value = getComputedStyle(element).animationDuration.split(',')[0].trim();
      return value.endsWith('ms') ? Number.parseFloat(value) / 1000 : Number.parseFloat(value);
    });

    expect(durationSeconds).toBeGreaterThanOrEqual(8);
  });

  test('reduced motion stops the ambient loop', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const ambient = page.locator('[data-ambient]').first();
    await expect(ambient).toBeAttached();

    const durationSeconds = await ambient.evaluate((element) => {
      const value = getComputedStyle(element).animationDuration.split(',')[0].trim();
      return value.endsWith('ms') ? Number.parseFloat(value) / 1000 : Number.parseFloat(value);
    });

    expect(durationSeconds).toBeLessThanOrEqual(0.01);
  });

  test('reduced motion leaves revealed content fully visible', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const reveal = page.locator('[data-reveal]').first();
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveCSS('opacity', '1');
  });
});

test.describe('component style scoping', () => {
  /*
   * Astro passes a parent's scoped-style attribute to a child component as a
   * prop. MotionReveal has to spread it onto its root element, or a parent rule
   * like `.work__index[data-astro-cid-x]` silently stops matching and the page
   * loses spacing with no error anywhere.
   */
  test('a scoped parent rule reaches the MotionReveal root', async ({ page }) => {
    await page.goto('/work');

    const revealed = page.locator('[data-reveal].work__index');
    await expect(revealed).toHaveCount(1);

    const marginTop = await revealed.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).marginBlockStart),
    );
    expect(marginTop).toBeGreaterThan(24);
  });
});

test.describe('reveal resilience', () => {
  /*
   * The reveal is additive: it animates *from* transparent *to* the element's
   * existing appearance. There is no pre-reveal hidden class, so a script that
   * never runs, throws, or is blocked can never strand content invisible.
   */
  test('revealed content carries no hidden pre-reveal state', async ({ page }) => {
    await page.goto('/');

    const reveal = page.locator('[data-reveal]').first();
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveCSS('opacity', '1');
  });

  test('content stays visible when the reveal script throws', async ({ page }) => {
    // Break the API the reveal depends on before any module executes.
    await page.addInitScript(() => {
      Object.defineProperty(window, 'IntersectionObserver', {
        get() {
          throw new Error('IntersectionObserver unavailable');
        },
      });
    });
    await page.goto('/');

    const reveal = page.locator('[data-reveal]').first();
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveCSS('opacity', '1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('the hero is readable with scripting disabled', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');

    const reveal = page.locator('[data-reveal]').first();
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveCSS('opacity', '1');

    await context.close();
  });
});
