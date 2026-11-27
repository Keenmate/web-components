/**
 * Core's standard Keenmate search normalization — MIRRORS web-components-core
 * search/normalize.ts (behavior `normalized` only), what web-commandpalette
 * searches with: lowercase, diacritics stripped where they are diacritics, a
 * few letters with no decomposition folded by hand. Pure; see
 * scripts/spotlight-mirror.json.
 */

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
export function foldWithSourceMap(text) {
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
