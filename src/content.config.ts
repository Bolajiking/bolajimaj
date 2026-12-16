import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

import { FIELD_SLUGS } from './data/fields';

const shared = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  /*
   * Explicit editorial position, lowest first. An index ordered by date puts
   * the newest research above the company it belongs to, which reads as a
   * changelog rather than an argument. Sequence is an editorial decision, so
   * it is stated rather than derived.
   */
  order: z.number().int().nonnegative(),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  featured: z.boolean(),
  draft: z.boolean(),
  visibility: z.enum(['public', 'private']),
  tags: z.array(z.string()),
  externalUrl: z.url().optional(),
  canonicalUrl: z.url().optional(),
  related: z.array(z.string()),
  media: z.array(
    z.object({
      src: z.string().min(1),
      alt: z.string().min(1),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
  ),
});

const work = defineCollection({
  loader: glob({ base: './src/content/work', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    type: z.enum(['company', 'product', 'research', 'internal-systems', 'experience']),
    status: z.enum([
      'live',
      'early-access',
      'active',
      'in-development',
      'past',
      'project',
    ]),
    /* Which of the five fields the entry belongs to. Drives the work filter. */
    fields: z.array(z.enum(FIELD_SLUGS)).min(1),
    /* The role as one line, for index rows. `role` carries the detail. */
    headlineRole: z.string().min(1),
    /* One-line project definition, required by the work page contract. */
    definition: z.string().min(1),
    role: z.array(z.string().min(1)).min(1),
    period: z.string().min(1),
    organization: z.string().optional(),
    /* Short public facts. Rendered on the page, so no internal notes. */
    highlights: z.array(z.string()),
    publicLinks: z.array(
      z.object({
        label: z.string(),
        url: z.url(),
      }),
    ),
  }),
});

const writing = defineCollection({
  loader: glob({ base: './src/content/writing', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    type: z.literal('essay'),
    status: z.literal('published'),
    author: z.literal('Bolaji Majiyagbe'),
    publication: z.string().optional(),
    readingTime: z.string().min(1),
    preserveVerbatim: z.literal(true),
  }),
});

const theses = defineCollection({
  loader: glob({ base: './src/content/theses', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    type: z.literal('thesis'),
    status: z.enum(['living', 'established']),
    claim: z.string().min(1),
    originDate: z.coerce.date(),
  }),
});

const media = defineCollection({
  loader: glob({ base: './src/content/media', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    type: z.enum(['interview', 'production', 'talk', 'asset']),
    status: z.literal('published'),
  }),
});

export const collections = { work, writing, theses, media };
