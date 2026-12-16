/**
 * Generates the default social preview image.
 *
 * The archive has no approved photography, so the preview is a typographic
 * composition built from the same four palette tokens and the same two
 * families as the site. That is a design-system asset, not fabricated project
 * media — it shows the reader what the site looks like, and claims nothing.
 *
 * Both font files are read from disk and handed to Satori as buffers. If either
 * the font or its licence is missing, this fails rather than silently
 * rendering in a fallback face — a preview card set in the renderer's default
 * font is not the design system, and the failure would be invisible.
 *
 * Deterministic: same inputs, same PNG. CI regenerates it on every build.
 */
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const PALETTE = {
  paper: '#f2f0e9',
  ink: '#11110f',
  signal: '#b83b22',
  system: '#193b8c',
  inkMuted: '#5c584f',
};

const FONT_FILES = [
  { name: 'Portfolio Editorial', file: 'src/assets/fonts/og/editorial.ttf' },
  { name: 'Portfolio System', file: 'src/assets/fonts/og/system.ttf' },
];

const LICENCE_FILES = [
  'src/assets/fonts/og/OFL-editorial.txt',
  'src/assets/fonts/og/OFL-system.txt',
];

async function requireFile(root, relativePath) {
  const absolute = join(root, relativePath);
  try {
    await access(absolute);
  } catch {
    throw new Error(
      `Social image generation failed: ${relativePath} is missing. ` +
        'Both OFL variable TTFs and both licence texts must be committed; ' +
        'a system font or a WOFF2 is not an acceptable substitute.',
    );
  }
  return absolute;
}

export async function loadOgFonts(root = projectRoot) {
  for (const licence of LICENCE_FILES) await requireFile(root, licence);

  const fonts = [];
  for (const { name, file } of FONT_FILES) {
    const absolute = await requireFile(root, file);
    const data = await readFile(absolute);
    if (data.byteLength < 1024) {
      throw new Error(`Social image generation failed: ${file} is too small to be a real font.`);
    }
    fonts.push({ name, data, weight: 400, style: 'normal' });
  }
  return fonts;
}

/** The card, as a Satori element tree. */
export function ogTemplate({ name, secondaryName, thesis, disciplines }) {
  const row = (children, style = {}) => ({
    type: 'div',
    props: { style: { display: 'flex', ...style }, children },
  });

  const text = (content, style) => ({
    type: 'div',
    props: { style: { display: 'flex', ...style }, children: content },
  });

  return {
    type: 'div',
    props: {
      style: {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: PALETTE.paper,
        color: PALETTE.ink,
        padding: '64px 72px',
        fontFamily: 'Portfolio Editorial',
      },
      children: [
        row(
          [
            text(name, {
              fontFamily: 'Portfolio System',
              fontSize: 26,
              letterSpacing: 2.6,
              textTransform: 'uppercase',
              color: PALETTE.ink,
            }),
            text(secondaryName, {
              fontFamily: 'Portfolio System',
              fontSize: 26,
              letterSpacing: 2.6,
              textTransform: 'uppercase',
              color: PALETTE.signal,
            }),
          ],
          { justifyContent: 'space-between', alignItems: 'baseline' },
        ),

        {
          type: 'div',
          props: {
            style: { display: 'flex', flexDirection: 'column' },
            children: [
              text(thesis, {
                fontSize: 86,
                lineHeight: 1.08,
                letterSpacing: -1.9,
                maxWidth: 900,
              }),
              // The signal rule, the same mark that sits under the hero.
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    width: 192,
                    height: 4,
                    marginTop: 44,
                    backgroundColor: PALETTE.signal,
                  },
                },
              },
            ],
          },
        },

        row(
          [
            text(disciplines, {
              fontFamily: 'Portfolio System',
              fontSize: 24,
              color: PALETTE.inkMuted,
            }),
            text('bolaji.wiki', {
              fontFamily: 'Portfolio System',
              fontSize: 24,
              color: PALETTE.system,
            }),
          ],
          { justifyContent: 'space-between', alignItems: 'baseline' },
        ),
      ],
    },
  };
}

export async function generateOgImage({
  root = projectRoot,
  outputPath = join(projectRoot, 'public/og/default.png'),
} = {}) {
  const fonts = await loadOgFonts(root);

  const svg = await satori(
    ogTemplate({
      name: 'Bolaji Majiyagbe',
      secondaryName: 'bolaji.eth',
      thesis: 'I build products and the operations behind them.',
      disciplines: 'Strategic operator · Lagos',
    }),
    { width: OG_WIDTH, height: OG_HEIGHT, fonts },
  );

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: OG_WIDTH },
    font: { loadSystemFonts: false },
  });
  const png = resvg.render().asPng();

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, png);

  return { outputPath, bytes: png.byteLength, width: OG_WIDTH, height: OG_HEIGHT };
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isCli) {
  generateOgImage()
    .then(({ outputPath, bytes, width, height }) => {
      console.log(`Wrote ${width}x${height} social image (${bytes} bytes) to ${outputPath}`);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
