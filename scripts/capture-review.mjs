/**
 * Design-review capture helper.
 *
 * Runs with reduced motion forced on, so reveals and the ambient loop are
 * settled rather than mid-flight. A screenshot taken during a reveal shows
 * half-transparent content and reads as a contrast bug that is not there.
 *
 * Usage: node scripts/capture-review.mjs [baseURL] [outDir]
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, devices } from '@playwright/test';

const baseURL = process.argv[2] ?? 'http://127.0.0.1:4321';
const outDir = process.argv[3] ?? '.superpowers/review';

const ROUTES = [
  ['home', '/'],
  ['work-index', '/work/'],
  ['work-chainfren', '/work/chainfren/'],
  ['work-tivi', '/work/tivi-tvinbio/'],
  ['writing-index', '/writing/'],
  ['theses-index', '/theses/'],
  ['about', '/about/'],
  ['not-found', '/404.html'],
];

const VIEWPORTS = [
  ['desktop', devices['Desktop Chrome']],
  ['mobile', devices['iPhone 13']],
];

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
let captured = 0;
let skipped = 0;

for (const [viewportName, device] of VIEWPORTS) {
  const context = await browser.newContext({ ...device, reducedMotion: 'reduce' });
  const page = await context.newPage();

  for (const [name, route] of ROUTES) {
    const response = await page.goto(new URL(route, baseURL).href, {
      waitUntil: 'networkidle',
    });

    if (!response || response.status() >= 400) {
      skipped += 1;
      continue;
    }

    await page.screenshot({
      path: join(outDir, `${name}-${viewportName}.png`),
      fullPage: true,
    });
    captured += 1;
  }

  await context.close();
}

await browser.close();
console.log(`Captured ${captured} screenshots to ${outDir} (${skipped} routes not built yet)`);
