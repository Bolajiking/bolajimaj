import { describe, expect, it } from 'vitest';

import {
  articleSchema,
  creativeWorkSchema,
  personSchema,
} from '../src/lib/structured-data';

/**
 * Structured data is a public claim about who Bolaji is and what he made, so it
 * carries the same evidence discipline as page copy: only verified identity,
 * URLs, and roles. An essay is an Article; a thesis and a work entry are
 * CreativeWork. The reading layout renders whatever schema it is handed, so
 * these builders are the only place the type is decided.
 */

const origin = 'https://bolaji.wiki';

describe('personSchema', () => {
  it('describes a Person with verified identity only', () => {
    const schema = personSchema({ origin });

    expect(schema['@type']).toBe('Person');
    expect(schema.name).toBe('Bolaji Majiyagbe');
    expect(schema.url).toBe(`${origin}/`);
    expect(schema.sameAs).toContain('https://x.com/0xCntrl');
  });

  it('does not assert an employer, award, or job title beyond the approved disciplines', () => {
    const schema = personSchema({ origin });

    expect(schema).not.toHaveProperty('worksFor');
    expect(schema).not.toHaveProperty('award');
    expect(schema).not.toHaveProperty('alumniOf');
  });
});

describe('articleSchema', () => {
  it('returns Article for an essay', () => {
    const schema = articleSchema({
      origin,
      path: '/writing/we-tell-the-icarus-story-wrong',
      title: 'We Tell the Icarus Story Wrong',
      description: 'Reaching for the sun over staying in the middle.',
      datePublished: new Date('2026-01-04T00:00:00Z'),
    });

    expect(schema['@type']).toBe('Article');
    expect(schema.headline).toBe('We Tell the Icarus Story Wrong');
    expect(schema.url).toBe(`${origin}/writing/we-tell-the-icarus-story-wrong`);
    expect(schema.datePublished).toBe('2026-01-04');
    expect((schema.author as Record<string, unknown>)['@type']).toBe('Person');
  });

  it('omits dateModified when the entry was never updated', () => {
    const schema = articleSchema({
      origin,
      path: '/writing/x',
      title: 'X',
      description: 'X',
      datePublished: new Date('2026-01-04T00:00:00Z'),
    });

    expect(schema).not.toHaveProperty('dateModified');
  });
});

describe('creativeWorkSchema', () => {
  it('returns CreativeWork for a thesis', () => {
    const schema = creativeWorkSchema({
      origin,
      path: '/theses/staked-economy',
      title: 'The staked economy',
      description: 'Attention priced as commitment.',
      datePublished: new Date('2026-07-13T00:00:00Z'),
    });

    expect(schema['@type']).toBe('CreativeWork');
    expect(schema.name).toBe('The staked economy');
    expect(schema.url).toBe(`${origin}/theses/staked-economy`);
  });

  it('is never an Article', () => {
    const schema = creativeWorkSchema({
      origin,
      path: '/work/chainfren',
      title: 'Chainfren',
      description: 'Creator infrastructure company.',
      datePublished: new Date('2026-01-01T00:00:00Z'),
    });

    expect(schema['@type']).not.toBe('Article');
    expect(JSON.stringify(schema)).not.toContain('"Article"');
  });
});
