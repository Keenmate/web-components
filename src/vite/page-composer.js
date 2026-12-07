/**
 * Page composition for example pages — the "one copy of every repeated line"
 * half of the examples kit. Runs inside the kmwc Vite plugin (dev and build),
 * before the kit is injected:
 *
 *   1. <kmwc-include src="partials/x.html" any-param="…">inner</kmwc-include>
 *      → the partial, with {{anyParam}} / {{content}} substituted. Nested
 *      includes are fine; cycles are an error.
 *   2. <kmwc-demo>…markup…</kmwc-demo>
 *      → the live markup AND a code block of that exact markup, so a snippet
 *      can never drift from its demo. <script data-kmwc-show> inside a demo is
 *      executed and shown too.
 *   3. A page without <html> is a FRAGMENT: it gets the devkit layout (head,
 *      header with back link / title / subtitle, container, component entry
 *      script), driven by <meta name="kmwc:…"> tags:
 *        kmwc:title       page title (h1 + <title>)          — required
 *        kmwc:subtitle    header subtitle
 *        kmwc:description link-preview text; default: the subtitle, else kmwc.tagline
 *        kmwc:layout      page (default) | bare (no header / container — e.g. the index)
 *        kmwc:entry       component entry script; default /<library.entry>, "none" to skip
 *        kmwc:body-class  classes for <body> (e.g. dark-output)
 *      <link> and <style> elements anywhere in a fragment move into <head>
 *      (not those inside a <script> — there they are strings, e.g. shadow-DOM styles).
 *   4. Every page gets link-preview tags (description, Open Graph, Twitter card,
 *      canonical link) so a pasted link shows a card, not a bare title. A full
 *      document that already has og:title keeps its own.
 *   Full documents (<html …>) are otherwise left as they are — pages migrate one at a time.
 *
 * Pure string work on purpose: unit-testable, no HTML parser dependency. The
 * tag shapes are deliberately strict (no nesting of a tag inside itself).
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEVKIT_ROOT } from '../devkit-root.js';
import { renderTemplate } from '../helpers/template.js';
import { getTagAttributes, mapToDecodedHtml, mapToEscapedHtml, mapToPlainText } from '../helpers/html.js';
import { mapToCamelCase, mapToDedentedText } from '../helpers/text.js';
import { isAbsoluteUrl, mapToPathWithoutLeadingSlash, mapToUrlWithoutTrailingSlash } from '../helpers/url.js';
import { DEFAULT_INDEX_HREF, DEMO_CLASSES, DEMO_CODE_TAB_LABELS, DEMO_CODE_TOGGLE_LABELS, DEMO_CONTROL_CLASS_NAMES } from '../examples/constants.js';

const LAYOUT_TEMPLATE_PATH = join(DEVKIT_ROOT, 'templates', 'examples-layout.html');
const MAX_INCLUDE_DEPTH = 10;
const DEFAULT_LAYOUT = 'page';
const LAYOUTS = ['page', 'bare'];

const INCLUDE_PATTERN = /<kmwc-include\b([^>]*?)(?:\/>|>([\s\S]*?)<\/kmwc-include>)/g;
// A whole comment (no groups), or a whole demo whose body may hold comments — a
// `</kmwc-demo>` inside such a comment doesn't close the demo.
const COMMENT_OR_DEMO_PATTERN = /<!--[\s\S]*?-->|<kmwc-demo\b([^>]*)>((?:<!--[\s\S]*?-->|(?!<\/kmwc-demo>)[\s\S])*?)<\/kmwc-demo>/g;
const SHOWN_SCRIPT_PATTERN = /<script\b([^>]*\bdata-kmwc-show\b[^>]*)>([\s\S]*?)<\/script>/g;
// A comment, or a start / end tag (quoted attribute values may hold `>`): group 1 the `/` of an end tag, 2 the name.
const MARKUP_TOKEN_PATTERN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
const VOID_ELEMENT_NAMES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const CLASS_ATTRIBUTE_PATTERN = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const PAGE_META_PATTERN = /<meta\s+name="kmwc:([a-z-]+)"\s+content="([^"]*)"\s*\/?>\s*/g;
// A <style> element, or ANY start tag (quoted attribute values may hold `>` and `<link>`):
// matching whole tags left to right means the text `<link>` inside a tooltip's title=""
// is consumed with its tag and never read as an element. Only <style> and <link> move.
const HEAD_ELEMENT_PATTERN = /<style(?=[\s>])(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>\s*|<([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*>\s*/g;
const HEAD_ELEMENT_TAGS = ['style', 'link'];

// A hand-written `<div class="code-block" …>…</div>`: group 1 the div's attributes, 2 its content.
const CODE_BLOCK_PATTERN = /<div\b([^>]*\bclass="[^"]*\bcode-block\b[^"]*"[^>]*)>([\s\S]*?)<\/div>/gi;
// A code block's content: the code in <pre>, <code>, both or neither — 1 the opening tags, 2 the code, 3 the closing tags.
const CODE_BLOCK_CONTENT_PATTERN = /^(\s*(?:<pre\b[^>]*>)?\s*(?:<code\b[^>]*>)?)([\s\S]*?)((?:<\/code>)?\s*(?:<\/pre>)?\s*)$/i;

const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const TITLE_PATTERN = /<title>([\s\S]*?)<\/title>/i;
const DESCRIPTION_META_PATTERN = /<meta\s+name="description"\s+content="([^"]*)"/i;
const OPEN_GRAPH_TITLE_PATTERN = /<meta\s+property="og:title"/i;
const INDEX_PAGE_PATH = `/${DEFAULT_INDEX_HREF}`;
// Comments plus whole <script> elements: a <style> / <link> inside a script is a string
// (shadow-DOM styles, an SVG's own <style>), never a page element to move into <head>.
const COMMENT_OR_SCRIPT_PATTERN = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi;
// A full document STARTS with a doctype or <html> (after a BOM, whitespace, comments). Matching
// `<html>` anywhere would misread a fragment whose script or code sample mentions it.
const DOCUMENT_START_PATTERN = /^\ufeff?(?:\s|<!--[\s\S]*?-->)*<(?:!doctype\b|html[\s>])/i;

/**
 * Apply `mapper` to the text OUTSIDE HTML comments only, so a usage example in
 * a comment (`<!-- <kmwc-include src="…"> -->`) is never expanded.
 */
function mapOutsideComments(html, mapper, skippedPattern = HTML_COMMENT_PATTERN) {
  let mappedHtml = '';
  let lastIndex = 0;
  for (const skipped of html.matchAll(skippedPattern)) {
    mappedHtml += mapper(html.slice(lastIndex, skipped.index)) + skipped[0];
    lastIndex = skipped.index + skipped[0].length;
  }
  return mappedHtml + mapper(html.slice(lastIndex));
}

// The real tag only — `<head[^>]*>` also matches `<header>`.
const HEAD_TAG_PATTERN = /<head(?=[\s>])[^>]*>/i;
const BODY_END_TAG_PATTERN = /<\/body>/gi;

/**
 * Insert `headHtml` right after the page's <head> tag (prepend when there is none).
 * The first <head> outside comments is the real one: the text "<head>" in a tooltip
 * or a script comment comes later, and a snippet landing there breaks the page
 * (an HTML comment inside a module script throws).
 */
export function insertIntoHead(html, headHtml) {
  let isInserted = false;
  const insertedHtml = mapOutsideComments(html, (text) => {
    if (isInserted || !HEAD_TAG_PATTERN.test(text)) return text;
    isInserted = true;
    return text.replace(HEAD_TAG_PATTERN, (headTag) => `${headTag}\n${headHtml}`);
  });
  return isInserted ? insertedHtml : headHtml + html;
}

/**
 * Insert `bodyHtml` before the LAST </body> (append when there is none): an
 * earlier one is text — e.g. a comment inside an inline script.
 */
export function insertBeforeBodyEnd(html, bodyHtml) {
  // Matched in the original: html.toLowerCase() may be longer ('İ' → 'i̇'), shifting every index.
  const bodyEndIndex = [...html.matchAll(BODY_END_TAG_PATTERN)].at(-1)?.index ?? -1;
  return bodyEndIndex < 0 ? html + bodyHtml : html.slice(0, bodyEndIndex) + bodyHtml + html.slice(bodyEndIndex);
}

/** `preview-class="x" code` → { previewClass: 'x', code: '' } */
function getAttributes(attributeText) {
  return Object.fromEntries([...getTagAttributes(attributeText)].map(([name, value]) => [mapToCamelCase(name), value]));
}

/**
 * Replace every <kmwc-include> (recursively). Parameters are the tag's
 * attributes (kebab → camel: `note-title` → {{noteTitle}}) plus {{content}}
 * (the tag's inner HTML). Unknown {{placeholders}} are left untouched — a
 * partial may legitimately show template syntax.
 */
export function renderIncludes(html, { root, includeChain = [], readFile = getIncludedFileText }) {
  if (includeChain.length > MAX_INCLUDE_DEPTH) throw new Error(`kmwc: includes nested deeper than ${MAX_INCLUDE_DEPTH}: ${includeChain.join(' → ')}`);
  return mapOutsideComments(html, (text) =>
    text.replace(INCLUDE_PATTERN, (includeTag, attributeText, innerHtml = '') => {
      const { src: partialPath, ...parameters } = getAttributes(attributeText);
      if (!partialPath) throw new Error(`kmwc: <kmwc-include> without src: ${includeTag.slice(0, 80)}`);
      if (includeChain.includes(partialPath)) throw new Error(`kmwc: include cycle: ${[...includeChain, partialPath].join(' → ')}`);
      const partialHtml = readFile(resolve(root, partialPath), partialPath);
      const variables = { ...parameters, content: innerHtml.trim() };
      const filledHtml = partialHtml.replace(/\{\{\s*([a-zA-Z][\w]*)\s*\}\}/g, (placeholder, name) => (name in variables ? variables[name] : placeholder));
      return renderIncludes(filledHtml, { root, includeChain: [...includeChain, partialPath], readFile });
    })
  );
}

function getIncludedFileText(absolutePath, displayPath) {
  if (!existsSync(absolutePath)) throw new Error(`kmwc: <kmwc-include src="${displayPath}"> — file not found (${absolutePath})`);
  return readFileSync(absolutePath, 'utf8');
}

/**
 * A demo's markup split at its top level: the controls (a top-level `.control-panel` or `.controls`
 * row — blocks.md 2 / 2b) and the rest (the component, its wrappers, read-outs, logs). Each part keeps
 * its lines as written (a control's own indentation included), so it dedents like the whole.
 */
export function splitDemoMarkup(markupHtml) {
  const controlRanges = [];
  let depth = 0;
  let elementStart = -1;
  let isControlElement = false;
  for (const match of markupHtml.matchAll(MARKUP_TOKEN_PATTERN)) {
    const [token, endSlash, tagName] = match;
    if (!tagName) continue;   // a comment
    const isVoid = VOID_ELEMENT_NAMES.has(tagName.toLowerCase()) || token.endsWith('/>');
    if (endSlash) {
      depth--;
      if (depth === 0 && isControlElement) controlRanges.push([elementStart, match.index + token.length]);
      continue;
    }
    if (depth === 0) {
      const classMatch = token.match(CLASS_ATTRIBUTE_PATTERN);
      const classNames = (classMatch?.[1] ?? classMatch?.[2] ?? '').split(/\s+/);
      isControlElement = !isVoid && classNames.some((className) => DEMO_CONTROL_CLASS_NAMES.includes(className));
      elementStart = match.index;
    }
    if (!isVoid) depth++;
  }
  // Take each control with the indentation before it on its line, and the line break after it.
  const getLineStart = (index) => {
    const lineStart = markupHtml.lastIndexOf('\n', index - 1) + 1;
    return /^[ \t]*$/.test(markupHtml.slice(lineStart, index)) ? lineStart : index;
  };
  const getLineEnd = (index) => (markupHtml[index] === '\n' ? index + 1 : markupHtml.startsWith('\r\n', index) ? index + 2 : index);
  const wholeLineRanges = controlRanges.map(([start, end]) => [getLineStart(start), getLineEnd(end)]);
  const controlsHtml = wholeLineRanges.map(([start, end]) => markupHtml.slice(start, end)).join('');
  let componentHtml = markupHtml;
  for (const [start, end] of [...wholeLineRanges].reverse()) componentHtml = componentHtml.slice(0, start) + componentHtml.slice(end);
  return { componentHtml, controlsHtml };
}

function renderCodeBlock(codeText, language, highlightCode, panelAttributes = '') {
  const codeHtml = highlightCode ? highlightCode(codeText, language) : mapToEscapedHtml(codeText);
  return `<div class="code-block ${DEMO_CLASSES.code}" data-language="${language}"${panelAttributes}><pre><code>${codeHtml}</code></pre></div>`;
}

/**
 * The demo's code as tabs — HTML (the component), JS (each shown script), Controls — one visible at a
 * time, and the Hide code toggle. The kit wires them (demo-code.js); `demoId` keeps the ids unique.
 */
function renderCodeTabs(codeParts, demoId, highlightCode) {
  const tabButtons = codeParts.map((part, index) => {
    const isSelected = index === 0;
    return `<button type="button" role="tab" class="${DEMO_CLASSES.tab}" id="${demoId}-tab-${index}" aria-controls="${demoId}-panel-${index}" aria-selected="${isSelected}" tabindex="${isSelected ? 0 : -1}">${part.label}</button>`;
  });
  const panels = codeParts.map((part, index) =>
    renderCodeBlock(part.text, part.language, highlightCode, ` role="tabpanel" id="${demoId}-panel-${index}" aria-labelledby="${demoId}-tab-${index}" tabindex="0"${index === 0 ? '' : ' hidden'}`)
  );
  return (
    `<div class="${DEMO_CLASSES.tabs}"><div role="tablist" aria-label="Code">${tabButtons.join('')}</div>` +
    `<button type="button" class="${DEMO_CLASSES.codeToggle}" aria-expanded="true">${DEMO_CODE_TOGGLE_LABELS.hide}</button></div>\n` +
    panels.join('\n')
  );
}

/**
 * Turn every <kmwc-demo> into live markup + the code that produced it.
 * Attributes: `preview-class` (default "demo-area"), `markup-hidden` (show
 * only the scripts' code), `code-hidden` (live only — rarely what you want),
 * A shown script's tab is named by its `data-kmwc-show` value: `data-kmwc-show="setup"` → "JS · setup".
 * `controls-shown` (a Controls tab with the top-level control panels / rows, which
 * are otherwise left out of the code — for a page about the controls themselves).
 *
 * One left-to-right scan: whichever starts first — a comment or a demo — is consumed
 * whole. A demo inside a comment is never expanded; a comment inside a demo stays in its
 * live markup and shown code (splitting at comments, as includes do, left such a demo's
 * tags unpaired and the page silently showed the raw <kmwc-demo>). A `<kmwc-demo` left
 * after that (no closing tag, a nested demo) is an error, never passed through.
 * `highlightCode(code, language)` (code-highlighter.js) colours the code; without it
 * the code is plain escaped text.
 */
export function renderDemos(html, { pagePath = 'page', highlightCode } = {}) {
  let demoCount = 0;
  const renderedHtml = html.replace(COMMENT_OR_DEMO_PATTERN, (match, attributeText, innerHtml) =>
    attributeText === undefined ? match : renderDemo(attributeText, innerHtml, highlightCode, `kmwc-demo-${++demoCount}`)
  );
  mapOutsideComments(renderedHtml, (text) => {
    const unexpanded = text.match(/<kmwc-demo\b[^>]*>?/);
    if (unexpanded) throw new Error(`kmwc: ${pagePath}: ${unexpanded[0]} was not expanded — every <kmwc-demo> needs its own </kmwc-demo> (demos don't nest)`);
    return text;
  }, COMMENT_OR_SCRIPT_PATTERN);
  return renderedHtml;
}

function renderDemo(attributeText, innerHtml, highlightCode, demoId) {
  const attributes = getAttributes(attributeText);
  const shownScripts = [];
  const markupHtml = innerHtml.replace(SHOWN_SCRIPT_PATTERN, (scriptTag, scriptAttributeText, scriptBody) => {
    const name = scriptAttributeText.match(/\bdata-kmwc-show="([^"]*)"/)?.[1].trim() || null;
    shownScripts.push({ attributeText: scriptAttributeText.replace(/\s*\bdata-kmwc-show\b(="[^"]*")?/, ''), body: scriptBody, name });
    return '';
  });
  const codeParts = [];
  const { componentHtml, controlsHtml } = splitDemoMarkup(markupHtml);
  const isMarkupShown = !('markupHidden' in attributes);
  if (isMarkupShown && componentHtml.trim()) codeParts.push({ label: DEMO_CODE_TAB_LABELS.markup, language: 'html', text: mapToDedentedText(componentHtml) });
  // data-kmwc-show="setup" names the tab "JS · setup"; unnamed, several are numbered.
  shownScripts.forEach((script, index) => {
    const label = script.name ? `${DEMO_CODE_TAB_LABELS.script} · ${script.name}`
      : shownScripts.length > 1 ? `${DEMO_CODE_TAB_LABELS.script} ${index + 1}` : DEMO_CODE_TAB_LABELS.script;
    codeParts.push({ label, language: 'js', text: mapToDedentedText(script.body) });
  });
  // The controls are the page's own switches — a reader copies the component, not them. A page whose
  // subject they are (the devkit's building blocks) opts in with `controls-shown`.
  if (isMarkupShown && 'controlsShown' in attributes && controlsHtml.trim()) {
    codeParts.push({ label: DEMO_CODE_TAB_LABELS.controls, language: 'html', text: mapToDedentedText(controlsHtml) });
  }

  const previewClass = attributes.previewClass ?? 'demo-area';
  const scriptsHtml = shownScripts.map((script) => `<script${script.attributeText}>${script.body}</script>`).join('\n');
  const isCodeShown = !('codeHidden' in attributes) && codeParts.length > 0;
  return (
    `<div class="${DEMO_CLASSES.root}">\n` +
    `<div class="${DEMO_CLASSES.preview} ${previewClass}">${markupHtml}</div>\n` +
    (isCodeShown ? renderCodeTabs(codeParts, demoId, highlightCode) : '') +
    `\n</div>\n${scriptsHtml}`
  );
}

/**
 * A hand-written code block that names its language, split up: `{ language, openingTags,
 * codeHtml, closingTags, isPlainText }`, or null without `data-language` (or for a demo's
 * own block). `isPlainText`: the code is escaped text the composer can highlight — markup
 * in it (hand-made highlight spans, a button, an unescaped `<`) leaves it as written.
 * Doctor reports the blocks that aren't, from this same rule.
 */
function parseLanguageCodeBlock(attributeText, contentHtml) {
  const { class: className = '', dataLanguage } = getAttributes(attributeText);
  if (!dataLanguage || className.split(/\s+/).includes(DEMO_CLASSES.code)) return null;
  const [, openingTags, codeHtml, closingTags] = contentHtml.match(CODE_BLOCK_CONTENT_PATTERN);
  return { language: dataLanguage, openingTags, codeHtml, closingTags, isPlainText: !codeHtml.includes('<') };
}

/**
 * `.code-block[data-language]` blocks outside comments and scripts → [{ index, language, isPlainText }]
 * (`index` into `html`). What `renderLanguageCodeBlocks` would highlight, for the doctor's check.
 */
export function getLanguageCodeBlocks(html) {
  const liveHtml = html.replace(COMMENT_OR_SCRIPT_PATTERN, (skipped) => ' '.repeat(skipped.length));
  return [...liveHtml.matchAll(CODE_BLOCK_PATTERN)].flatMap((match) => {
    const codeBlock = parseLanguageCodeBlock(match[1], match[2]);
    return codeBlock ? [{ index: match.index, language: codeBlock.language, isPlainText: codeBlock.isPlainText }] : [];
  });
}

/**
 * Highlight the page's own code blocks that name their language:
 * `<div class="code-block" data-language="svelte"><pre><code>…</code></pre></div>`.
 * Opt-in, because a `.code-block` may be a live output a script fills. Comments and
 * scripts are skipped; an unknown language is an error.
 */
export function renderLanguageCodeBlocks(html, { pagePath = 'page', highlightCode } = {}) {
  if (!highlightCode) return html;
  return mapOutsideComments(html, (text) =>
    text.replace(CODE_BLOCK_PATTERN, (block, attributeText, contentHtml) => {
      const codeBlock = parseLanguageCodeBlock(attributeText, contentHtml);
      if (!codeBlock?.isPlainText) return block;
      try {
        const highlightedHtml = highlightCode(mapToDecodedHtml(codeBlock.codeHtml), codeBlock.language);
        return `<div${attributeText}>${codeBlock.openingTags}${highlightedHtml}${codeBlock.closingTags}</div>`;
      } catch (error) {
        throw new Error(`kmwc: ${pagePath}: ${error.message.replace(/^kmwc: /, '')}`);
      }
    }),
    COMMENT_OR_SCRIPT_PATTERN
  );
}

/** Read and remove the page's <meta name="kmwc:…"> tags (`kmwc:body-class` → `bodyClass`). */
function parsePageMeta(html) {
  const pageMeta = {};
  const htmlWithoutMeta = mapOutsideComments(html, (text) =>
    text.replace(PAGE_META_PATTERN, (metaTag, name, content) => {
      pageMeta[mapToCamelCase(name)] = content;
      return '';
    })
  );
  return { pageMeta, htmlWithoutMeta };
}

export const isFragment = (html) => !DOCUMENT_START_PATTERN.test(html);

/** Wrap a fragment page in the devkit layout. */
function renderLayout(fragmentHtml, { config, pagePath }) {
  const { pageMeta, htmlWithoutMeta } = parsePageMeta(fragmentHtml);
  const layout = pageMeta.layout || DEFAULT_LAYOUT;
  if (!LAYOUTS.includes(layout)) throw new Error(`kmwc: ${pagePath}: unknown kmwc:layout "${layout}" (${LAYOUTS.join(' | ')})`);
  if (layout === 'page' && !pageMeta.title) throw new Error(`kmwc: ${pagePath}: a fragment page needs <meta name="kmwc:title" content="…">`);

  const headElements = [];
  const bodyContent = mapOutsideComments(
    htmlWithoutMeta,
    (text) =>
      text.replace(HEAD_ELEMENT_PATTERN, (element, tagName = 'style') => {
        if (!HEAD_ELEMENT_TAGS.includes(tagName.toLowerCase())) return element;
        headElements.push(`    ${element.trim()}`);
        return '';
      }),
    COMMENT_OR_SCRIPT_PATTERN
  );

  const entry = pageMeta.entry ?? `/${config.library.entry.replace(/^\.?\//, '')}`;
  const pageTitle = pageMeta.title || config.title;
  const bodyHtml =
    layout === 'bare'
      ? bodyContent.trim()
      : [
          '<div class="container">',
          '    <header>',
          `        <a href="${DEFAULT_INDEX_HREF}" class="back-link">← Back to Examples</a>`,
          `        <h1>${pageTitle}</h1>`,
          pageMeta.subtitle ? `        <p class="subtitle">${pageMeta.subtitle}</p>` : '',
          '    </header>',
          bodyContent.trim(),
          '</div>',
        ]
          .filter(Boolean)
          .join('\n');

  const socialMetaHtml = renderSocialMeta({
    title: mapToPlainText(pageTitle),
    description: mapToPlainText(pageMeta.description || pageMeta.subtitle || '') || config.tagline,
    siteName: config.title,
    url: getCanonicalPageUrl(config.examples.canonicalOrigin, pagePath),
    imageUrl: getSocialImageUrl(config.examples.socialImage, config.examples.canonicalOrigin),
  });

  return renderTemplate(readFileSync(LAYOUT_TEMPLATE_PATH, 'utf8'), {
    SOCIAL_META_HTML: socialMetaHtml,
    DOCUMENT_TITLE: layout === 'bare' ? pageTitle : `${pageTitle} — ${mapToEscapedHtml(config.title)}`,
    HEAD_HTML: headElements.join('\n'),
    BODY_ATTRIBUTES: pageMeta.bodyClass ? ` class="${pageMeta.bodyClass}"` : '',
    BODY_HTML: bodyHtml,
    // In <head>: module scripts run in document order, so the element is
    // defined before the page's own scripts run.
    ENTRY_SCRIPT_HTML: entry === 'none' ? '' : `    <script type="module" src="${entry}"></script>`,
  });
}

/** The whole pipeline: includes → demos → layout (fragments only). */
export function renderPage(html, { config, pagePath, readFile, highlightCode }) {
  let composedHtml = renderIncludes(html, { root: config.root, readFile });
  composedHtml = renderDemos(composedHtml, { pagePath, highlightCode });
  composedHtml = renderLanguageCodeBlocks(composedHtml, { pagePath, highlightCode });
  if (isFragment(composedHtml)) return renderLayout(composedHtml, { config, pagePath });
  if (OPEN_GRAPH_TITLE_PATTERN.test(composedHtml)) return composedHtml;
  return insertIntoHead(
    composedHtml,
    renderSocialMeta({
      title: mapToPlainText(composedHtml.match(TITLE_PATTERN)?.[1] ?? '') || config.title,
      description: mapToDecodedHtml(composedHtml.match(DESCRIPTION_META_PATTERN)?.[1] ?? '') || config.tagline,
      siteName: config.title,
      url: getCanonicalPageUrl(config.examples.canonicalOrigin, pagePath),
      imageUrl: getSocialImageUrl(config.examples.socialImage, config.examples.canonicalOrigin),
      shouldSkipDescription: DESCRIPTION_META_PATTERN.test(composedHtml),
    }) + '\n'
  );
}


/** The page's public URL, or '' without kmwc.examples.canonicalOrigin (a preview URL must be absolute). */
function getCanonicalPageUrl(canonicalOrigin, pagePath) {
  if (!canonicalOrigin) return '';
  return mapToUrlWithoutTrailingSlash(canonicalOrigin) + (pagePath === INDEX_PAGE_PATH ? '/' : pagePath);
}

/** kmwc.examples.socialImage as an absolute URL: kept when absolute, else resolved against the origin ('' without one). */
export function getSocialImageUrl(socialImage, canonicalOrigin) {
  if (!socialImage) return '';
  if (isAbsoluteUrl(socialImage)) return socialImage;
  return canonicalOrigin ? `${mapToUrlWithoutTrailingSlash(canonicalOrigin)}/${mapToPathWithoutLeadingSlash(socialImage)}` : '';
}

/**
 * Link-preview tags: description, Open Graph, Twitter card and the canonical link —
 * what Slack, Teams, X, LinkedIn or a chat app read when a link is pasted. Values
 * are plain text (escaped here); a tag with no value is left out.
 */
function renderSocialMeta({ title, description, siteName, url, imageUrl, shouldSkipDescription = false }) {
  const tags = [
    !shouldSkipDescription && ['name', 'description', description],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', siteName],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', url],
    ['property', 'og:image', imageUrl],
    ['name', 'twitter:card', imageUrl ? 'summary_large_image' : 'summary'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', imageUrl],
  ]
    .filter((tag) => tag && tag[2])
    .map(([attributeName, key, value]) => `    <meta ${attributeName}="${key}" content="${mapToEscapedHtml(value)}">`);
  if (url) tags.push(`    <link rel="canonical" href="${mapToEscapedHtml(url)}">`);
  return tags.join('\n');
}
