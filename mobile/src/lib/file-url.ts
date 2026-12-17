/**
 * Address of a file the server names by path, such as "/uploads/assignments/x.pdf".
 * Files are served next to the API, not under /api. The app that opens the link
 * cannot send an Authorization header, so uploads carry the token in the address.
 * Links to other sites are returned unchanged and never receive the token.
 */
export function resolveFileUrl(path: unknown, apiBase: string, token: string | null): string | null {
  const value = String(path ?? '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  const origin = apiBase.replace(/\/api\/?$/, '');
  const url = `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
  if (!token || !value.startsWith('/uploads/')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}

/** File name to show for a path or link. */
export function fileNameOf(path: unknown): string {
  const name = String(path ?? '').split(/[?#]/)[0].split('/').pop() || '';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
