/**
 * Verifies the social-image fonts against their recorded provenance.
 *
 * Two things are being protected. First, that the committed upstream files are
 * still byte-exact copies of the OFL releases they claim to be — a font swapped
 * for a lookalike would otherwise be invisible. Second, that every licence text
 * is present, because shipping the font without it is a licence breach that no
 * test would otherwise catch.
 *
 * The instanced files are checked too, so the card cannot quietly change weight.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FONT_DIR = 'src/assets/fonts/og';

async function digest(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}

export async function checkFontProvenance({ projectRoot = process.cwd() } = {}) {
  const dir = join(projectRoot, FONT_DIR);
  const manifest = JSON.parse(await readFile(join(dir, 'PROVENANCE.json'), 'utf8'));
  const entries = Object.entries(manifest.fonts ?? {});

  if (entries.length === 0) {
    throw new Error('Font provenance check failed closed: no fonts are recorded');
  }

  const problems = [];

  for (const [role, font] of entries) {
    for (const [label, file, expected] of [
      ['upstream', font.upstream?.file, font.upstream?.sha256],
      ['instance', font.instance?.file, font.instance?.sha256],
      ['licence', font.licenseFile, font.licenseSha256],
    ]) {
      if (!file || !expected) {
        problems.push(`${role}: the ${label} file or its digest is not recorded`);
        continue;
      }

      let actual;
      try {
        actual = await digest(join(dir, file));
      } catch {
        problems.push(`${role}: ${label} file ${file} is missing`);
        continue;
      }

      if (actual !== expected) {
        problems.push(
          `${role}: ${label} ${file} does not match its recorded digest\n` +
            `  expected ${expected}\n  actual   ${actual}`,
        );
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(`Font provenance check failed\n${problems.join('\n')}`);
  }

  return { checked: entries.length };
}

export async function runFontProvenanceCli({ projectRoot = process.cwd(), log = console.log } = {}) {
  const { checked } = await checkFontProvenance({ projectRoot });
  log(`Font provenance check passed (${checked} families)`);
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  runFontProvenanceCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
