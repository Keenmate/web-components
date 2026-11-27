/**
 * Chapter search for the spotlight. MIRRORS web-commandpalette — see
 * scripts/spotlight-mirror.json for the files and the commit it is aligned to;
 * `npm run check:spotlight-mirror` lists what changed there since. A block
 * marked `mirrors …` keeps the wcp structure line for line (devkit naming): fix
 * a bug in one, port it to the other.
 *
 * Matching is wcp's — core's standard Keenmate search at its defaults
 * (`search-behavior="normalized"`, `search-match="contains"`): the whole query,
 * case- and accent-insensitive (`ces` finds `Český`), as a substring of any
 * field — here the section code and the heading text. On top (spotlight only):
 * a query that is a section code finds it without the zero padding (`th7` →
 * TH07), and the order is exact code, then codes starting with the query, then
 * the rest — each in index order. Pure, so it is unit-tested.
 */
import { mapToCodeKey } from './sections.js';

const RANK_EXACT_CODE = 0;
const RANK_CODE_PREFIX = 1;
const RANK_TEXT = 2;

// ── standard search normalization ────────────────────────────────────────────
// mirrors web-components-core search/normalize.ts (behavior `normalized` only)

/** Letters with no Unicode decomposition, folded by hand. */
const FOLD_EXTRA = {
  'ł': 'l', 'ø': 'o', 'đ': 'd', 'ð': 'd', 'ħ': 'h', 'ı': 'i', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ς': 'σ',
  'ŧ': 't', 'þ': 'th', 'ĳ': 'ij', 'ŀ': 'l',
};
const FOLD_EXTRA_PATTERN = /[łøđðħıßæœςŧþĳŀ]/g;
/** Scripts whose combining marks are diacritics (`č` ~ `c`); elsewhere a mark is part of the letter and stays. */
const DIACRITIC_BASE_PATTERN = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;
const MARK_PATTERN = /\p{M}/u;
const ASCII_PATTERN = /^[\x00-\x7f]*$/;

/** Fold one code point; `isAfterDiacriticBase` = the last base character was Latin / Greek / Cyrillic. */
// mirrors web-components-core search/normalize.ts foldCodePoint()
function foldCodePoint(character, isAfterDiacriticBase) {
  const extra = FOLD_EXTRA[character.toLowerCase()];
  if (extra !== undefined) return [extra, true];
  let folded = '';
  let isBase = isAfterDiacriticBase;
  for (const part of character.normalize('NFKD')) {
    if (MARK_PATTERN.test(part)) {
      if (!isBase) folded += part;
      continue;
    }
    isBase = DIACRITIC_BASE_PATTERN.test(part);
    folded += part;
  }
  return [folded.toLowerCase().replace(FOLD_EXTRA_PATTERN, (letter) => FOLD_EXTRA[letter] ?? letter), isBase];
}

