import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

import { init, parse } from 'es-module-lexer';

export const DEFAULT_JS_BUDGET_BYTES = 102_400;

function toPosix(path) {
  return path.split(sep).join('/');
}

function isWithin(root, candidate) {
  const relativePath = relative(root, candidate);
  return relativePath === '' || (!relativePath.startsWith('..') && !relativePath.startsWith(sep));
}

function stripUrlDecorations(specifier) {
  const undecorated = specifier.split('#', 1)[0].split('?', 1)[0];
  try {
    return decodeURIComponent(undecorated);
  } catch {
    throw new Error(`Invalid encoded module path: ${specifier}`);
  }
}

function isRemoteSpecifier(specifier) {
  return specifier.startsWith('//') || /^[a-z][a-z\d+.-]*:/iu.test(specifier);
}

function assertSafeDistPath(distDir, candidate, specifier) {
  const resolved = resolve(candidate);
  if (!isWithin(resolve(distDir), resolved)) {
    throw new Error(`Module path escapes dist: ${specifier}`);
  }
  return resolved;
}

export function mapModuleUrlToDist({
  distDir,
  importerPath,
  specifier,
  allowBareRelative = false,
}) {
  if (isRemoteSpecifier(specifier)) return undefined;
  const cleanSpecifier = stripUrlDecorations(specifier);
  if (cleanSpecifier.includes('\\')) {
    throw new Error(`Backslashes are not allowed in module URLs: ${specifier}`);
  }

  if (cleanSpecifier.startsWith('/')) {
    const segments = cleanSpecifier.split('/').filter(Boolean);
    const assetIndex = segments.indexOf('_astro');
    const distRelative = assetIndex >= 0 ? segments.slice(assetIndex) : segments;
    return assertSafeDistPath(distDir, join(distDir, ...distRelative), specifier);
  }

  if (!cleanSpecifier.startsWith('.') && !allowBareRelative) return undefined;
  return assertSafeDistPath(distDir, resolve(dirname(importerPath), cleanSpecifier), specifier);
}

function parseAttributes(attributeSource) {
  const attributes = new Map();
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;

  for (const match of attributeSource.matchAll(pattern)) {
    attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '');
  }

  return attributes;
}

export function extractInitialModuleSources(html) {
  const sources = [];
  for (const match of html.matchAll(/<script\b([^>]*)>/giu)) {
    const attributes = parseAttributes(match[1]);
    if (attributes.get('type')?.toLowerCase() !== 'module') continue;
    const source = attributes.get('src');
    if (source) sources.push(source);
  }
  return sources;
}

/**
 * Bodies of inline `<script type="module">` blocks.
 *
 * A bundler small enough to inline its output still ships initial client
 * JavaScript. Measuring only `src` attributes would report such a page as
 * costing nothing, so the inline bytes are counted against the same budget and
 * their static imports are followed like any other entry point.
 */
export function extractInlineModuleScripts(html) {
  const bodies = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)) {
    const attributes = parseAttributes(match[1]);
    if (attributes.get('type')?.toLowerCase() !== 'module') continue;
    if (attributes.has('src')) continue;
    bodies.push(match[2]);
  }
  return bodies;
}

export async function extractStaticModuleSpecifiers(source) {
  await init;
  const [imports] = parse(source);
  return imports
    .filter(({ d, n }) => d === -1 && typeof n === 'string')
    .map(({ n }) => n);
}

async function listHtmlFiles(distDir) {
  const files = [];

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && extname(entry.name).toLowerCase() === '.html') files.push(path);
    }
  }

  await visit(distDir);
  return files.sort();
}

function routeForHtml(distDir, htmlPath) {
  const relativePath = toPosix(relative(distDir, htmlPath));
  if (relativePath === 'index.html') return '/';
  if (relativePath.endsWith('/index.html')) return `/${relativePath.slice(0, -'index.html'.length)}`;
  return `/${relativePath}`;
}

async function assertReadableFile(path, specifier) {
  try {
    const details = await stat(path);
    if (!details.isFile()) throw new Error('not a file');
  } catch (error) {
    throw new Error(`Unable to resolve local module ${specifier}: ${error.message}`);
  }
}

