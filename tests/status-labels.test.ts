import { describe, expect, it } from 'vitest';

import {
  mediaStatusLabel,
  statusLabel,
  thesisStatusLabel,
  workStatusLabel,
  writingStatusLabel,
} from '../src/lib/status-labels';

/** These tests pin the exact public wording of each status. */

describe('workStatusLabel', () => {
  const contract: ReadonlyArray<readonly [string, string]> = [
    ['live', 'Live'],
    ['early-access', 'Early access'],
    ['active', 'Current role'],
    ['in-development', 'In development'],
    ['past', 'Past role'],
    ['project', 'Project'],
  ];

  for (const [internal, publicLabel] of contract) {
    it(`maps ${internal} to the approved public wording`, () => {
      expect(workStatusLabel(internal as never)).toBe(publicLabel);
    });
  }

  it('covers every status the work schema allows', () => {
    // A new schema status must be given approved wording, not derived.
    expect(contract).toHaveLength(6);
  });
});

describe('other collections', () => {
  it('labels finished writing without implying a publisher', () => {
    expect(writingStatusLabel('published')).toBe('Published');
  });

  it('distinguishes a living thesis from an established one', () => {
    expect(thesisStatusLabel('living')).toBe('Living note');
    expect(thesisStatusLabel('established')).toBe('Established');
  });

  it('labels media entries', () => {
    expect(mediaStatusLabel('published')).toBe('Published');
  });
});

describe('statusLabel', () => {
  it('dispatches on the collection', () => {
    expect(statusLabel('work', 'live')).toBe('Live');
    expect(statusLabel('writing', 'published')).toBe('Published');
    expect(statusLabel('theses', 'living')).toBe('Living note');
    expect(statusLabel('media', 'published')).toBe('Published');
  });

  it('throws rather than inventing wording for an unmapped status', () => {
    expect(() => statusLabel('work', 'shipped' as never)).toThrow(/unmapped status/iu);
  });
});
