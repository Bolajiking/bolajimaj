import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  checkVerbatimContent,
  countWords,
  digestBody,
  normalizeBody,
} from '../scripts/check-verbatim-content.mjs';

const temporaryDirectories: string[] = [];

async function createProject(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'portfolio-verbatim-'));
  temporaryDirectories.push(root);
  await mkdir(join(root, 'docs'), { recursive: true });
  await mkdir(join(root, 'src/content/writing'), { recursive: true });
  return root;
}

async function writeEssay(root: string, slug: string, body: string): Promise<void> {
  const frontmatter = `---\ntitle: ${slug}\npreserveVerbatim: true\n---\n\n`;
  await writeFile(join(root, 'src/content/writing', `${slug}.mdx`), frontmatter + body);
}

async function writeManifest(
  root: string,
  essays: Record<string, { sha256: string; words: number }>,
): Promise<void> {
  await writeFile(join(root, 'docs/verbatim-hashes.json'), JSON.stringify({ essays }));
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('normalizeBody', () => {
  const canonical = 'First paragraph.\n\nSecond paragraph.\n';

  it('strips YAML frontmatter', () => {
    expect(normalizeBody(`---\ntitle: X\n---\n\n${canonical}`)).toBe(canonical);
  });

  it('converts CRLF to LF', () => {
    expect(normalizeBody('First paragraph.\r\n\r\nSecond paragraph.\r\n')).toBe(canonical);
  });

  it('removes trailing whitespace', () => {
    expect(normalizeBody('First paragraph.   \n\nSecond paragraph.\t\n')).toBe(canonical);
  });

  it('collapses to exactly one final newline', () => {
    expect(normalizeBody('First paragraph.\n\nSecond paragraph.\n\n\n\n')).toBe(canonical);
  });

  it('applies NFC so a decomposed accent matches its composed form', () => {
    // Same text, two encodings: precomposed \u00C0 versus A + combining grave
    // (U+0300). An editor or a paste can silently switch between them without
    // changing a single visible character.
    const composed = '\u00C0dun.\n';
    const decomposed = 'A\u0300dun.\n';
    expect(decomposed).not.toBe(composed);
    expect(normalizeBody(decomposed)).toBe(normalizeBody(composed));
  });

  it('does not alter words, punctuation, or paragraph order', () => {
    const body = 'Second.\n\nFirst—because order matters.\n';
    expect(normalizeBody(body)).toBe(body);
  });
});

describe('checkVerbatimContent', () => {
  const body = 'One two three.\n\nFour five.\n';

  it('passes when the committed body matches the manifest', async () => {
    const root = await createProject();
    await writeEssay(root, 'essay', body);
    await writeManifest(root, {
      essay: { sha256: digestBody(body), words: countWords(body) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).resolves.toEqual({ checked: 1 });
  });

  /*
   * The middle of an essay is where an unnoticed change lands, which is why the
   * whole body is hashed rather than sampled.
   */
  it('fails on a single altered word in the middle of the body', async () => {
    const root = await createProject();
    await writeEssay(root, 'essay', 'One two three.\n\nFour FIVE.\n');
    await writeManifest(root, {
      essay: { sha256: digestBody(body), words: countWords(body) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).rejects.toThrow(
      /digest mismatch[\s\S]*do not regenerate the digest/iu,
    );
  });

  it('fails when a curly quote is replaced with a straight one', async () => {
    const original = 'Africa doesn’t need the internet.\n';
    const flattened = "Africa doesn't need the internet.\n";
    const root = await createProject();
    await writeEssay(root, 'essay', flattened);
    await writeManifest(root, {
      essay: { sha256: digestBody(original), words: countWords(original) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).rejects.toThrow(/digest mismatch/iu);
  });

  it('fails when a published essay has no manifest entry', async () => {
    const root = await createProject();
    await writeEssay(root, 'essay', body);
    await writeEssay(root, 'unlisted', body);
    await writeManifest(root, {
      essay: { sha256: digestBody(body), words: countWords(body) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).rejects.toThrow(
      /unlisted: published essay has no entry/iu,
    );
  });

  it('fails when the manifest names an essay that is not published', async () => {
    const root = await createProject();
    await writeManifest(root, {
      essay: { sha256: digestBody(body), words: countWords(body) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).rejects.toThrow(
      /not published/iu,
    );
  });

  it('fails closed when the manifest is empty', async () => {
    const root = await createProject();
    await writeManifest(root, {});

    await expect(checkVerbatimContent({ projectRoot: root })).rejects.toThrow(
      /failed closed/iu,
    );
  });

  it('ignores frontmatter changes, which are not part of the preserved body', async () => {
    const root = await createProject();
    await writeFile(
      join(root, 'src/content/writing/essay.mdx'),
      `---\ntitle: A different title entirely\ndescription: new\n---\n\n${body}`,
    );
    await writeManifest(root, {
      essay: { sha256: digestBody(body), words: countWords(body) },
    });

    await expect(checkVerbatimContent({ projectRoot: root })).resolves.toEqual({ checked: 1 });
  });
});
