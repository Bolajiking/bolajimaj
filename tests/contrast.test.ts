import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The design system fixes six approved contrast pairings and requires every
 * surface to declare an explicit foreground and background. These tests compute
 * the ratios from the committed token values, so a palette edit that breaks
 * WCAG AA fails here rather than in a manual audit.
 */

const tokensCss = readFileSync(
  fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)),
  'utf8',
);

function readToken(name: string): string {
  const match = tokensCss.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8});`, 'i'));
  if (!match) throw new Error(`Token --${name} is not defined as a literal colour`);
  return match[1];
}

function channel(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const normalized =
    hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [lighter, darker] = a > b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

const paper = readToken('paper');
const ink = readToken('ink');
const signal = readToken('signal');
const system = readToken('system');
const inkMuted = readToken('ink-muted');
const paperMuted = readToken('paper-muted');
const signalOnInk = readToken('signal-on-ink');
const systemOnInk = readToken('system-on-ink');

describe('approved palette', () => {
  it('uses the exact hex values in the design system', () => {
    expect(paper.toLowerCase()).toBe('#f2f0e9');
    expect(ink.toLowerCase()).toBe('#11110f');
    expect(signal.toLowerCase()).toBe('#b83b22');
    expect(system.toLowerCase()).toBe('#193b8c');
  });
});

describe('approved contrast pairings', () => {
  const pairings: ReadonlyArray<readonly [string, string, string, number]> = [
    ['soft ink on warm paper', ink, paper, 16.5],
    ['warm paper on soft ink', paper, ink, 16.5],
    ['signal red on warm paper', signal, paper, 4.95],
    ['warm paper on signal red', paper, signal, 4.95],
    ['deep blue on warm paper', system, paper, 8.95],
    ['white on deep blue', '#ffffff', system, 10.2],
  ];

  for (const [name, foreground, background, minimum] of pairings) {
    it(`${name} meets its approved ratio`, () => {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(minimum);
    });
  }
});

describe('derived surface tints', () => {
  // Muted text is real body-size copy, so it must clear AA (4.5:1), not the
  // large-text allowance.
  const tints: ReadonlyArray<readonly [string, string, string]> = [
    ['muted ink on paper', inkMuted, paper],
    ['muted paper on ink', paperMuted, ink],
    ['signal accent on ink', signalOnInk, ink],
    ['system link on ink', systemOnInk, ink],
  ];

  for (const [name, foreground, background] of tints) {
    it(`${name} meets WCAG AA for body text`, () => {
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('surface declarations', () => {
  const surfaces = ['surface-paper', 'surface-ink', 'surface-signal', 'surface-system'];

  for (const surface of surfaces) {
    it(`.${surface} sets both a foreground and a background`, () => {
      const block = tokensCss.match(new RegExp(`\\.${surface}\\s*\\{([^}]*)\\}`, 'u'));
      expect(block, `.${surface} is not defined`).not.toBeNull();
      const body = block![1];
      expect(body).toMatch(/(^|[\s;])color:/u);
      expect(body).toMatch(/(^|[\s;])background:/u);
      // A surface must also reset the contextual tokens so nested content never
      // inherits an unreadable foreground across a surface change.
      expect(body).toMatch(/--surface-fg:/u);
      expect(body).toMatch(/--surface-bg:/u);
      expect(body).toMatch(/--surface-muted:/u);
      expect(body).toMatch(/--surface-link:/u);
    });
  }
});
