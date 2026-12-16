/**
 * JSON-LD builders.
 *
 * Structured data is a public claim, so it carries the same evidence discipline
 * as page copy: verified identity, verified URLs, and nothing beyond the
 * disciplines on the site. No employer, no award, no job title the site does
 * not substantiate.
 *
 * The reading layout renders exactly the schema object it is handed. Deciding
 * the type happens here and only here: essays are `Article`, theses and work
 * entries are `CreativeWork`.
 */
import { site } from '../data/site';

export type JsonLd = Record<string, unknown>;

export interface SchemaContext {
  /** Absolute origin, e.g. `https://bolaji.wiki`. */
  origin: string;
}

export interface EntrySchemaInput extends SchemaContext {
  /** Route-relative path including any base, e.g. `/writing/icarus`. */
  path: string;
  title: string;
  description: string;
  datePublished: Date;
  dateModified?: Date;
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function absolute(origin: string, path: string): string {
  return new URL(path, origin.endsWith('/') ? origin : `${origin}/`).href;
}

export function personSchema({ origin }: SchemaContext): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    alternateName: site.secondaryName,
    url: absolute(origin, '/'),
    description: site.description,
    knowsAbout: [
      'Artificial intelligence',
      'Fintech',
      'Streaming',
      'Web3 infrastructure',
      'Creator economy',
    ],
    sameAs: [site.xUrl, site.linkedinUrl, site.githubUrl],
  };
}

function entrySchema(type: 'Article' | 'CreativeWork', input: EntrySchemaInput): JsonLd {
  const { origin, path, title, description, datePublished, dateModified } = input;
  const url = absolute(origin, path);

  const schema: JsonLd = {
    '@context': 'https://schema.org',
    '@type': type,
    url,
    mainEntityOfPage: url,
    description,
    inLanguage: 'en',
    author: {
      '@type': 'Person',
      name: site.name,
      url: absolute(origin, '/'),
    },
    datePublished: isoDate(datePublished),
  };

  if (type === 'Article') schema.headline = title;
  else schema.name = title;

  if (dateModified) schema.dateModified = isoDate(dateModified);

  return schema;
}

export function articleSchema(input: EntrySchemaInput): JsonLd {
  return entrySchema('Article', input);
}

export function creativeWorkSchema(input: EntrySchemaInput): JsonLd {
  return entrySchema('CreativeWork', input);
}
