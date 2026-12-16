/**
 * Collection access with the publication filter applied once, in one place.
 *
 * Every route reads through these helpers. A route that called
 * `getCollection()` directly would be one `draft: true` away from publishing
 * something that was never meant to be public, so the filter is not left to
 * the caller to remember.
 */
import { getCollection, type CollectionEntry } from 'astro:content';

import { isPublicEntry } from './content-policy';
import type { RelatedCandidate } from './related';
import type { CollectionName } from './status-labels';

export type WorkEntry = CollectionEntry<'work'>;
export type WritingEntry = CollectionEntry<'writing'>;
export type ThesisEntry = CollectionEntry<'theses'>;
export type MediaEntry = CollectionEntry<'media'>;

export type AnyEntry = WorkEntry | WritingEntry | ThesisEntry | MediaEntry;

async function publicEntries<T extends CollectionName>(collection: T) {
  const entries = await getCollection(collection, ({ data }) =>
    isPublicEntry({ visibility: data.visibility, draft: data.draft }),
  );
  return entries;
}

/**
 * Featured entries first, then the author's explicit `order`, then newest
 * first, then id for stability. Date is a tiebreaker rather than the primary
 * key: sequence in an editorial index is a decision, not a consequence of when
 * something happened.
 */
function editorialOrder(a: AnyEntry, b: AnyEntry): number {
  if (a.data.featured !== b.data.featured) return a.data.featured ? -1 : 1;
  if (a.data.order !== b.data.order) return a.data.order - b.data.order;
  const byDate = b.data.date.getTime() - a.data.date.getTime();
  if (byDate !== 0) return byDate;
  return a.id.localeCompare(b.id);
}

export async function getPublicWork(): Promise<WorkEntry[]> {
  return (await publicEntries('work')).sort(editorialOrder);
}

export async function getPublicWriting(): Promise<WritingEntry[]> {
  return (await publicEntries('writing')).sort(editorialOrder);
}

export async function getPublicTheses(): Promise<ThesisEntry[]> {
  return (await publicEntries('theses')).sort(editorialOrder);
}

export async function getPublicMedia(): Promise<MediaEntry[]> {
  return (await publicEntries('media')).sort(editorialOrder);
}

/**
 * Every public entry across every collection, shaped for the related-content
 * resolver. Built from the same filtered readers above, so an entry that cannot
 * generate a route cannot appear in a related list either.
 */
export async function getRelatedCatalog(): Promise<RelatedCandidate[]> {
  const [work, writing, theses, media] = await Promise.all([
    getPublicWork(),
    getPublicWriting(),
    getPublicTheses(),
    getPublicMedia(),
  ]);

  const toCandidate = (
    entry: AnyEntry,
    collection: CollectionName,
  ): RelatedCandidate => ({
    id: entry.id,
    collection,
    title: entry.data.title,
    description: entry.data.description,
    visibility: entry.data.visibility,
    draft: entry.data.draft,
  });

  return [
    ...work.map((entry) => toCandidate(entry, 'work')),
    ...writing.map((entry) => toCandidate(entry, 'writing')),
    ...theses.map((entry) => toCandidate(entry, 'theses')),
    ...media.map((entry) => toCandidate(entry, 'media')),
  ];
}
