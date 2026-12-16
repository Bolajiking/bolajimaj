import { expect, test } from '@playwright/test';

/**
 * The work pages. The route list is pinned, so adding or removing a page is always
 * a deliberate change.
 */

const CHAINFREN_WORK = [
  'chainfren',
  'tivi-tvinbio',
  'community-engine',
  'ai-agent-studio',
] as const;

const OTHER_WORK = [
  'indy',
  'gmi-agent-system',
  'creator-payments',
  'ai-influencer-pipeline',
  'agentpit',
  'reimagine',
  'ugc-campaigns',
  'fyi-media',
] as const;

const WORK_SLUGS = [...CHAINFREN_WORK, ...OTHER_WORK] as const;

/** The status each page shows. */
const STATUS_CONTRACT: Readonly<Record<string, string>> = {
  chainfren: 'Live',
  'tivi-tvinbio': 'Live',
  'community-engine': 'Early access',
  'ai-agent-studio': 'Early access',
  indy: 'In development',
  'gmi-agent-system': 'Past role',
  'creator-payments': 'Live',
  'ai-influencer-pipeline': 'Project',
  agentpit: 'Project',
  reimagine: 'Project',
  'ugc-campaigns': 'Current role',
  'fyi-media': 'Past role',
};

test.describe('work index', () => {
  test('lists exactly the approved entries', async ({ page }) => {
    await page.goto('/work');

    const rows = page.getByRole('list', { name: /selected work/i }).getByRole('listitem');
    await expect(rows).toHaveCount(WORK_SLUGS.length);
  });

  test('every row links to a real work page', async ({ page }) => {
    await page.goto('/work');

    for (const slug of WORK_SLUGS) {
      const link = page.locator(`a[href$="/work/${slug}"]`).first();
      await expect(link).toBeVisible();
    }
  });

  test('an index row is keyboard reachable and shows visible focus', async ({ page }) => {
    await page.goto('/work');

    const firstRow = page.locator(`a[href$="/work/${WORK_SLUGS[0]}"]`).first();
    await firstRow.focus();
    await expect(firstRow).toBeFocused();

    const outline = await firstRow.evaluate((element) => {
      const styles = getComputedStyle(element);
      return `${styles.outlineStyle} ${styles.outlineWidth}`;
    });
    expect(outline).not.toBe('none 0px');
  });
});

test.describe('work pages', () => {
  for (const slug of WORK_SLUGS) {
    test(`${slug} says what it is`, async ({ page }) => {
      const response = await page.goto(`/work/${slug}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'What it is', exact: true })).toBeVisible();
    });
  }

  for (const slug of WORK_SLUGS) {

    test(`${slug} shows its approved public status`, async ({ page }) => {
      await page.goto(`/work/${slug}`);
      await expect(page.getByText(STATUS_CONTRACT[slug], { exact: true }).first()).toBeVisible();
    });
  }

  test('TiVi links out to the live product', async ({ page }) => {
    await page.goto('/work/tivi-tvinbio');
    await expect(page.locator('a[href="https://tvin.bio/"]').first()).toBeVisible();
  });
});

test.describe('published figures', () => {
  test('no work page publishes a revenue, customer, or runway figure', async ({ page }) => {
    for (const slug of WORK_SLUGS) {
      await page.goto(`/work/${slug}`);
      const body = await page.locator('main').innerText();

      expect(body).not.toMatch(/signed revenue/i);
      expect(body).not.toMatch(/\brunway\b/i);
      expect(body).not.toMatch(/\d+\s+paying (clients|customers)/i);
    }
  });
});

test.describe('field filter', () => {
  for (const route of ['/', '/work']) {
    test(`${route} shows only the chosen field and restores the rest`, async ({ page }) => {
      await page.goto(route);
      const items = page.locator('[data-fields]');
      const total = await items.count();

      await page.getByRole('button', { name: 'Fintech', exact: true }).click();
      await expect(page.locator('[data-fields]:visible')).not.toHaveCount(total);
      for (const item of await page.locator('[data-fields]:visible').all()) {
        expect((await item.getAttribute('data-fields'))?.split(' ')).toContain('fintech');
      }
      await expect(page).toHaveURL(/#fintech$/);

      await page.getByRole('button', { name: 'All', exact: true }).click();
      await expect(page.locator('[data-fields]:visible')).toHaveCount(total);
    });
  }

  test('a shared link opens on its field', async ({ page }) => {
    await page.goto('/work#streaming');
    await expect(page.getByRole('button', { name: 'Streaming', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-fields="ai"]').first()).toBeHidden();
  });

  test('without JavaScript every project shows and the controls stay out', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/work');
    await expect(page.locator('[data-fields]:visible')).toHaveCount(WORK_SLUGS.length);
    await expect(page.locator('[data-filter-controls]')).toBeHidden();
    await context.close();
  });

  test('a homepage row opens from the keyboard and links to its page', async ({ page }) => {
    await page.goto('/');
    const row = page.locator('summary', { hasText: 'Indy' });
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('link', { name: 'Read about Indy' })).toBeVisible();
  });
});
