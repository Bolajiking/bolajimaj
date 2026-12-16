/**
 * The main routes, in order. There are no hidden pages: every entry here is a real public route,
 * and every public route reachable from the shell is listed here.
 */
export interface NavItem {
  readonly label: string;
  readonly href: string;
  /** Listed in the footer but left out of the header. */
  readonly footerOnly?: boolean;
}

export const navigation: readonly NavItem[] = [
  { label: 'Home', href: '/', footerOnly: true },
  { label: 'Work', href: '/work' },
  { label: 'Writing', href: '/writing' },
  { label: 'Theses', href: '/theses' },
  { label: 'About', href: '/about' },
] as const;

/**
 * Marks the current section. Both arguments must already carry the deployment
 * base, so this stays correct under `/` and under `/bolajimaj/`.
 *
 * `/work/chainfren` highlights `Work`; only an exact match highlights `Home`.
 */
export function isCurrentNavItem(itemHref: string, pathname: string): boolean {
  const normalize = (value: string) => value.replace(/\/+$/, '') || '/';
  const current = normalize(pathname);
  const target = normalize(itemHref);

  if (target === '/') return current === '/';
  return current === target || current.startsWith(`${target}/`);
}
