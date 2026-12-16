/**
 * Crawls the built artifact and fails on any internal link that escapes the
 * configured base or points at something that was not generated.
 *
 * This is the check that catches the failure mode a base path creates: a
 * hand-written `/work` that resolves correctly during a root-path build and
 * 404s the moment the site is served from `/bolajimaj/`. Because it reads the
 * same deployment helper the build does, it verifies the artifact that will
 * actually be deployed rather than a guess about it.
 */
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { getDeploymentConfig } from '../config/deployment.mjs';

const CRAWLED_EXTENSIONS = new Set(['.html', '.xml']);

/** Attributes that carry a URL we are responsible for. */
const URL_ATTRIBUTES = ['href', 'src', 'content'];

function toPosix(path) {
  return path.split(sep).join('/');
}

export function normalizeBase(base) {
  if (!base || base === '/') return '/';
  const withLeading = base.startsWith('/') ? base : `/${base}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * Classifies a URL found in the artifact.
 *
 * `external` and `ignored` are not our problem. `internal` must live under the
 * base and must resolve to a generated file.
 */
export function classifyUrl(rawUrl, { site, base }) {
  const url = rawUrl.trim();
  if (url === '') return { kind: 'ignored' };
  if (url.startsWith('#')) return { kind: 'ignored' };
  if (/^(mailto:|tel:|data:|javascript:)/iu.test(url)) return { kind: 'ignored' };

  const normalizedBase = normalizeBase(base);

  if (/^https?:\/\//iu.test(url)) {
    // Absolute URLs on our own origin are still ours to verify.
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return { kind: 'invalid', reason: 'unparseable absolute URL' };
    }
    const origin = new URL(site).origin;
    if (parsed.origin !== origin) return { kind: 'external' };
    return { kind: 'internal', path: parsed.pathname, normalizedBase };
  }

  if (url.startsWith('//')) return { kind: 'external' };

  // A relative URL is resolved by the browser against the current document, so
  // it cannot escape the base. The legacy compatibility page depends on this.
  if (!url.startsWith('/')) return { kind: 'relative' };

  return { kind: 'internal', path: url.split('#')[0].split('?')[0], normalizedBase };
}

export function isUnderBase(path, normalizedBase) {
  if (normalizedBase === '/') return true;
  return path === normalizedBase.slice(0, -1) || path.startsWith(normalizedBase);
}

/** Maps a base-relative request path to the file that should serve it. */
export function candidateFiles(path, normalizedBase) {
  const withoutBase =
    normalizedBase === '/' ? path : `/${path.slice(normalizedBase.length - 1)}`.replace(/^\/+/u, '/');
  const clean = withoutBase.replace(/^\/+/u, '');

  if (clean === '' || clean.endsWith('/')) {
    return [join(clean, 'index.html')];
  }
  if (extname(clean) !== '') return [clean];
  return [`${clean}.html`, join(clean, 'index.html')];
}

async function listFiles(root) {
  const files = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(path);
    }
  }
  await visit(root);
  return files;
}

function extractUrls(source) {
  const urls = [];
  const attributePattern = new RegExp(
    `\\b(${URL_ATTRIBUTES.join('|')})\\s*=\\s*"([^"]*)"`,
    'giu',
  );
  for (const match of source.matchAll(attributePattern)) {
    const [, attribute, value] = match;
    // `content` carries a URL only on the OG/Twitter URL and image tags.
    if (attribute === 'content' && !/^(https?:)?\/\//iu.test(value) && !value.startsWith('/')) {
      continue;
    }
    urls.push({ attribute, value });
  }

  // RSS and sitemap put URLs in element text rather than attributes.
  for (const match of source.matchAll(/<(loc|link|guid)[^>]*>([^<]+)<\/\1>/giu)) {
    urls.push({ attribute: match[1], value: match[2].trim() });
  }

  return urls;
}

export async function checkBuiltLinks({
  distDir = join(process.cwd(), 'dist'),
  env = process.env,
  log = console.log,
} = {}) {
  const absoluteDist = resolve(distDir);
  const { site, base } = getDeploymentConfig(env);
  const normalizedBase = normalizeBase(base);

  let files;
  try {
    files = await listFiles(absoluteDist);
  } catch {
    throw new Error(`Built-link check failed: no artifact at ${absoluteDist}`);
  }

  const present = new Set(files.map((file) => toPosix(relative(absoluteDist, file))));
  const documents = files.filter((file) => CRAWLED_EXTENSIONS.has(extname(file).toLowerCase()));

  if (documents.length === 0) {
    throw new Error(`Built-link check failed closed: no HTML or XML found in ${absoluteDist}`);
  }

  const problems = [];

  for (const document of documents) {
    const where = toPosix(relative(absoluteDist, document));
    const source = await readFile(document, 'utf8');

    for (const { attribute, value } of extractUrls(source)) {
      const classified = classifyUrl(value, { site, base });
      if (classified.kind !== 'internal') continue;

      if (!isUnderBase(classified.path, normalizedBase)) {
        problems.push(
          `${where}: ${attribute}="${value}" escapes the base ${normalizedBase}`,
        );
        continue;
      }

      const candidates = candidateFiles(classified.path, normalizedBase);
      const resolved = candidates.some((candidate) => present.has(toPosix(candidate)));
      if (!resolved) {
        problems.push(
          `${where}: ${attribute}="${value}" points at nothing built ` +
            `(looked for ${candidates.join(', ')})`,
        );
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(`Built-link check failed\n${problems.join('\n')}`);
  }

  log(`Built-link check passed: base ${normalizedBase}, ${documents.length} documents`);
  return { base: normalizedBase, documents: documents.length };
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  checkBuiltLinks().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
