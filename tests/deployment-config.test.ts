import { describe, expect, it } from 'vitest';

import { DEFAULT_SITE, getDeploymentConfig } from '../config/deployment.mjs';

/**
 * The canonical production domain is bolaji.wiki. A custom domain never needs a
 * base path, so a base is applied only when a build asks for one explicitly —
 * never inferred from the CI provider.
 */

describe('getDeploymentConfig', () => {
  it('defaults to the confirmed production domain with no base', () => {
    expect(getDeploymentConfig({})).toEqual({ site: DEFAULT_SITE, base: undefined });
    expect(DEFAULT_SITE).toBe('https://bolaji.wiki');
  });

  it('treats an empty or whitespace SITE_URL as unset', () => {
    expect(getDeploymentConfig({ SITE_URL: '' }).site).toBe(DEFAULT_SITE);
    expect(getDeploymentConfig({ SITE_URL: '   ' }).site).toBe(DEFAULT_SITE);
  });

  it('accepts an overriding site', () => {
    expect(getDeploymentConfig({ SITE_URL: 'https://example.com' })).toEqual({
      site: 'https://example.com',
      base: undefined,
    });
  });

  it('trims a configured site', () => {
    expect(getDeploymentConfig({ SITE_URL: '  https://example.com  ' }).site).toBe(
      'https://example.com',
    );
  });

  /*
   * The previous version derived the base from a GITHUB_PAGES flag. Under a
   * custom domain that silently produced /bolajimaj/ links on an ordinary CI
   * build, so a base is now opt-in only.
   */
  it('never infers a base from the CI provider', () => {
    expect(getDeploymentConfig({ GITHUB_PAGES: 'true' }).base).toBeUndefined();
    expect(getDeploymentConfig({ CI: 'true', GITHUB_ACTIONS: 'true' }).base).toBeUndefined();
  });

  it('applies an explicitly requested base', () => {
    expect(getDeploymentConfig({ PAGES_BASE: '/bolajimaj' }).base).toBe('/bolajimaj');
  });

  it('normalizes a base without a leading slash', () => {
    expect(getDeploymentConfig({ PAGES_BASE: 'bolajimaj' }).base).toBe('/bolajimaj');
  });

  it('normalizes a base with a trailing slash', () => {
    expect(getDeploymentConfig({ PAGES_BASE: '/bolajimaj/' }).base).toBe('/bolajimaj');
  });

  it('treats a root base as no base', () => {
    expect(getDeploymentConfig({ PAGES_BASE: '/' }).base).toBeUndefined();
    expect(getDeploymentConfig({ PAGES_BASE: '  ' }).base).toBeUndefined();
  });

  it('allows a base alongside a custom site', () => {
    expect(getDeploymentConfig({ SITE_URL: 'https://example.com', PAGES_BASE: '/sub' })).toEqual({
      site: 'https://example.com',
      base: '/sub',
    });
  });
});
