/**
 * Resolves the hand-written `related` id list on a content entry into real,
 * publishable destinations.
 *
 * The field will drift — slugs get renamed, entries get unpublished, ids get
 * repeated. The resolver absorbs all of that rather than rendering a dead link,
 * and it applies the same publication filter as the routes themselves, so a
 * private or draft entry can never leak in through a neighbour's related list.
 *
 * Pure: no collection access, no base handling. Callers apply `withBase()` to
 * the returned `href`.
 */
import { isPublicEntry } from './content-policy';
import type { CollectionName } from './status-labels';

export interface RelatedCandidate {
  id: string;
  collection: CollectionName;
  title: string;
  description: string;
  visibility?: 'public' | 'private';
  draft?: boolean;
}

export interface RelatedEntry {
  id: string;
  collection: CollectionName;
  title: string;
  description: string;
  /** Route-relative path. Apply `withBase()` before rendering. */
  href: string;
}

export interface ResolveRelatedOptions {
  /** Id of the entry doing the asking, so it cannot list itself. */
  excludeId?: string;
  /** Hard cap on how many entries are rendered. */
  limit?: number;
}

const ROUTE_SEGMENT: Readonly<Record<CollectionName, string>> = {
  work: 'work',
  writing: 'writing',
  theses: 'theses',
  media: 'media',
};

export function relatedHref(collection: CollectionName, id: string): string {
  return `/${ROUTE_SEGMENT[collection]}/${id}`;
}

export function resolveRelated(
  ids: readonly string[],
  catalog: readonly RelatedCandidate[],
  options: ResolveRelatedOptions = {},
): RelatedEntry[] {
  const { excludeId, limit } = options;

  const byId = new Map<string, RelatedCandidate>();
  for (const candidate of catalog) {
    if (!byId.has(candidate.id)) byId.set(candidate.id, candidate);
  }

  const seen = new Set<string>();
  const resolved: RelatedEntry[] = [];

  for (const id of ids) {
    if (id === excludeId || seen.has(id)) continue;

    const candidate = byId.get(id);
    if (!candidate) continue;
    if (!isPublicEntry({ visibility: candidate.visibility, draft: candidate.draft })) continue;

    seen.add(id);
    resolved.push({
      id: candidate.id,
      collection: candidate.collection,
      title: candidate.title,
      description: candidate.description,
      href: relatedHref(candidate.collection, candidate.id),
    });

    if (limit !== undefined && resolved.length >= limit) break;
  }

  return resolved;
}
