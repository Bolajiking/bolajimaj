import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  checkPublicOutput,
  findInternalNote,
  runPublicOutputCli,
} from '../scripts/check-public-output.mjs';

const temporaryDirectories: string[] = [];
const syntheticTerm = ['velvet', 'falcon'].join(' ');
const syntheticDigest = createHash('sha256').update(syntheticTerm).digest('hex');

async function createProject(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-privacy-'));
  temporaryDirectories.push(directory);
  return directory;
}

async function writeProjectFile(
  projectRoot: string,
  relativePath: string,
  contents: string,
): Promise<void> {
  const destination = join(projectRoot, relativePath);
  await mkdir(join(destination, '..'), { recursive: true });
  await writeFile(destination, contents);
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe('checkPublicOutput', () => {
  it('rejects prohibited content text', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(
      projectRoot,
      'src/content/work/example.md',
      `A harmless paragraph mentions ${syntheticTerm}.`,
    );

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/content.*digest/iu);
  });

  it('rejects prohibited text inside an MDX comment', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(
      projectRoot,
      'src/content/writing/example.mdx',
      `{/* ${syntheticTerm} */}`,
    );

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/content.*digest/iu);
  });

  it('rejects a prohibited filename below the content root', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(
      projectRoot,
      'src/content/work/velvet-falcon.bin',
      'binary fixture placeholder',
    );

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/filename.*digest/iu);
  });

  it('rejects a prohibited filename below the public root', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(
      projectRoot,
      'public/assets/velvet_falcon.dat',
      'binary fixture placeholder',
    );

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/filename.*digest/iu);
  });

  it('rejects symlinks anywhere below the content root', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(projectRoot, 'outside.md', 'clean');
    const contentRoot = join(projectRoot, 'src/content/work');
    await mkdir(contentRoot, { recursive: true });
    await symlink(join(projectRoot, 'outside.md'), join(contentRoot, 'linked.md'));

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/symlink/iu);
  });

  it('does not silently skip a symlink below another scanned root', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(projectRoot, 'outside.txt', syntheticTerm);
    const publicRoot = join(projectRoot, 'public');
    await mkdir(publicRoot, { recursive: true });
    await symlink(join(projectRoot, 'outside.txt'), join(publicRoot, 'linked.txt'));

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/symlink/iu);
  });

  it('fails closed when no prohibited digests are configured', async () => {
    const projectRoot = await createProject();

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [] }),
    ).rejects.toThrow(/digest configuration is empty/iu);
  });

  it('fails closed when a configured digest is malformed', async () => {
    const projectRoot = await createProject();

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: ['not-a-sha256-digest'] }),
    ).rejects.toThrow(/digest configuration is invalid/iu);
  });

  it('rejects absolute paths from a personal computer', async () => {
    const projectRoot = await createProject();
    const leakedPath = ['/Users/example/Developer', 'notes/note.md'].join('/');
    await writeProjectFile(projectRoot, 'dist/index.html', leakedPath);

    await expect(
      checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] }),
    ).rejects.toThrow(/local path/iu);
  });

  it('rejects a term from the local private list without repeating it', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(projectRoot, '.private-terms', 'Quartz Heron\n');
    await writeProjectFile(projectRoot, 'dist/index.html', '<p>Built with quartz heron.</p>');

    const result = checkPublicOutput({ projectRoot, prohibitedDigests: [syntheticDigest] });
    await expect(result).rejects.toThrow(/private term: dist\/index\.html/u);
    await expect(result).rejects.not.toThrow(/quartz/iu);
  });

  it('passes clean source, public, and generated roots with exact CLI output', async () => {
    const projectRoot = await createProject();
    await writeProjectFile(projectRoot, 'src/content/work/example.md', 'Clean work.');
    await writeProjectFile(projectRoot, 'public/icon.svg', '<svg></svg>');
    await writeProjectFile(projectRoot, 'dist/index.html', '<main>Clean page.</main>');
    const output: string[] = [];

    await runPublicOutputCli({
      projectRoot,
      prohibitedDigests: [syntheticDigest],
      log: (message) => output.push(message),
    });

    expect(output).toEqual(['Public-output privacy check passed']);
  });
});

describe('internal-note wording', () => {
  it.each([
    '## Where it appears in the work',
    'This question remains\n unresolved.',
  ])('flags %j', (value) => {
    expect(findInternalNote(value)).toBeTruthy();
  });

  it('leaves ordinary public copy alone', () => {
    expect(findInternalNote('I lead the product strategy and the positioning.')).toBeUndefined();
  });
});
