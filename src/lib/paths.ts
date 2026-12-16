export function withBase(path: string, base = import.meta.env.BASE_URL): string {
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return cleanPath.length === 0 ? cleanBase : `${cleanBase}${cleanPath}`;
}
