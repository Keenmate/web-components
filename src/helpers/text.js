/**
 * Side layer: plain-text helpers — case mapping, dedent, line endings, line
 * numbers, marked blocks. Pure, no dependencies, browser-safe.
 */

/** `web-multiselect` → `Web Multiselect`. */
export function mapToTitleCase(id) {
  return id
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

/** `web-multiselect` → `WebMultiselect`. */
export function mapToPascalCase(id) {
  return mapToTitleCase(id).replace(/\s+/g, '');
}

/** `body-class` → `bodyClass`. */
export function mapToCamelCase(kebabName) {
  return kebabName.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

/** Strip the common leading indentation and surrounding blank lines. */
export function mapToDedentedText(text) {
  const lines = text.replace(/\t/g, '    ').split(/\r?\n/);
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indentation = Math.min(...lines.filter((line) => line.trim()).map((line) => line.match(/^ */)[0].length));
  return lines.map((line) => line.slice(Number.isFinite(indentation) ? indentation : 0)).join('\n');
}

/** CRLF → LF, so a Windows checkout doesn't read as a change. `null` stays `null`. */
export function mapToLfLineEndings(text) {
  return text == null ? text : text.replace(/\r\n/g, '\n');
}

/** Every character but newlines turned into a space — a range blanked out keeps its line numbers and offsets. */
export function mapToBlankedText(text) {
  return text.replace(/[^\n]/g, ' ');
}

/** The 1-based line of `index` in `text`. */
export function getLineNumber(text, index) {
  return text.slice(0, index).split('\n').length;
}

/** Distinct values, sorted (code-unit order, like `Array#sort` on strings — numbers compare as numbers). */
export function getUniqueSorted(values) {
  return [...new Set(values)].sort((left, right) => (left > right ? 1 : left < right ? -1 : 0));
}

/** `a.b*c` → `a\.b\*c`: literal text inside a `new RegExp(…)`. */
export function mapToRegExpSource(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace what sits between `startMarker` and `endMarker` (the markers stay) — the
 * generated regions in a hand-written file (README catalogue, CLAUDE.md block).
 * null when the markers are missing or out of order.
 */
export function replaceMarkedBlock(text, { startMarker, endMarker, blockText }) {
  const startIndex = text.indexOf(startMarker);
  const endIndex = text.indexOf(endMarker);
  if (startIndex === -1 || endIndex < startIndex) return null;
  return text.slice(0, startIndex + startMarker.length) + blockText + text.slice(endIndex);
}