async function collectRouteDependencies(distDir, htmlPath, initialSources, inlineScripts = []) {
  const reachable = new Set();

  async function visit(modulePath, specifier) {
    await assertReadableFile(modulePath, specifier);
    if (reachable.has(modulePath)) return;
    reachable.add(modulePath);

    const source = await readFile(modulePath, 'utf8');
    await follow(source, modulePath);
  }

  async function follow(source, importerPath) {
    for (const dependencySpecifier of await extractStaticModuleSpecifiers(source)) {
      const dependencyPath = mapModuleUrlToDist({
        distDir,
        importerPath,
        specifier: dependencySpecifier,
      });
      if (!dependencyPath) continue;
      await visit(dependencyPath, dependencySpecifier);
    }
  }

  for (const source of initialSources) {
    const modulePath = mapModuleUrlToDist({
      distDir,
      importerPath: htmlPath,
      specifier: source,
      allowBareRelative: true,
    });
    if (modulePath) await visit(modulePath, source);
  }

  // Inline bodies are entry points too: follow their static imports so a
  // one-line inline script that pulls in a large chunk is still measured.
  for (const body of inlineScripts) {
    await follow(body, htmlPath);
  }

  return [...reachable];
}

export function formatRouteReport(route, budgetBytes, passed) {
  const dependencyLines =
    route.dependencies.length > 0
      ? route.dependencies.map((dependency) => `- ${dependency}`).join('\n')
      : '- (none)';
  return [
    `Worst route: ${route.route}`,
    'Dependencies:',
    dependencyLines,
    `Compressed total: ${route.compressedBytes} bytes`,
    `Budget limit: ${budgetBytes} bytes`,
    `Status: ${passed ? 'passed' : 'failed'}`,
  ].join('\n');
}

export async function analyzeJsBudget({ distDir }) {
  const absoluteDist = resolve(distDir);
  const htmlFiles = await listHtmlFiles(absoluteDist);
  if (htmlFiles.length === 0) throw new Error(`No generated HTML files found in ${absoluteDist}`);

  const routes = [];
  for (const htmlPath of htmlFiles) {
    const html = await readFile(htmlPath, 'utf8');
    const inlineScripts = extractInlineModuleScripts(html);
    const paths = await collectRouteDependencies(
      absoluteDist,
      htmlPath,
      extractInitialModuleSources(html),
      inlineScripts,
    );

    const htmlRelative = toPosix(relative(absoluteDist, htmlPath));
    const dependencies = paths.map((path) => toPosix(relative(absoluteDist, path))).sort();
    for (const [index] of inlineScripts.entries()) {
      dependencies.push(`${htmlRelative} (inline module #${index + 1})`);
    }

    const fileBytes = (
      await Promise.all(paths.map(async (path) => gzipSync(await readFile(path)).byteLength))
    ).reduce((total, bytes) => total + bytes, 0);
    const inlineBytes = inlineScripts.reduce(
      (total, body) => total + gzipSync(body).byteLength,
      0,
    );

    routes.push({
      route: routeForHtml(absoluteDist, htmlPath),
      dependencies,
      compressedBytes: fileBytes + inlineBytes,
    });
  }

  routes.sort(
    (left, right) =>
      right.compressedBytes - left.compressedBytes || left.route.localeCompare(right.route),
  );
  return { routes, worstRoute: routes[0] };
}

export async function checkJsBudget({
  distDir = join(process.cwd(), 'dist'),
  budgetBytes = DEFAULT_JS_BUDGET_BYTES,
} = {}) {
  const report = await analyzeJsBudget({ distDir });
  if (report.worstRoute.compressedBytes > budgetBytes) {
    throw new Error(formatRouteReport(report.worstRoute, budgetBytes, false));
  }
  return report;
}

export async function runJsBudgetCli({
  distDir = join(process.cwd(), 'dist'),
  budgetBytes = DEFAULT_JS_BUDGET_BYTES,
  log = console.log,
} = {}) {
  const report = await checkJsBudget({ distDir, budgetBytes });
  log(formatRouteReport(report.worstRoute, budgetBytes, true));
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  runJsBudgetCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
