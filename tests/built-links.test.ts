import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  candidateFiles,
  checkBuiltLinks,
  classifyUrl,
  isUnderBase,
  normalizeBase,
} from '../scripts/check-built-links.mjs';

const temporaryDirectories: string[] = [];

async function createDist(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'portfolio-links-'));
  temporaryDirectories.push(dir);
  return dir;
}

async function write(dist: string, relativePath: string, contents: string): Promise<void> {
  const target = join(dist, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

const silent = () => {};

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe('normalizeBase', () => {
  it('normalizes every spelling of "no base" to a single slash', () => {
    expect(normalizeBase(undefined)).toBe('/');
    expect(normalizeBase('/')).toBe('/');
  });

  it('gives a base a leading and trailing slash', () => {
    expect(normalizeBase('bolajimaj')).toBe('/bolajimaj/');
    expect(normalizeBase('/bolajimaj')).toBe('/bolajimaj/');
    expect(normalizeBase('/bolajimaj/')).toBe('/bolajimaj/');
  });
});

describe('classifyUrl', () => {
  const config = { site: 'https://bolaji.wiki', base: '/bolajimaj' };

  it('ignores fragments and non-navigational schemes', () => {
    for (const url of ['#main', 'mailto:a@b.c', 'tel:+123', 'data:image/png;base64,AA']) {
      expect(classifyUrl(url, config).kind).toBe('ignored');
    }
  });

  it('treats another origin as external', () => {
    expect(classifyUrl('https://tvin.bio/', config).kind).toBe('external');
    expect(classifyUrl('//cdn.example.com/a.js', config).kind).toBe('external');
  });

  it('treats a same-origin absolute URL as ours to verify', () => {
    const result = classifyUrl('https://bolaji.wiki/bolajimaj/work', config);
    expect(result.kind).toBe('internal');
    expect(result.path).toBe('/bolajimaj/work');
  });

  /*
   * The legacy compatibility page uses `../` precisely so it resolves under
   * both URL shapes. A relative URL cannot escape the base.
   */
  it('treats a relative URL as safe by construction', () => {
    expect(classifyUrl('../', config).kind).toBe('relative');
    expect(classifyUrl('work/chainfren', config).kind).toBe('relative');
  });
});

describe('isUnderBase', () => {
  it('accepts everything when there is no base', () => {
    expect(isUnderBase('/work', '/')).toBe(true);
  });

  it('accepts the base root and paths beneath it', () => {
    expect(isUnderBase('/bolajimaj', '/bolajimaj/')).toBe(true);
    expect(isUnderBase('/bolajimaj/work', '/bolajimaj/')).toBe(true);
  });

  it('rejects a path that escapes the base', () => {
    expect(isUnderBase('/work', '/bolajimaj/')).toBe(false);
    expect(isUnderBase('/bolajimajestic/work', '/bolajimaj/')).toBe(false);
  });
});

describe('candidateFiles', () => {
  it('maps a directory URL to its index', () => {
    expect(candidateFiles('/work/', '/')).toEqual([join('work', 'index.html')]);
  });

  it('maps an extensionless URL to both possible outputs', () => {
    expect(candidateFiles('/work', '/')).toEqual(['work.html', join('work', 'index.html')]);
  });

  it('strips the base before looking on disk', () => {
    expect(candidateFiles('/bolajimaj/work/', '/bolajimaj/')).toEqual([
      join('work', 'index.html'),
    ]);
  });

  it('leaves a file URL alone', () => {
    expect(candidateFiles('/og/default.png', '/')).toEqual(['og/default.png']);
  });
});

describe('checkBuiltLinks', () => {
  it('passes on a coherent root-path artifact', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', '<a href="/work/">Work</a><img src="/og/default.png">');
    await write(dist, 'work/index.html', '<a href="/">Home</a>');
    await write(dist, 'og/default.png', 'png');

    await expect(
      checkBuiltLinks({ distDir: dist, env: {}, log: silent }),
    ).resolves.toMatchObject({ base: '/' });
  });

  it('passes on a coherent base-path artifact', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', '<a href="/bolajimaj/work/">Work</a>');
    await write(dist, 'work/index.html', '<a href="/bolajimaj/">Home</a>');

    await expect(
      checkBuiltLinks({ distDir: dist, env: { PAGES_BASE: '/bolajimaj' }, log: silent }),
    ).resolves.toMatchObject({ base: '/bolajimaj/' });
  });

  /*
   * The whole reason this check exists: a link that is correct at the root and
   * broken under a base path.
   */
  it('fails when a link escapes the configured base', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', '<a href="/work/">Work</a>');
    await write(dist, 'work/index.html', 'ok');

    await expect(
      checkBuiltLinks({ distDir: dist, env: { PAGES_BASE: '/bolajimaj' }, log: silent }),
    ).rejects.toThrow(/escapes the base \/bolajimaj\//u);
  });

  it('fails when a link points at nothing built', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', '<a href="/missing/">Missing</a>');

    await expect(checkBuiltLinks({ distDir: dist, env: {}, log: silent })).rejects.toThrow(
      /points at nothing built/u,
    );
  });

  it('verifies a same-origin absolute canonical URL', async () => {
    const dist = await createDist();
    await write(
      dist,
      'index.html',
      '<link rel="canonical" href="https://bolaji.wiki/nowhere/" />',
    );

    await expect(checkBuiltLinks({ distDir: dist, env: {}, log: silent })).rejects.toThrow(
      /points at nothing built/u,
    );
  });

  it('leaves external links alone', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', '<a href="https://tvin.bio/">TVinBio</a>');

    await expect(checkBuiltLinks({ distDir: dist, env: {}, log: silent })).resolves.toBeTruthy();
  });

  it('verifies URLs inside a sitemap or feed', async () => {
    const dist = await createDist();
    await write(dist, 'index.html', 'ok');
    await write(
      dist,
      'sitemap-0.xml',
      '<urlset><url><loc>https://bolaji.wiki/ghost/</loc></url></urlset>',
    );

    await expect(checkBuiltLinks({ distDir: dist, env: {}, log: silent })).rejects.toThrow(
      /points at nothing built/u,
    );
  });

  it('fails closed on an empty artifact', async () => {
    const dist = await createDist();
    await write(dist, 'readme.txt', 'no documents here');

    await expect(checkBuiltLinks({ distDir: dist, env: {}, log: silent })).rejects.toThrow(
      /failed closed/u,
    );
  });
});
