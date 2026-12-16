/**
 * Verbatim integrity check for the finished essays.
 *
 * Bolaji's essays are published unchanged. The risk is not deliberate rewriting
 * — it is drift: a well-meaning typo fix, an editor stripping a curly quote, an
 * automated formatter reflowing a paragraph. Any of those silently makes the
 * page a paraphrase of the source.
 *
 * So the whole body is hashed, not a sample. Representative opening and closing
 * assertions can supplement this; they cannot replace it, because the middle of
 * an essay is exactly where an unnoticed change lands.
 *
 * If this check fails, the correct response is to review the change to the
 * essay. Regenerating the digest to make it pass defeats the purpose.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/u;

/**
 * The only permitted normalization. A DOCX-to-Markdown conversion may turn
 * headings, emphasis, links, and footnotes into Markdown syntax; it may not
 * alter words, punctuation, paragraph order, or citations.
 */
export function normalizeBody(source) {
  const withoutFrontmatter = source.replace(FRONTMATTER, '');
  const unified = withoutFrontmatter
    .normalize('NFC')
    .replace(/\r\n/gu, '\n')
    .replace(/\r/gu, '\n');
  const trimmedLines = unified
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/u, ''))
    .join('\n');
  return `${trimmedLines.replace(/^\n+|\n+$/gu, '')}\n`;
}

export function digestBody(body) {
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

export function countWords(body) {
  return body.split(/\s+/u).filter(Boolean).length;
}

export async function checkVerbatimContent({
  projectRoot = process.cwd(),
  manifestPath = join(projectRoot, 'docs/verbatim-hashes.json'),
  contentDir = join(projectRoot, 'src/content/writing'),
} = {}) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const expected = manifest.essays ?? {};
  const expectedSlugs = Object.keys(expected);

  if (expectedSlugs.length === 0) {
    throw new Error('Verbatim check failed closed: the integrity manifest lists no essays');
  }

  const files = (await readdir(contentDir)).filter((name) => /\.mdx?$/u.test(name));
  const presentSlugs = files.map((name) => name.replace(/\.mdx?$/u, ''));
  const problems = [];

  for (const slug of presentSlugs) {
    if (!expectedSlugs.includes(slug)) {
      problems.push(`${slug}: published essay has no entry in the integrity manifest`);
    }
  }

  for (const slug of expectedSlugs) {
    if (!presentSlugs.includes(slug)) {
      problems.push(`${slug}: integrity manifest names an essay that is not published`);
      continue;
    }

    const file = files.find((name) => name.replace(/\.mdx?$/u, '') === slug);
    const body = normalizeBody(await readFile(join(contentDir, file), 'utf8'));
    const actualDigest = digestBody(body);
    const actualWords = countWords(body);

    if (actualDigest !== expected[slug].sha256) {
      problems.push(
        `${slug}: body digest mismatch\n` +
          `  expected ${expected[slug].sha256}\n` +
          `  actual   ${actualDigest}\n` +
          `  expected ${expected[slug].words} words, found ${actualWords}\n` +
          '  The essay text changed. Review the change; do not regenerate the digest.',
      );
    } else if (actualWords !== expected[slug].words) {
      problems.push(
        `${slug}: word count mismatch (expected ${expected[slug].words}, found ${actualWords})`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(`Verbatim content check failed\n${problems.join('\n')}`);
  }

  return { checked: expectedSlugs.length };
}

export async function runVerbatimCli({ projectRoot = process.cwd(), log = console.log } = {}) {
  await checkVerbatimContent({ projectRoot });
  log('Verbatim content check passed');
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  runVerbatimCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
