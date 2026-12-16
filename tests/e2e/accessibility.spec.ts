import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Accessibility and structural coverage across every route class.
 *
 * The archive's whole argument is that it should be readable. That has to hold
 * for a keyboard, a screen reader, a reader who has asked for less motion, and
 * a browser with scripting off.
 */

const ROUTES = [
  '/',
  '/work',
  '/work/chainfren',
  '/work/indy',
  '/work/gmi-agent-system',
  '/work/creator-payments',
  '/work/ai-influencer-pipeline',
  '/work/agentpit',
  '/work/reimagine',
  '/work/ugc-campaigns',
  '/work/fyi-media',
  '/writing',
  '/writing/we-tell-the-icarus-story-wrong',
  '/theses',
  '/theses/staked-economy',
  '/about',
  '/404.html',
] as const;

/**
 * Waits for reveal animations to finish.
 *
 * An element part-way through an opacity reveal composites to a lighter colour
 * than its token, so an audit run mid-animation reports contrast failures that
 * do not exist once the page settles. Auditing the settled state is what a
 * reader actually experiences.
 */
async function settle(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(
    () =>
      document.getAnimations().every((animation) => {
        // The ambient mark loops forever by design, so it never reaches a
        // finished state. Waiting on it would hang; it is decorative,
        // aria-hidden, and carries no text.
        const timing = animation.effect?.getComputedTiming?.();
        if (timing?.iterations === Infinity) return true;
        return animation.playState === 'finished' || animation.playState === 'idle';
      }),
    undefined,
    { timeout: 10_000 },
  );
}

const ALL_CONTENT_ROUTES = [
  '/work/chainfren',
  '/work/tivi-tvinbio',
  '/work/community-engine',
  '/work/ai-agent-studio',
  '/work/indy',
  '/work/gmi-agent-system',
  '/work/creator-payments',
  '/work/ai-influencer-pipeline',
  '/work/agentpit',
  '/work/reimagine',
  '/work/ugc-campaigns',
  '/work/fyi-media',
  '/writing/africa-doesnt-need-the-internet',
  '/writing/we-tell-the-icarus-story-wrong',
  '/theses/attract-then-extract',
  '/theses/direct-to-fan-infrastructure',
  '/theses/staked-economy',
  '/theses/software-controls-the-hardware',
  '/theses/alaba-distribution-model',
  '/about',
] as const;

