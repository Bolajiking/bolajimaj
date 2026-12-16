import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.mdx',
  '.html',
  '.xml',
  '.json',
  '.js',
  '.css',
  '.txt',
  '.svg',
  '.webmanifest',
  '.map',
]);

const SCAN_ROOTS = [
  { relativePath: 'src/content' },
  { relativePath: 'public' },
  { relativePath: 'dist' },
];

export const DEFAULT_PROHIBITED_DIGESTS = Object.freeze([
  '5228b99377ddc73a3772f3c8e99e23389b5cc7a3bf11ab226fc67f9945ad5a5b',
  '404cdd7bc109c432f8cc2443b45bcfe95980f5107215c645236e577929ac3e52',
  '44b195c49e9e34be8cf0ab376bd74abbc7c149c600a226368a740c687c63aa54',
]);

const ABSOLUTE_HOME_PATH = /(?:\/(?:Users|home)\/[^/\s"'<>]+\/|[a-z]:\\Users\\)/iu;

/**
 * Wording that belongs to internal notes. The site is public, so a visitor must
 * never meet a reference to sources, claims or plans they cannot see.
 */
const INTERNAL_NOTE =
  /where it appears in the work|source notes?|editorial note|remains? unresolved/iu;

export function findInternalNote(value) {
  return value.replace(/\s+/gu, ' ').match(INTERNAL_NOTE)?.[0];
}

export function normalizeTokens(value) {
  return value.normalize('NFKC').toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function hashNormalizedValue(value) {
  return createHash('sha256').update(normalizeTokens(value).join(' ')).digest('hex');
}

export function findProhibitedDigests(value, prohibitedDigests) {
  const tokens = normalizeTokens(value);
  const configured = new Set(prohibitedDigests);
  const matches = new Set();

  for (let start = 0; start < tokens.length; start += 1) {
    for (let length = 1; length <= 4 && start + length <= tokens.length; length += 1) {
      const window = tokens.slice(start, start + length).join(' ');
      const digest = createHash('sha256').update(window).digest('hex');
      if (configured.has(digest)) matches.add(digest);
    }
  }

  return [...matches];
}

function inspectValue(value, location, category, prohibitedDigests, violations) {
  for (const digest of findProhibitedDigests(value, prohibitedDigests)) {
    violations.push(`${category}: ${location} matches prohibited digest ${digest}`);
  }

  if (ABSOLUTE_HOME_PATH.test(value)) {
    violations.push(`local path: ${location} contains an absolute path from a personal computer`);
  }

}

/**
 * Reads extra terms, one per line, from `.private-terms`. Git ignores that file,
 * so the terms stay on the author's computer and never enter the repository.
 */
export async function readPrivateTerms(projectRoot) {
  try {
    const contents = await readFile(join(projectRoot, '.private-terms'), 'utf8');
    return contents
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

async function pathExists(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function scanTree({
  absoluteRoot,
  relativeRoot,
  prohibitedDigests,
  privateTerms,
  violations,
}) {
  const rootStats = await pathExists(absoluteRoot);
  if (!rootStats) return;

  if (rootStats.isSymbolicLink()) {
    violations.push(`symlink: ${relativeRoot}`);
    return;
  }

  if (!rootStats.isDirectory()) {
    inspectValue(relativeRoot, relativeRoot, 'filename', prohibitedDigests, violations);
    return;
  }

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      const absolutePath = join(directory, entry.name);
      const relativePath = relative(absoluteRoot, absolutePath).split('\\').join('/');
      const displayPath = `${relativeRoot}/${relativePath}`;
      inspectValue(relativePath, displayPath, 'filename', prohibitedDigests, violations);

      if (entry.isSymbolicLink()) {
        violations.push(`symlink: ${displayPath}`);
        continue;
      }

      if (entry.isDirectory()) {
        await visit(absolutePath);
        continue;
      }

      if (entry.isFile() && TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        const contents = await readFile(absolutePath, 'utf8');
        inspectValue(contents, displayPath, 'content', prohibitedDigests, violations);

        // The message names the file only, so a build log never repeats a private term.
        if (privateTerms.some((term) => contents.toLowerCase().includes(term))) {
          violations.push(`private term: ${displayPath}`);
        }

        const note = relativeRoot === 'public' ? undefined : findInternalNote(contents);
        if (note) violations.push(`internal note: ${displayPath} contains "${note}"`);
      }
    }
  }

  await visit(absoluteRoot);
}

export async function checkPublicOutput({
  projectRoot = process.cwd(),
  prohibitedDigests = DEFAULT_PROHIBITED_DIGESTS,
} = {}) {
  const digests = [...prohibitedDigests];
  if (digests.length === 0) {
    throw new Error('Privacy check failed closed: prohibited digest configuration is empty');
  }
  if (digests.some((digest) => typeof digest !== 'string' || !/^[a-f\d]{64}$/u.test(digest))) {
    throw new Error('Privacy check failed closed: prohibited digest configuration is invalid');
  }

  const privateTerms = await readPrivateTerms(projectRoot);
  const violations = [];
  for (const root of SCAN_ROOTS) {
    await scanTree({
      absoluteRoot: join(projectRoot, root.relativePath),
      relativeRoot: root.relativePath,
      prohibitedDigests: digests,
      privateTerms,
      violations,
    });
  }

  if (violations.length > 0) {
    throw new Error(`Public-output privacy check failed\n${violations.join('\n')}`);
  }
}

export async function runPublicOutputCli({
  projectRoot = process.cwd(),
  prohibitedDigests = DEFAULT_PROHIBITED_DIGESTS,
  log = console.log,
} = {}) {
  await checkPublicOutput({ projectRoot, prohibitedDigests });
  log('Public-output privacy check passed');
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  runPublicOutputCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