/** Fold NFC `text`, recording each folded unit's source `[start, end)` — highlighting maps matches back with it. */
// mirrors web-components-core search/normalize.ts foldWithSourceMap()
function foldWithSourceMap(text) {
  let folded = '';
  const starts = [];
  const ends = [];
  let isAfterDiacriticBase = false;
  for (let index = 0; index < text.length; ) {
    const code = text.charCodeAt(index);
    if (code < 0x80) {
      folded += text[index].toLowerCase();
      starts.push(index);
      ends.push(index + 1);
      isAfterDiacriticBase = (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
      index += 1;
      continue;
    }
    const character = String.fromCodePoint(text.codePointAt(index));
    const [foldedCharacter, isBase] = foldCodePoint(character, isAfterDiacriticBase);
    isAfterDiacriticBase = isBase;
    for (let unit = 0; unit < foldedCharacter.length; unit++) {
      starts.push(index);
      ends.push(index + character.length);
    }
    folded += foldedCharacter;
    index += character.length;
  }
  return { folded, starts, ends };
}

/** Lowercase, diacritics stripped: `Český` → `cesky`, `Łódź` → `lodz`. */
// mirrors web-components-core search/normalize.ts normalizeSearchText()
export function mapToNormalizedText(value) {
  const text = value == null ? '' : String(value);
  if (ASCII_PATTERN.test(text)) return text.toLowerCase();
  return foldWithSourceMap(text.normalize('NFC')).folded;
}

// mirrors web-components-core dom/escape-html.ts escapeHtml() (what wcp calls)
export function mapToEscapedHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Substring match of `needle` against any of `fields`. Empty needle matches all. */
// mirrors web-commandpalette src/helpers/filter.ts matchesAny()
export function checkMatchesAny(fields, needle) {
  const query = mapToNormalizedText(needle).trim();
  if (!query) return true;
  return fields.some((field) => mapToNormalizedText(field).includes(query));
}

/** The fields a chapter is searched by (wcp: commandFields()). */
export function getChapterFields(chapter) {
  return [chapter.code, chapter.title];
}

/**
 * @param {Array<{ code: string | null, title: string }>} chapters
 * @param {string} query
 * @returns the matching chapters, best first (all of them for an empty query)
 */
export function searchChapters(chapters, query) {
  const needle = mapToNormalizedText(query).trim();
  if (!needle) return chapters.slice();
  const queryCodeKey = mapToCodeKey(needle);

  const rankedChapters = [];
  chapters.forEach((chapter, chapterIndex) => {
    const code = mapToNormalizedText(chapter.code);
    const isExactCode = code !== '' && mapToCodeKey(code) === queryCodeKey;
    if (!isExactCode && !checkMatchesAny(getChapterFields(chapter), needle)) return;
    const rank = isExactCode ? RANK_EXACT_CODE : code.startsWith(needle) ? RANK_CODE_PREFIX : RANK_TEXT;
    rankedChapters.push({ chapter, rank, chapterIndex });
  });

  return rankedChapters
    .sort((first, second) => first.rank - second.rank || first.chapterIndex - second.chapterIndex)
    .map((rankedChapter) => rankedChapter.chapter);
}

/**
 * Escape `text`, wrapping the matches of `needle` in `<mark>` — under the same normalization as
 * the search (`ces` marks `Čes` in `Český`).
 */
// mirrors web-commandpalette src/render.ts highlight() (core search/highlight.ts findHighlightRanges() + wrapRanges())
export function renderHighlightedText(text, needle) {
  const query = mapToNormalizedText(needle).trim();
  if (!query || !text) return mapToEscapedHtml(text);
  const sourceText = String(text).normalize('NFC');
  const { folded, starts, ends } = foldWithSourceMap(sourceText);
  const ranges = [];
  for (let matchIndex = folded.indexOf(query); matchIndex !== -1; matchIndex = folded.indexOf(query, matchIndex + query.length)) {
    const matchEnd = matchIndex + query.length;
    // Extend over following characters that folded to nothing (combining marks).
    const nextStart = matchEnd < folded.length ? starts[matchEnd] : sourceText.length;
    const range = [starts[matchIndex], Math.max(ends[matchEnd - 1], nextStart)];
    // Two matches inside one multi-letter fold (`ß` → `ss`) map onto the same source letter: merge them.
    const previousRange = ranges[ranges.length - 1];
    if (previousRange && range[0] < previousRange[1]) previousRange[1] = Math.max(previousRange[1], range[1]);
    else ranges.push(range);
  }
  let html = '';
  let index = 0;
  for (const [rangeStart, rangeEnd] of ranges) {
    html += mapToEscapedHtml(sourceText.slice(index, rangeStart)) + '<mark>' + mapToEscapedHtml(sourceText.slice(rangeStart, rangeEnd)) + '</mark>';
    index = rangeEnd;
  }
  return html + mapToEscapedHtml(sourceText.slice(index));
}
