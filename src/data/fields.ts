/**
 * The five fields Bolaji works across. Every work entry names at least one, and
 * the work filter is built from this list. The slug doubles as a shareable URL
 * fragment, so `/work#fintech` opens the archive on fintech work.
 */
export const FIELDS = [
  { slug: 'ai', label: 'AI' },
  { slug: 'fintech', label: 'Fintech' },
  { slug: 'streaming', label: 'Streaming' },
  { slug: 'web3', label: 'Web3' },
  { slug: 'creator-economy', label: 'Creator economy' },
] as const;

export type FieldSlug = (typeof FIELDS)[number]['slug'];

export const FIELD_SLUGS = FIELDS.map((field) => field.slug) as [FieldSlug, ...FieldSlug[]];

export function fieldLabels(slugs: readonly FieldSlug[]): string {
  return FIELDS.filter((field) => slugs.includes(field.slug))
    .map((field) => field.label)
    .join(', ');
}
