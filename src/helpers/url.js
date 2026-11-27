/**
 * Side layer: URL and path text helpers. Pure, no dependencies, browser-safe.
 */

const ABSOLUTE_URL_PATTERN = /^https?:\/\//;

/** `https://…` or `http://…` (a site path like `/social.png` is not). */
export function isAbsoluteUrl(url) {
  return ABSOLUTE_URL_PATTERN.test(url);
}

/** `https://a.dev/` → `https://a.dev` — ready to append `/<path>`. */
export function mapToUrlWithoutTrailingSlash(url) {
  return url.replace(/\/$/, '');
}

/** `/social.png` → `social.png` — a site path relative to the site root. */
export function mapToPathWithoutLeadingSlash(path) {
  return path.replace(/^\//, '');
}

/** `https://examples.a.dev/` → `examples.a.dev`. */
export function mapToHostText(url) {
  return mapToUrlWithoutTrailingSlash(url.replace(ABSOLUTE_URL_PATTERN, ''));
}

/** `C:\Git\x` → `C:/Git/x`: one separator in output, in globs and in Vite's `/@fs/` URLs. */
export function mapToPosixPath(path) {
  return path.replace(/\\/g, '/');
}
