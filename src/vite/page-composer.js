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
import { DEVKIT_ROOT } from '../config.js';
import { renderTemplate } from '../template.js';

const LAYOUT_TEMPLATE_PATH = join(DEVKIT_ROOT, 'templates', 'examples-layout.html');
const MAX_INCLUDE_DEPTH = 10;
const DEFAULT_LAYOUT = 'page';
const LAYOUTS = ['page', 'bare'];

const INCLUDE_PATTERN = /<kmwc-include\b([^>]*?)(?:\/>|>([\s\S]*?)<\/kmwc-include>)/g;
// A whole comment (no groups), or a whole demo whose body may hold comments — a
// `</kmwc-demo>` inside such a comment doesn't close the demo.
const COMMENT_OR_DEMO_PATTERN = /<!--[\s\S]*?-->|<kmwc-demo\b([^>]*)>((?:<!--[\s\S]*?-->|(?!<\/kmwc-demo>)[\s\S])*?)<\/kmwc-demo>/g;
const SHOWN_SCRIPT_PATTERN = /<script\b([^>]*\bdata-kmwc-show\b[^>]*)>([\s\S]*?)<\/script>/g;
const PAGE_META_PATTERN = /<meta\s+name="kmwc:([a-z-]+)"\s+content="([^"]*)"\s*\/?>\s*/g;
// A <style> element, or ANY start tag (quoted attribute values may hold `>` and `<link>`):
// matching whole tags left to right means the text `<link>` inside a tooltip's title=""
// is consumed with its tag and never read as an element. Only <style> and <link> move.
const HEAD_ELEMENT_PATTERN = /<style(?=[\s>])(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>\s*|<([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^>"'])*>\s*/g;
const HEAD_ELEMENT_TAGS = ['style', 'link'];
const ATTRIBUTE_PATTERN = /([a-zA-Z][\w-]*)(?:\s*=\s*"([^"]*)")?/g;

// A hand-written `<div class="code-block" data-language="…">` whose code (in <pre>, <code>,
// both or neither) is plain escaped text: group 1 the div's attributes, 2 the opening
// tags, 3 the code. A block with markup of its own (hand-made <span>s) doesn't match.
const LANGUAGE_CODE_BLOCK_PATTERN = /<div\b([^>]*)>(\s*(?:<pre\b[^>]*>)?\s*(?:<code\b[^>]*>)?)([^<]*)(?=(?:<\/code>)?\s*(?:<\/pre>)?\s*<\/div>)/g;
const HTML_ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0' };
const HTML_ENTITY_PATTERN = /&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi;

const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const TITLE_PATTERN = /<title>([\s\S]*?)<\/title>/i;
const DESCRIPTION_META_PATTERN = /<meta\s+name="description"\s+content="([^"]*)"/i;
const OPEN_GRAPH_TITLE_PATTERN = /<meta\s+property="og:title"/i;
const TAG_PATTERN = /<[^>]*>/g;
const INDEX_PAGE_PATH = '/index.html';
// Comments plus whole <script> elements: a <style> / <link> inside a script is a string
// (shadow-DOM styles, an SVG's own <style>), never a page element to move into <head>.
const COMMENT_OR_SCRIPT_PATTERN = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi;
// A full document STARTS with a doctype or <html> (after a BOM, whitespace, comments). Matching
// `<html>` anywhere would misread a fragment whose script or code sample mentions it.
const DOCUMENT_START_PATTERN = /^﻿?(?:\s|<!--[\s\S]*?-->)*<(?:!doctype\b|html[\s>])/i;

/**
 * Apply `mapper` to the text OUTSIDE HTML comments only, so a usage example in
 * a comment (`<!-- <kmwc-include src="…"> -->`) is never expanded.
 */
