import { gzipSync } from 'node:zlib';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  checkJsBudget,
  extractInlineModuleScripts,
  extractStaticModuleSpecifiers,
  mapModuleUrlToDist,
} from '../scripts/check-js-budget.mjs';

const temporaryDirectories: string[] = [];

async function createDist(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-js-budget-'));
  temporaryDirectories.push(directory);
  return directory;
}

async function writeDistFile(
  distDir: string,
  relativePath: string,
  contents: string,
): Promise<void> {
  const destination = join(distDir, relativePath);
  await mkdir(join(destination, '..'), { recursive: true });
  await writeFile(destination, contents);
}

async function compressedSize(distDir: string, relativePath: string): Promise<number> {
  return gzipSync(await readFile(join(distDir, relativePath))).byteLength;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe('checkJsBudget', () => {
  it('deduplicates a shared static dependency within each route', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'index.html',
      '<script type="module" src="_astro/entry.js"></script>',
    );
    await writeDistFile(
      distDir,
      '_astro/entry.js',
      `import './left.js'; import './right.js';`,
    );
    await writeDistFile(distDir, '_astro/left.js', `import './shared.js';`);
    await writeDistFile(distDir, '_astro/right.js', `import './shared.js';`);
    await writeDistFile(distDir, '_astro/shared.js', 'export const shared = 1;');

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });
    const expected = await Promise.all(
      ['_astro/entry.js', '_astro/left.js', '_astro/right.js', '_astro/shared.js'].map(
        (path) => compressedSize(distDir, path),
      ),
    );

    expect(report.worstRoute.dependencies).toHaveLength(4);
    expect(report.worstRoute.compressedBytes).toBe(
      expected.reduce((total, size) => total + size, 0),
    );
  });

  it('counts side-effect imports and re-export-from dependencies', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'notes/index.html',
      '<script src="/portfolio/_astro/entry.js" type="module"></script>',
    );
    await writeDistFile(
      distDir,
      '_astro/entry.js',
      `import './setup.js'; import{ named }from'./named.js'; export { value } from './value.js'; export*from'./more.js';`,
    );
    await writeDistFile(distDir, '_astro/setup.js', 'globalThis.ready = true;');
    await writeDistFile(distDir, '_astro/named.js', 'export const named = true;');
    await writeDistFile(distDir, '_astro/value.js', 'export const value = 1;');
    await writeDistFile(distDir, '_astro/more.js', 'export const more = 2;');

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });

    expect(report.worstRoute.route).toBe('/notes/');
    expect(report.worstRoute.dependencies).toEqual([
      '_astro/entry.js',
      '_astro/more.js',
      '_astro/named.js',
      '_astro/setup.js',
      '_astro/value.js',
    ]);
  });

  it('does not count dynamically imported chunks', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'index.html',
      '<script type="module" src="/_astro/entry.js"></script>',
    );
    await writeDistFile(
      distDir,
      '_astro/entry.js',
      `const loadLater = () => import('./lazy.js'); export { loadLater };`,
    );
    await writeDistFile(distDir, '_astro/lazy.js', 'export const lazy = true;');

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });

    expect(report.worstRoute.dependencies).toEqual(['_astro/entry.js']);
  });

  it('fails over budget with the route, dependency list, and compressed total', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'heavy/index.html',
      '<script type="module" src="/_astro/heavy.js"></script>',
    );
    await writeDistFile(distDir, '_astro/heavy.js', 'export const payload = "abcdefghijk";');

    await expect(checkJsBudget({ distDir, budgetBytes: 1 })).rejects.toThrow(
      /Worst route: \/heavy\/[\s\S]*_astro\/heavy\.js[\s\S]*Compressed total: \d+ bytes/,
    );
  });
});

