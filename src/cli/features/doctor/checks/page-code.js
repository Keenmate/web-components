/**
 * Code on example pages: hand-written code blocks that copy a live demo (they
 * drift — `<kmwc-demo>` shows the demo's own markup), and `data-language`
 * blocks the composer can't highlight.
 */
import { getStartTags, mapToDecodedHtml } from '../../../../helpers/html.js';
import { getLineNumber, mapToBlankedText } from '../../../../helpers/text.js';
import { getLanguageCodeBlocks } from '../../../../vite/page-composer.js';
import { CHECK_NAMES } from './findings.js';

/**
 * A hand-written code block that deliberately doesn't mirror a demo (an API reference,
 * a config shape): the attribute on the `<details>`, the `.code-block` div or the `<pre>`.
 */
export const SNIPPET_ATTRIBUTE = 'data-kmwc-snippet';
// A hand-written code block: a <details> (the "Show code" disclosure), a <div class="code-block">
// or the legacy <pre class="code-block">.
const CODE_CONTAINER_PATTERN = /<details\b[^>]*>[\s\S]*?<\/details>|<div\b[^>]*\bclass="[^"]*\bcode-block\b[^"]*"[^>]*>(?:(?!<\/div>)[\s\S])*?<pre\b[\s\S]*?<\/pre>|<pre\b[^>]*\bclass="[^"]*\bcode-block\b[^"]*"[^>]*>[\s\S]*?<\/pre>/gi;
const PRE_PATTERN = /<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi;
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
// Not live markup: comments, scripts, styles and templates are blanked before live tags are read.
const NON_LIVE_PATTERN = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<template\b[^>]*>[\s\S]*?<\/template>/gi;
// Tags that look alike on every page (head elements, the layout's own) — never evidence of a copy.
const IGNORED_SNIPPET_TAGS = new Set(['html', 'head', 'body', 'meta', 'link', 'script', 'style', 'template']);
const ELEMENT_ID_REFERENCE_PATTERN = /getElementById\(\s*['"`]([\w-]+)['"`]\s*\)|querySelector(?:All)?\(\s*['"`]#([\w-]+)['"`]\s*\)/g;
const MIN_SHARED_LINE_LENGTH = 16;
const MIN_SHARED_LINE_COUNT = 2;
// Fewer than STRONG_SHARED_LINE_COUNT shared lines count only when they are this share of the snippet (a long API listing shares a few option lines with any demo).
const STRONG_SHARED_LINE_COUNT = 3;
const MIN_SHARED_LINE_RATIO = 0.3;
const MIN_MATCHED_ATTRIBUTE_COUNT = 2;

/** A code line compared across snippet and page: no `//` comment, single quotes, collapsed whitespace, no trailing `;` / `,`. */
function mapToComparedLine(line) {
  return line
    .replace(/(^|\s)\/\/.*$/, '')
    .replace(/"/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[;,]$/, '');
}

function getComparedLines(text) {
  return text
    .split(/\r?\n/)
    .map(mapToComparedLine)
    .filter((line) => line.length >= MIN_SHARED_LINE_LENGTH && /[a-z]/i.test(line));
}

/**
 * Hand-written code blocks on an example page that copy one of the page's live demos —
 * the drift `<kmwc-demo>` makes impossible. A block is a `<pre>` inside a `<details>` or a
 * `<div class="code-block">` or `<pre class="code-block">` (outside comments; a `data-kmwc-snippet` block is skipped).
 * Its text is entity-decoded and compared with the page's live content (everything outside
 * comments and those blocks). It is a copy when ANY of:
 *   - a tag in it carries an `id` that a live element has, or the code reaches a live id
 *     through `getElementById('x')` / `querySelector('#x')` — it shows THAT demo;
 *   - a tag in it with ≥ 2 valued attributes (a bare `selected` is no evidence) matches a live tag of the same name carrying all of
 *     them (same values) — the demo's element with the id stripped;
 *   - ≥ 3 of its non-trivial lines (≥ 16 chars, compared without `//` comments, quote style,
 *     whitespace and a trailing `;` / `,`) also appear in the page's markup or scripts — or 2,
 *     when they are ≥ 30 % of the snippet (a long API listing shares an option line or two).
 * A generic reference snippet (`el.open();`, a data shape, an API listing) matches none of
 * these. Returns [{ line, reason }] — `line` is the block's 1-based line.
 */
export function getCopiedDemoSnippets(pageText) {
  const pageWithoutComments = pageText.replace(HTML_COMMENT_PATTERN, mapToBlankedText);
  const codeBlocks = [...pageWithoutComments.matchAll(CODE_CONTAINER_PATTERN)];
  if (!codeBlocks.length) return [];
  let livePage = pageWithoutComments;
  for (const block of codeBlocks) {
    livePage = livePage.slice(0, block.index) + block[0].replace(PRE_PATTERN, mapToBlankedText) + livePage.slice(block.index + block[0].length);
  }
  const liveTags = getStartTags(livePage.replace(NON_LIVE_PATTERN, mapToBlankedText));
  const liveIds = new Set(liveTags.map((tag) => tag.attributes.get('id')).filter(Boolean));
  const liveLines = new Set(getComparedLines(livePage));

  const copiedSnippets = [];
  for (const block of codeBlocks) {
    const containerStartTag = block[0].slice(0, block[0].indexOf('>') + 1);
    if (containerStartTag.includes(SNIPPET_ATTRIBUTE)) continue;
    const shownPres = [...block[0].matchAll(PRE_PATTERN)].filter(([, preAttributes]) => !preAttributes.includes(SNIPPET_ATTRIBUTE));
    if (!shownPres.length) continue;
    const codeText = mapToDecodedHtml(shownPres.map(([, , preBody]) => preBody.replace(/<\/?code\b[^>]*>/gi, '')).join('\n'));
    const reason = getCopyReason(codeText, { liveTags, liveIds, liveLines });
    if (reason) copiedSnippets.push({ line: getLineNumber(pageText, block.index), reason });
  }
  return copiedSnippets;
}

/** Why `codeText` copies the live page (see getCopiedDemoSnippets), or null. */
function getCopyReason(codeText, { liveTags, liveIds, liveLines }) {
  const snippetTags = getStartTags(codeText).filter((tag) => !IGNORED_SNIPPET_TAGS.has(tag.tagName));
  const copiedIdTag = snippetTags.find((tag) => liveIds.has(tag.attributes.get('id')));
  if (copiedIdTag) return `<${copiedIdTag.tagName} id="${copiedIdTag.attributes.get('id')}"> is live on the page`;
  for (const [, getByIdTarget, selectorTarget] of codeText.matchAll(ELEMENT_ID_REFERENCE_PATTERN)) {
    const targetId = getByIdTarget || selectorTarget;
    if (liveIds.has(targetId)) return `targets the live #${targetId}`;
  }
  const hasLiveTwin = (tag) =>
    liveTags.some((liveTag) => liveTag.tagName === tag.tagName && [...tag.attributes].every(([name, value]) => liveTag.attributes.has(name) && liveTag.attributes.get(name) === value));
  const copiedTag = snippetTags.find((tag) => [...tag.attributes.values()].filter(Boolean).length >= MIN_MATCHED_ATTRIBUTE_COUNT && hasLiveTwin(tag));
  if (copiedTag) return `<${copiedTag.tagName} ${[...copiedTag.attributes.keys()].join(' ')}> matches a live element`;
  const snippetLines = [...new Set(getComparedLines(codeText))];
  const sharedLines = snippetLines.filter((line) => liveLines.has(line));
  const isLineCopy =
    sharedLines.length >= STRONG_SHARED_LINE_COUNT || (sharedLines.length >= MIN_SHARED_LINE_COUNT && sharedLines.length / snippetLines.length >= MIN_SHARED_LINE_RATIO);
  return isLineCopy ? `${sharedLines.length} line(s) repeat the page's markup / scripts` : null;
}

/**
 * `.code-block[data-language]` blocks whose code holds markup — hand-made highlight spans,
 * a button, an unescaped `<` — which the page composer leaves unhighlighted (the composer's
 * own rule, getLanguageCodeBlocks). Returns [{ line, language }] — the block's 1-based line.
 */
export function getUnhighlightedCodeBlocks(pageText) {
  return getLanguageCodeBlocks(pageText)
    .filter((codeBlock) => !codeBlock.isPlainText)
    .map(({ index, language }) => ({ line: getLineNumber(pageText, index), language }));
}

/** Doctor step: hand-copied snippets of a live demo, and data-language blocks left unhighlighted. */
export function checkPageCode({ pages }, { addPass, addWarning }) {
  if (!pages.length) return;
  const copiedSnippetSources = pages.map(({ file, text }) => ({ file, copiedSnippets: getCopiedDemoSnippets(text) })).filter((source) => source.copiedSnippets.length);
  for (const { file, copiedSnippets } of copiedSnippetSources) {
    addWarning(
      CHECK_NAMES.pages,
      `${file} line(s) ${copiedSnippets.map(({ line }) => line).join(', ')}: ${copiedSnippets.length} hand-copied snippet(s) of a live demo (first: ${copiedSnippets[0].reason})`,
      `wrap the demo in <kmwc-demo> (devkit docs/examples.md › Fragment pages); a reference snippet that mirrors no demo on purpose: ${SNIPPET_ATTRIBUTE} on the block`
    );
  }
  if (!copiedSnippetSources.length) addPass(CHECK_NAMES.pages, 'no hand-copied snippets of a live demo');

  // data-language promises highlighting; markup in the code (old highlight spans, an unescaped <) silently loses it.
  const unhighlightedSources = pages.map(({ file, text }) => ({ file, unhighlightedBlocks: getUnhighlightedCodeBlocks(text) })).filter((source) => source.unhighlightedBlocks.length);
  for (const { file, unhighlightedBlocks } of unhighlightedSources) {
    addWarning(
      CHECK_NAMES.pages,
      `${file} line(s) ${unhighlightedBlocks.map(({ line }) => line).join(', ')}: ${unhighlightedBlocks.length} data-language code block(s) left unhighlighted — the code holds markup`,
      'the code must be plain escaped text: drop hand-made highlight spans and buttons, write < as &lt;'
    );
  }
  if (!unhighlightedSources.length) addPass(CHECK_NAMES.pages, 'every data-language code block can be highlighted');
}
