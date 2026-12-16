/**
 * Deployment target.
 *
 * The canonical production domain is bolaji.wiki, confirmed 2026-07-23. A
 * custom domain never needs a base path, so there is no automatic one: a build
 * that wants a repository-Pages base must ask for it explicitly through
 * `PAGES_BASE`. Deriving a base from a "are we on GitHub?" flag is how a
 * custom-domain build silently starts emitting `/bolajimaj/` links.
 *
 * Base support remains because every internal link goes through `withBase()`
 * and the built-link crawler has to be able to verify both URL shapes.
 */
export const DEFAULT_SITE = 'https://bolaji.wiki';

export function getDeploymentConfig(env = process.env) {
  const configuredSite = env.SITE_URL?.trim();
  const configuredBase = env.PAGES_BASE?.trim();

  const site = configuredSite || DEFAULT_SITE;

  if (!configuredBase) return { site, base: undefined };

  // Normalize to a leading slash and no trailing slash — what Astro expects,
  // and what the link crawler compares against.
  const withLeadingSlash = configuredBase.startsWith('/') ? configuredBase : `/${configuredBase}`;
  const normalized = withLeadingSlash.replace(/\/+$/u, '');

  return { site, base: normalized === '' ? undefined : normalized };
}
