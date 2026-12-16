/**
 * Status value to public wording. An unmapped status throws, so a new one always
 * needs deliberate wording.
 */

export type WorkStatus =
  | 'live'
  | 'early-access'
  | 'active'
  | 'in-development'
  | 'past'
  | 'project';

export type WritingStatus = 'published';
export type ThesisStatus = 'living' | 'established';
export type MediaStatus = 'published';

export type CollectionName = 'work' | 'writing' | 'theses' | 'media';

const WORK_LABELS: Readonly<Record<WorkStatus, string>> = {
  live: 'Live',
  'early-access': 'Early access',
  active: 'Current role',
  'in-development': 'In development',
  past: 'Past role',
  project: 'Project',
};

const WRITING_LABELS: Readonly<Record<WritingStatus, string>> = {
  published: 'Published',
};

const THESIS_LABELS: Readonly<Record<ThesisStatus, string>> = {
  living: 'Living note',
  established: 'Established',
};

const MEDIA_LABELS: Readonly<Record<MediaStatus, string>> = {
  published: 'Published',
};

function lookup(
  collection: CollectionName,
  labels: Readonly<Record<string, string>>,
  status: string,
): string {
  const label = labels[status];
  if (label === undefined) {
    throw new Error(`Unmapped status "${status}" for collection "${collection}"`);
  }
  return label;
}

export function workStatusLabel(status: WorkStatus): string {
  return lookup('work', WORK_LABELS, status);
}

export function writingStatusLabel(status: WritingStatus): string {
  return lookup('writing', WRITING_LABELS, status);
}

export function thesisStatusLabel(status: ThesisStatus): string {
  return lookup('theses', THESIS_LABELS, status);
}

export function mediaStatusLabel(status: MediaStatus): string {
  return lookup('media', MEDIA_LABELS, status);
}

export function statusLabel(collection: CollectionName, status: string): string {
  switch (collection) {
    case 'work':
      return lookup('work', WORK_LABELS, status);
    case 'writing':
      return lookup('writing', WRITING_LABELS, status);
    case 'theses':
      return lookup('theses', THESIS_LABELS, status);
    case 'media':
      return lookup('media', MEDIA_LABELS, status);
  }
}

/**
 * Short editorial type labels used in index rows. These describe the kind of
 * entry, not its progress.
 */
const TYPE_LABELS: Readonly<Record<string, string>> = {
  company: 'Company',
  product: 'Product',
  research: 'Research',
  'internal-systems': 'AI system',
  experience: 'Experience',
  essay: 'Essay',
  thesis: 'Thesis',
  interview: 'Interview',
  production: 'Production',
  talk: 'Talk',
  asset: 'Asset',
};

export function typeLabel(type: string): string {
  const label = TYPE_LABELS[type];
  if (label === undefined) throw new Error(`Unmapped entry type "${type}"`);
  return label;
}
