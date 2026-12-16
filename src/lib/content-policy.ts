export interface PublicationState {
  visibility?: 'public' | 'private';
  draft?: boolean;
}

export function isPublicEntry(entry: PublicationState): boolean {
  return entry.visibility === 'public' && entry.draft === false;
}
