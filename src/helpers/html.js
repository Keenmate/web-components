/**
 * Side layer: HTML text helpers — escape, decode, plain text. Pure, no
 * dependencies, browser-safe: the Vite plugin, the CLI and the examples kit
 * all use this one copy (four escapers and three entity decoders had drifted
 * apart; one of them left `&mdash;` in link previews).
 */

const ESCAPED_CHARACTERS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ESCAPED_CHARACTER_PATTERN = /[&<>"']/g;

/**
 * Named entities decoded to text. Not all of HTML's ~2000: the markup ones and the
 * typography example pages write. An unknown name stays as written.
 */
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad',
  ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200c', zwj: '\u200d',
  mdash: '—', ndash: '–', minus: '−', hellip: '…', middot: '·', bull: '•',
  lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›',
  larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔', lArr: '⇐', rArr: '⇒', hArr: '⇔', crarr: '↵',
  copy: '©', reg: '®', trade: '™', deg: '°', plusmn: '±', times: '×', divide: '÷', micro: 'µ', para: '¶', sect: '§',
  cent: '¢', pound: '£', euro: '€', yen: '¥', check: '✓', cross: '✗', star: '☆', hearts: '♥', le: '≤', ge: '≥', ne: '≠', asymp: '≈', infin: '∞',
};
const ENTITY_PATTERN = /&(?:#(\d+)|#[xX]([\da-fA-F]+)|([a-zA-Z][a-zA-Z\d]*));/g;
const MAX_CODE_POINT = 0x10ffff;
const TAG_PATTERN = /<[^>]*>/g;

/** `<a href="x">` → `&lt;a href=&quot;x&quot;&gt;` — text and attribute values alike. */
// mirrors web-components-core dom/escape-html.ts escapeHtml() (what web-commandpalette calls)
export function mapToEscapedHtml(value) {
  return String(value ?? '').replace(ESCAPED_CHARACTER_PATTERN, (character) => ESCAPED_CHARACTERS[character]);
}

/** `&lt;b&gt; &mdash; &#x41;` → `<b> — A`. Numeric references decode in full; an unknown or invalid one stays as written. */
export function mapToDecodedHtml(html) {
  return String(html ?? '').replace(ENTITY_PATTERN, (entity, decimal, hexadecimal, name) => {
    if (name !== undefined) return NAMED_ENTITIES[name] ?? NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    const codePoint = decimal !== undefined ? Number(decimal) : parseInt(hexadecimal, 16);
    return codePoint <= MAX_CODE_POINT ? String.fromCodePoint(codePoint) : entity;
  });
}

/** The text of an HTML snippet (a title, a heading): tags stripped, entities decoded, whitespace collapsed. */
export function mapToPlainText(html) {
  return mapToDecodedHtml(String(html ?? '').replace(TAG_PATTERN, '')).replace(/\s+/g, ' ').trim();
}

// A start tag: its name, then attributes whose quoted values may hold `>`.
const START_TAG_PATTERN = /<([a-zA-Z][\w-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/?>/g;
const TAG_ATTRIBUTE_PATTERN = /([^\s=>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;

/** ` href="x" HIDDEN` → Map { 'href' → 'x', 'hidden' → '' } — names lower-cased, a bare attribute is ''. Values stay as written (not decoded). */
export function getTagAttributes(attributeText) {
  return new Map([...attributeText.matchAll(TAG_ATTRIBUTE_PATTERN)].map((match) => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '']));
}

/** Start tags in `html` → [{ tagName, attributes }] (`attributes` as getTagAttributes returns them). */
export function getStartTags(html) {
  return [...html.matchAll(START_TAG_PATTERN)].map(([, tagName, attributeText]) => ({ tagName: tagName.toLowerCase(), attributes: getTagAttributes(attributeText) }));
}
