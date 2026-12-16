import { describe, expect, it } from 'vitest';

import { isPublicEntry } from '../src/lib/content-policy';

describe('isPublicEntry', () => {
  it('publishes an explicitly public, non-draft entry', () => {
    expect(isPublicEntry({ visibility: 'public', draft: false })).toBe(true);
  });

  it('does not publish a draft public entry', () => {
    expect(isPublicEntry({ visibility: 'public', draft: true })).toBe(false);
  });

  it('does not publish a private non-draft entry', () => {
    expect(isPublicEntry({ visibility: 'private', draft: false })).toBe(false);
  });

  it('does not publish an entry without explicit public visibility', () => {
    expect(isPublicEntry({ visibility: undefined, draft: false })).toBe(false);
  });

  it('does not publish an entry without an explicit non-draft state', () => {
    expect(isPublicEntry({ visibility: 'public', draft: undefined })).toBe(false);
  });
});
