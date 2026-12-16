import { describe, expect, it } from 'vitest';

import { withBase } from '../src/lib/paths';

describe('withBase', () => {
  it('keeps the root path at the root for a root base', () => {
    expect(withBase('/', '/')).toBe('/');
  });

  it('keeps a nested path unchanged for a root base', () => {
    expect(withBase('/work', '/')).toBe('/work');
  });

  it('prefixes a nested path with a deployment base', () => {
    expect(withBase('/work', '/bolajimaj/')).toBe('/bolajimaj/work');
  });

  it('normalizes a deployment base without a trailing slash', () => {
    expect(withBase('/work', '/bolajimaj')).toBe('/bolajimaj/work');
  });
});