test.describe('WCAG AA', () => {
  for (const route of ROUTES) {
    test(`${route} has no axe violations`, async ({ page }) => {
      await page.goto(route);
      await settle(page);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const summary = results.violations.map(
        (violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`,
      );
      expect(summary, `axe violations on ${route}`).toEqual([]);
    });
  }
});

test.describe('document structure', () => {
  for (const route of ROUTES) {
    test(`${route} has one h1 and the expected landmarks`, async ({ page }) => {
      await page.goto(route);

      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('main#main-content')).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      /*
       * Landmarks, not tag counts. A case study legitimately contains its own
       * <header> element, which is not a banner landmark — only the one
       * outside any sectioning content is.
       */
      await expect(page.getByRole('banner')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('contentinfo')).toHaveCount(1);
    });
  }

  test('every content route is reachable and titled', async ({ page }) => {
    for (const route of ALL_CONTENT_ROUTES) {
      const response = await page.goto(route);
      expect(response?.status(), `status for ${route}`).toBe(200);
      expect((await page.title()).length, `title for ${route}`).toBeGreaterThan(5);
    }
  });
});

test.describe('keyboard', () => {
  test('the skip link is the first stop and reaches main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');

    const skip = page.locator('.skip-link');
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();

    await page.keyboard.press('Enter');
    expect(page.url()).toContain('#main-content');
  });

  test('navigation is reachable by keyboard with a visible focus ring', async ({ page }) => {
    await page.goto('/');

    const workLink = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', {
      name: 'Work',
      exact: true,
    });
    await workLink.focus();
    await expect(workLink).toBeFocused();

    const outline = await workLink.evaluate((element) => {
      const styles = getComputedStyle(element);
      return {
        style: styles.outlineStyle,
        width: Number.parseFloat(styles.outlineWidth),
        color: styles.outlineColor,
      };
    });

    expect(outline.style).not.toBe('none');
    expect(outline.width).toBeGreaterThanOrEqual(1);
  });

  test('an index row can be followed with the keyboard alone', async ({ page }) => {
    await page.goto('/work');

    const row = page.locator('a[href$="/work/chainfren"]').first();
    await row.focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/\/work\/chainfren/u);
  });
});

test.describe('colour surfaces', () => {
  /*
   * The defect this guards against is in the approved art direction
   * screenshot: muted grey body text on a light card, effectively invisible.
   * Every surface must set both a foreground and a background, and every
   * descendant must resolve to a readable pair.
   */
  test('every surface declares an explicit foreground and background', async ({ page }) => {
    for (const route of ['/', '/work/chainfren', '/about']) {
      await page.goto(route);
      await settle(page);

      const surfaces = await page.evaluate(() => {
        const parseRgb = (value: string) =>
          (value.match(/\d+(\.\d+)?/gu) ?? []).slice(0, 3).map(Number);

        const luminance = ([r, g, b]: number[]) => {
          const channel = (v: number) => {
            const s = v / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
        };

        const results: { className: string; ratio: number }[] = [];

        for (const node of document.querySelectorAll(
          '.surface-paper, .surface-ink, .surface-signal, .surface-system',
        )) {
          const styles = getComputedStyle(node);
          const bg = parseRgb(styles.backgroundColor);
          const fg = parseRgb(styles.color);
          if (bg.length < 3 || fg.length < 3) continue;

          const a = luminance(fg);
          const b = luminance(bg);
          const [light, dark] = a > b ? [a, b] : [b, a];
          results.push({
            className: node.className.toString(),
            ratio: (light + 0.05) / (dark + 0.05),
          });
        }

        return results;
      });

      expect(surfaces.length, `surfaces on ${route}`).toBeGreaterThan(0);
      for (const surface of surfaces) {
        expect(surface.ratio, `${surface.className} on ${route}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

test.describe('runtime health', () => {
  test('no route logs a console error or fails a request', async ({ page }) => {
    const problems: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('requestfailed', (request) => {
      problems.push(`requestfailed: ${request.url()}`);
    });

    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
    }

    expect(problems).toEqual([]);
  });

  test('every internal link on every route resolves', async ({ page, request }) => {
    const checked = new Set<string>();

    for (const route of ROUTES) {
      await page.goto(route);

      const hrefs = await page
        .locator('a[href]')
        .evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).href));

      for (const href of hrefs) {
        const url = new URL(href);
        if (url.origin !== new URL(page.url()).origin) continue;
        if (checked.has(url.pathname)) continue;
        checked.add(url.pathname);

        const response = await request.get(url.pathname);
        expect(response.status(), `${url.pathname} linked from ${route}`).toBeLessThan(400);
      }
    }

    expect(checked.size).toBeGreaterThan(15);
  });

  test('contact routes are correct on every page', async ({ page }) => {
    for (const route of ['/', '/about', '/404.html']) {
      await page.goto(route);

      const mail = await page.locator('a[href^="mailto:"]').first().getAttribute('href');
      expect(mail, `mailto on ${route}`).toBe('mailto:bolajimaj@gmail.com');
    }

    await page.goto('/about');
    const x = await page.locator('main a[href*="x.com"]').first().getAttribute('href');
    expect(x).toBe('https://x.com/0xCntrl');
  });
});

test.describe('responsive', () => {
  const VIEWPORTS = [
    { name: '320x568', width: 320, height: 568 },
    { name: '390x844', width: 390, height: 844 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '1440x900', width: 1440, height: 900 },
  ];

  for (const viewport of VIEWPORTS) {
    test(`${viewport.name} never scrolls horizontally`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      for (const route of ROUTES) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${route} at ${viewport.name}`).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe('reader preferences', () => {
  test('reduced motion is complete across routes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const route of ['/', '/work', '/about']) {
      await page.goto(route);

      const moving = await page.evaluate(() => {
        const offenders: string[] = [];
        for (const node of document.querySelectorAll('*')) {
          const styles = getComputedStyle(node);
          const duration = Number.parseFloat(styles.animationDuration) || 0;
          const iterations = styles.animationIterationCount;
          if (duration > 0.05 && iterations !== '1') {
            offenders.push(node.tagName + '.' + node.className.toString());
          }
        }
        return offenders;
      });

      expect(moving, `animations still running on ${route}`).toEqual([]);
    }
  });

  test('the archive reads with scripting disabled', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    for (const route of ['/', '/work', '/work/chainfren', '/writing', '/theses', '/about']) {
      await page.goto(route);

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const text = await page.locator('main').innerText();
      expect(text.trim().length, `content on ${route}`).toBeGreaterThan(100);
    }

    await context.close();
  });
});
