import { describe, expect, it } from 'vitest';

import { resolveRelated, type RelatedCandidate } from '../src/lib/related';

/**
 * The `related` field is hand-written in content frontmatter, so it will drift:
 * a slug gets renamed, an entry is unpublished, an author repeats an id. The
 * resolver has to absorb all three silently rather than emitting a dead link or
 * — worse — surfacing an entry that is deliberately not public.
 */

const catalog: readonly RelatedCandidate[] = [
  {
    id: 'chainfren',
    collection: 'work',
    title: 'Chainfren',
    description: 'Creator infrastructure company.',
    visibility: 'public',
    draft: false,
  },
  {
    id: 'staked-economy',
    collection: 'theses',
    title: 'The staked economy',
    description: 'Attention priced as commitment.',
    visibility: 'public',
    draft: false,
  },
  {
    id: 'we-tell-the-icarus-story-wrong',
    collection: 'writing',
    title: 'We Tell the Icarus Story Wrong',
    description: 'Reaching for the sun over staying in the middle.',
    visibility: 'public',
    draft: false,
  },
  {
    id: 'unpublished-draft',
    collection: 'work',
    title: 'Unpublished draft',
    description: 'Not ready.',
    visibility: 'public',
    draft: true,
  },
  {
    id: 'private-entry',
    collection: 'work',
    title: 'Private entry',
    description: 'Internal only.',
    visibility: 'private',
    draft: false,
  },
];

describe('resolveRelated', () => {
  it('preserves the order the author wrote', () => {
    const resolved = resolveRelated(['staked-economy', 'chainfren'], catalog);
    expect(resolved.map((entry) => entry.id)).toEqual(['staked-economy', 'chainfren']);
  });

  it('drops ids that match no entry', () => {
    const resolved = resolveRelated(['chainfren', 'renamed-slug'], catalog);
    expect(resolved.map((entry) => entry.id)).toEqual(['chainfren']);
  });

  it('never surfaces a private entry', () => {
    expect(resolveRelated(['private-entry'], catalog)).toEqual([]);
  });

  it('never surfaces a draft entry', () => {
    expect(resolveRelated(['unpublished-draft'], catalog)).toEqual([]);
  });

  it('de-duplicates a repeated id', () => {
    const resolved = resolveRelated(['chainfren', 'chainfren'], catalog);
    expect(resolved).toHaveLength(1);
  });

  it('returns an empty list for empty input', () => {
    expect(resolveRelated([], catalog)).toEqual([]);
  });

  it('exposes the route for each resolved entry', () => {
    const [work] = resolveRelated(['chainfren'], catalog);
    expect(work.href).toBe('/work/chainfren');

    const [thesis] = resolveRelated(['staked-economy'], catalog);
    expect(thesis.href).toBe('/theses/staked-economy');

    const [essay] = resolveRelated(['we-tell-the-icarus-story-wrong'], catalog);
    expect(essay.href).toBe('/writing/we-tell-the-icarus-story-wrong');
  });

  it('omits itself when an entry lists its own id', () => {
    const resolved = resolveRelated(['chainfren', 'staked-economy'], catalog, {
      excludeId: 'chainfren',
    });
    expect(resolved.map((entry) => entry.id)).toEqual(['staked-economy']);
  });
});