describe('inline module scripts', () => {
  /*
   * A small bundle is inlined into the HTML rather than emitted as a file.
   * That is still initial client JavaScript, so it has to be measured; a
   * checker that only follows `src` attributes reports a page with real
   * scripting as costing zero bytes.
   */
  it('counts an inline module script toward the route total', async () => {
    const distDir = await createDist();
    const inline = 'const ready=true;document.documentElement.dataset.ready=String(ready);';
    await writeDistFile(distDir, 'index.html', `<script type="module">${inline}</script>`);

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });

    expect(report.worstRoute.compressedBytes).toBe(gzipSync(inline).byteLength);
    expect(report.worstRoute.dependencies).toEqual(['index.html (inline module #1)']);
  });

  it('follows static imports made from an inline module script', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'index.html',
      `<script type="module">import '/_astro/helper.js';</script>`,
    );
    await writeDistFile(distDir, '_astro/helper.js', 'export const helper = 1;');

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });

    expect(report.worstRoute.dependencies).toContain('_astro/helper.js');
  });

  it('fails when inline scripts alone exceed the budget', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'index.html',
      `<script type="module">${'const x = "padding";'.repeat(200)}</script>`,
    );

    await expect(checkJsBudget({ distDir, budgetBytes: 1 })).rejects.toThrow(
      /Worst route: \/[\s\S]*inline module[\s\S]*Compressed total: \d+ bytes/,
    );
  });

  it('ignores non-module and JSON-LD scripts', async () => {
    const distDir = await createDist();
    await writeDistFile(
      distDir,
      'index.html',
      '<script type="application/ld+json">{"@type":"Person"}</script>' +
        '<script>var legacy = 1;</script>',
    );

    const report = await checkJsBudget({ distDir, budgetBytes: 102_400 });

    expect(report.worstRoute.compressedBytes).toBe(0);
    expect(report.worstRoute.dependencies).toEqual([]);
  });
});

describe('extractInlineModuleScripts', () => {
  it('returns only the bodies of inline module scripts', () => {
    const html =
      '<script type="module" src="/_astro/external.js"></script>' +
      '<script type="module">inline();</script>' +
      '<script type="application/ld+json">{}</script>';

    expect(extractInlineModuleScripts(html)).toEqual(['inline();']);
  });

  it('does not treat a script with a src attribute as inline', () => {
    expect(
      extractInlineModuleScripts('<script type="module" src="/a.js">/*ignored*/</script>'),
    ).toEqual([]);
  });
});

describe('extractStaticModuleSpecifiers', () => {
  it('finds a side-effect import separated by a comment', async () => {
    expect(await extractStaticModuleSpecifiers(`import/*c*/'./side.js';`)).toEqual(['./side.js']);
  });

  it('finds an export-all declaration separated by comments', async () => {
    expect(await extractStaticModuleSpecifiers(`export/*c*/*from'./all.js';`)).toEqual([
      './all.js',
    ]);
  });

  it('finds a named re-export whose source is separated by a comment', async () => {
    expect(await extractStaticModuleSpecifiers(`export{value}from/*c*/'./value.js';`)).toEqual([
      './value.js',
    ]);
  });
});

describe('mapModuleUrlToDist', () => {
  it('maps a root Astro asset URL into dist', async () => {
    const distDir = await createDist();

    expect(
      mapModuleUrlToDist({
        distDir,
        importerPath: join(distDir, 'index.html'),
        specifier: '/_astro/entry.js',
      }),
    ).toBe(join(distDir, '_astro/entry.js'));
  });

  it('maps a base-prefixed Astro asset URL into dist', async () => {
    const distDir = await createDist();

    expect(
      mapModuleUrlToDist({
        distDir,
        importerPath: join(distDir, 'index.html'),
        specifier: '/bolajimaj/_astro/entry.js',
      }),
    ).toBe(join(distDir, '_astro/entry.js'));
  });

  it('rejects module paths that traverse outside dist', async () => {
    const distDir = await createDist();

    expect(() =>
      mapModuleUrlToDist({
        distDir,
        importerPath: join(distDir, '_astro/entry.js'),
        specifier: '../../escape.js',
      }),
    ).toThrow(/escapes dist/iu);
  });
});