export function mapOutsideComments(html, mapper, skippedPattern = HTML_COMMENT_PATTERN) {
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

const mapToCamelCase =(kebabName) => kebabName.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const mapToEscapedHtml = (text) => String(text).replace(/[&<>"]/g, (character) => HTML_ESCAPES[character]);

/** `preview-class="x" code` → { previewClass: 'x', code: '' } */
export function getAttributes(attributeText) {
  const attributes = {};
  for (const match of attributeText.matchAll(ATTRIBUTE_PATTERN)) {
    attributes[mapToCamelCase(match[1])] = match[2] ?? '';
  }
  return attributes;
}

/** Strip the common leading indentation and surrounding blank lines. */
export function mapToDedentedText(text) {
  const lines = text.replace(/\t/g, '    ').split(/\r?\n/);
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indentation = Math.min(...lines.filter((line) => line.trim()).map((line) => line.match(/^ */)[0].length));
  return lines.map((line) => line.slice(Number.isFinite(indentation) ? indentation : 0)).join('\n');
}

/**
 * Replace every <kmwc-include> (recursively). Parameters are the tag's
 * attributes (kebab → camel: `note-title` → {{noteTitle}}) plus {{content}}
 * (the tag's inner HTML). Unknown {{placeholders}} are left untouched — a
 * partial may legitimately show template syntax.
 */
export function resolveIncludes(html, { root, includeChain = [], readFile = defaultReadFile }) {
  if (includeChain.length > MAX_INCLUDE_DEPTH) throw new Error(`kmwc: includes nested deeper than ${MAX_INCLUDE_DEPTH}: ${includeChain.join(' → ')}`);
  return mapOutsideComments(html, (text) =>
    text.replace(INCLUDE_PATTERN, (includeTag, attributeText, innerHtml = '') => {
      const { src: partialPath, ...parameters } = getAttributes(attributeText);
      if (!partialPath) throw new Error(`kmwc: <kmwc-include> without src: ${includeTag.slice(0, 80)}`);
      if (includeChain.includes(partialPath)) throw new Error(`kmwc: include cycle: ${[...includeChain, partialPath].join(' → ')}`);
      const partialHtml = readFile(resolve(root, partialPath), partialPath);
      const variables = { ...parameters, content: innerHtml.trim() };
      const filledHtml = partialHtml.replace(/\{\{\s*([a-zA-Z][\w]*)\s*\}\}/g, (placeholder, name) => (name in variables ? variables[name] : placeholder));
      return resolveIncludes(filledHtml, { root, includeChain: [...includeChain, partialPath], readFile });
    })
  );
}

function defaultReadFile(absolutePath, displayPath) {
  if (!existsSync(absolutePath)) throw new Error(`kmwc: <kmwc-include src="${displayPath}"> — file not found (${absolutePath})`);
  return readFileSync(absolutePath, 'utf8');
}

function renderCodeBlock(codeText, language, highlightCode) {
  const codeHtml = highlightCode ? highlightCode(codeText, language) : mapToEscapedHtml(codeText);
  return `<div class="code-block kmwc-demo__code" data-language="${language}"><pre><code>${codeHtml}</code></pre></div>`;
}

/**
 * Turn every <kmwc-demo> into live markup + the code that produced it.
 * Attributes: `preview-class` (default "demo-area"), `markup-hidden` (show
 * only the scripts' code), `code-hidden` (live only — rarely what you want).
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
  const renderedHtml = html.replace(COMMENT_OR_DEMO_PATTERN, (match, attributeText, innerHtml) =>
    attributeText === undefined ? match : renderDemo(match, attributeText, innerHtml, highlightCode)
  );
  mapOutsideComments(renderedHtml, (text) => {
    const unexpanded = text.match(/<kmwc-demo\b[^>]*>?/);
    if (unexpanded) throw new Error(`kmwc: ${pagePath}: ${unexpanded[0]} was not expanded — every <kmwc-demo> needs its own </kmwc-demo> (demos don't nest)`);
    return text;
  }, COMMENT_OR_SCRIPT_PATTERN);
  return renderedHtml;
}

function renderDemo(demoTag, attributeText, innerHtml, highlightCode) {
  const attributes = getAttributes(attributeText);
  const shownScripts = [];
  const markupHtml = innerHtml.replace(SHOWN_SCRIPT_PATTERN, (scriptTag, scriptAttributeText, scriptBody) => {
    shownScripts.push({ attributeText: scriptAttributeText.replace(/\s*\bdata-kmwc-show\b(="[^"]*")?/, ''), body: scriptBody });
    return '';
  });
  const codeBlocks = [];
  if (!('markupHidden' in attributes) && markupHtml.trim()) codeBlocks.push(renderCodeBlock(mapToDedentedText(markupHtml), 'html', highlightCode));
  for (const script of shownScripts) codeBlocks.push(renderCodeBlock(mapToDedentedText(script.body), 'js', highlightCode));

  const previewClass = attributes.previewClass ?? 'demo-area';
  const scriptsHtml = shownScripts.map((script) => `<script${script.attributeText}>${script.body}</script>`).join('\n');
  return (
    `<div class="kmwc-demo">\n` +
    `<div class="kmwc-demo__preview ${previewClass}">${markupHtml}</div>\n` +
    ('codeHidden' in attributes ? '' : codeBlocks.join('\n')) +
    `\n</div>\n${scriptsHtml}`
  );
}

const mapToUnescapedText = (html) => html.replace(HTML_ENTITY_PATTERN, (entity, decimal, hexadecimal, name) =>
  decimal ? String.fromCodePoint(Number(decimal))
    : hexadecimal ? String.fromCodePoint(parseInt(hexadecimal, 16))
      : HTML_ENTITIES[name.toLowerCase()] ?? entity);

/**
 * Highlight the page's own code blocks that name their language:
 * `<div class="code-block" data-language="svelte"><pre><code>…</code></pre></div>`.
 * Opt-in, because a `.code-block` may be a live output a script fills. Comments and
 * scripts are skipped; an unknown language is an error.
 */
export function renderLanguageCodeBlocks(html, { pagePath = 'page', highlightCode } = {}) {
  if (!highlightCode) return html;
  return mapOutsideComments(html, (text) =>
    text.replace(LANGUAGE_CODE_BLOCK_PATTERN, (block, attributeText, openingTags, codeHtml) => {
      const { class: className = '', dataLanguage } = getAttributes(attributeText);
      const classes = className.split(/\s+/);
      if (!dataLanguage || !classes.includes('code-block') || classes.includes('kmwc-demo__code')) return block;
      try {
        return `<div${attributeText}>${openingTags}${highlightCode(mapToUnescapedText(codeHtml), dataLanguage)}`;
      } catch (error) {
        throw new Error(`kmwc: ${pagePath}: ${error.message.replace(/^kmwc: /, '')}`);
      }
    }),
    COMMENT_OR_SCRIPT_PATTERN
  );
}

/** Read and remove the page's <meta name="kmwc:…"> tags (`kmwc:body-class` → `bodyClass`). */
export function getPageMeta(html) {
  const pageMeta = {};
  const htmlWithoutMeta = mapOutsideComments(html, (text) =>
    text.replace(PAGE_META_PATTERN, (metaTag, name, content) => {
      pageMeta[mapToCamelCase(name)] = content;
      return '';
    })
  );
  return { pageMeta, htmlWithoutMeta };
}

export const checkIsFragment = (html) => !DOCUMENT_START_PATTERN.test(html);

/** Wrap a fragment page in the devkit layout. */
export function renderLayout(fragmentHtml, { config, pagePath }) {
  const { pageMeta, htmlWithoutMeta } = getPageMeta(fragmentHtml);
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
          '        <a href="index.html" class="back-link">← Back to Examples</a>',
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
export function composePage(html, { config, pagePath, readFile, highlightCode }) {
  let composedHtml = resolveIncludes(html, { root: config.root, readFile });
  composedHtml = renderDemos(composedHtml, { pagePath, highlightCode });
  composedHtml = renderLanguageCodeBlocks(composedHtml, { pagePath, highlightCode });
  if (checkIsFragment(composedHtml)) return renderLayout(composedHtml, { config, pagePath });
  if (OPEN_GRAPH_TITLE_PATTERN.test(composedHtml)) return composedHtml;
  return insertIntoHead(
    composedHtml,
    renderSocialMeta({
      title: mapToPlainText(composedHtml.match(TITLE_PATTERN)?.[1] ?? '') || config.title,
      description: mapToUnescapedText(composedHtml.match(DESCRIPTION_META_PATTERN)?.[1] ?? '') || config.tagline,
      siteName: config.title,
      url: getCanonicalPageUrl(config.examples.canonicalOrigin, pagePath),
      imageUrl: getSocialImageUrl(config.examples.socialImage, config.examples.canonicalOrigin),
      shouldSkipDescription: DESCRIPTION_META_PATTERN.test(composedHtml),
    }) + '\n'
  );
}

/** Text of an HTML snippet (a title or subtitle may hold markup / entities), whitespace collapsed. */
const mapToPlainText = (html) => mapToUnescapedText(html.replace(TAG_PATTERN, '')).replace(/\s+/g, ' ').trim();

/** The page's public URL, or '' without kmwc.examples.canonicalOrigin (a preview URL must be absolute). */
export function getCanonicalPageUrl(canonicalOrigin, pagePath) {
  if (!canonicalOrigin) return '';
  return canonicalOrigin.replace(/\/$/, '') + (pagePath === INDEX_PAGE_PATH ? '/' : pagePath);
}

/** kmwc.examples.socialImage as an absolute URL: kept when absolute, else resolved against the origin ('' without one). */
export function getSocialImageUrl(socialImage, canonicalOrigin) {
  if (!socialImage) return '';
  if (/^https?:\/\//.test(socialImage)) return socialImage;
  return canonicalOrigin ? `${canonicalOrigin.replace(/\/$/, '')}/${socialImage.replace(/^\//, '')}` : '';
}

/**
 * Link-preview tags: description, Open Graph, Twitter card and the canonical link —
 * what Slack, Teams, X, LinkedIn or a chat app read when a link is pasted. Values
 * are plain text (escaped here); a tag with no value is left out.
 */
export function renderSocialMeta({ title, description, siteName, url, imageUrl, shouldSkipDescription = false }) {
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
