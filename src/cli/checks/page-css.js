/**
 * Page CSS: what an example page (or examples-local.css) writes that the kit
 * already covers, and colours that stay put when the theme switch flips the
 * kit to dark.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_STYLESHEET_FILE } from '../../constants.js';
import { DEVKIT_ROOT } from '../../devkit-root.js';
import { getRuleSelectors, getStyleElements, mapToCssWithoutComments, parseDeclarations } from '../../helpers/css.js';
import { getFileTextOrNull } from '../../helpers/file-system.js';
import { getStartTags } from '../../helpers/html.js';
import { getUniqueSorted } from '../../helpers/text.js';
import { isAbsoluteUrl, mapToPathWithoutLeadingSlash } from '../../helpers/url.js';
import { CHECK_NAMES, renderFirstItems } from './findings.js';

const KIT_CSS_DIRECTORY = join(DEVKIT_ROOT, 'src', 'examples', 'css');
const KIT_CLASS_PREFIX = 'kmwc';
const REM_IN_PX = 16;

/** Page-local selectors with a kit replacement (key → advice). */
const KIT_REPLACED_SELECTORS = {
  '.kbd': 'use <kbd> — the kit styles it',
  kbd: 'the kit styles <kbd>',
  mark: 'the kit styles <mark>',
  '.mt-1': 'the kit has .mt-1',
  '.push-end': 'the kit has .push-end',
  '.mono': 'the kit has .mono',
};

/**
 * Fixed colours on purpose (a theme gallery, a mockup, a test fixture): a page `<style>`
 * block or an element with a `style="…"` that carries the attribute, or one rule right
 * after a `/* kmwc-fixed-colors *\/` comment.
 */
const FIXED_COLORS_ATTRIBUTE = 'data-kmwc-fixed-colors';
const FIXED_COLORS_MARKER = 'kmwc-fixed-colors';
const MARKED_RULE_PATTERN = new RegExp(`/\\*[^*]*${FIXED_COLORS_MARKER}[\\s\\S]*?\\*/\\s*[^{}]*\\{[^{}]*\\}`, 'g');
const COLOR_PROPERTY_PATTERN = /color|background|border|outline|shadow|fill|stroke|text-decoration/i;
const COLOR_LITERAL_PATTERN =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?!from\b)|\b(?:white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink|navy|teal|maroon|olive|lime|aqua|fuchsia|gold|crimson)\b/i;
const RULE_PATTERN = /([^{};@]+?)\s*\{([^{}]*)\}/g;
const INLINE_STYLE_PATTERN = /\sstyle="([^"]*)"/g;
const SINGLE_INLINE_DECLARATION_PATTERN = /<(\w+)\b[^>]*\sstyle="\s*([^";]+?)\s*;?\s*"/g;
const MONOSPACE_PATTERN = /\bmonospace\b/i;
const MONO_FONT_ADVICE = 'font-family: var(--kmwc-mono-font-family), or class="mono"';
// CSS a page script hands a component (customStyles, getCustomStylesCallback) lives in template literals;
// a `${…}` in one is a value the script picks, so it reads as `var()` — never a literal.
const SCRIPT_ELEMENT_PATTERN = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const TEMPLATE_LITERAL_PATTERN = /`((?:\\[\s\S]|[^`\\])*)`/g;
const TEMPLATE_INTERPOLATION_PATTERN = /\$\{[^{}]*\}/g;
const CUSTOM_STYLES_ATTRIBUTE_PATTERN = /\scustom-styles="([^"]*)"/g;
/** Linked stylesheets that aren't page CSS: the component's own (src/, dist/) and packages'. */
const NON_PAGE_STYLESHEET_PATTERN = /^(?:src|dist|node_modules)\//;

/** The kit's page vocabulary — every unprefixed class its stylesheets define. */
export function getKitClassNames() {
  const cssText = readdirSync(KIT_CSS_DIRECTORY).map((name) => readFileSync(join(KIT_CSS_DIRECTORY, name), 'utf8')).join('\n');
  return new Set([...mapToCssWithoutComments(cssText).matchAll(/\.([a-z][a-z0-9-]*)/g)].map((match) => match[1]).filter((name) => !name.startsWith(KIT_CLASS_PREFIX)));
}

/** The kit width helper nearest an inline width (4 / 6 / 9 / 12rem). */
function getWidthClass(value, unit) {
  const rem = unit === 'px' ? value / REM_IN_PX : value;
  return rem <= 5 ? 'w-xs' : rem <= 7.5 ? 'w-sm' : rem <= 10.5 ? 'w-md' : 'w-lg';
}

/** `.a,\n  .b` → `.a, .b` — a selector on one line for a finding. */
function mapToCompactSelector(selector) {
  return selector.trim().replace(/\s+/g, ' ');
}

/** A `font-family` / `font` that spells out a monospace stack — the kit's token already holds one. */
function isLiteralMonoFontStack(property, value) {
  return /^font(?:-family)?$/i.test(property) && MONOSPACE_PATTERN.test(mapToValueWithoutVarFallbacks(value));
}

/**
 * What in one page (or a page stylesheet) re-implements the kit: rules on a kit-owned
 * selector, a literal monospace font stack, and single-declaration inline styles a kit
 * class covers. Returns [{ found, advice }] — `kitClassNames` from getKitClassNames().
 */
export function getKitDuplicates(pageText, kitClassNames, { isStylesheet = false } = {}) {
  const duplicates = [];
  const styleText = isStylesheet ? pageText : getStyleElements(pageText).map(({ cssText }) => cssText).join('\n');
  for (const selector of getUniqueSorted(getRuleSelectors(styleText))) {
    if (KIT_REPLACED_SELECTORS[selector]) duplicates.push({ found: `${selector} { … }`, advice: KIT_REPLACED_SELECTORS[selector] });
    else if (/^\.[a-z][a-z0-9-]*$/.test(selector) && kitClassNames.has(selector.slice(1))) {
      duplicates.push({ found: `${selector} { … }`, advice: `restyles the kit's ${selector} for this page — scope it (e.g. .my-demo ${selector}) or drop it` });
    }
  }
  for (const [, selector, body] of mapToCssWithoutComments(styleText).matchAll(RULE_PATTERN)) {
    for (const { property, value } of parseDeclarations(body)) {
      if (isLiteralMonoFontStack(property, value)) duplicates.push({ found: `${mapToCompactSelector(selector)} { ${property}: ${value} }`, advice: MONO_FONT_ADVICE });
    }
  }
  if (isStylesheet) return duplicates;
  for (const [, declarationsText] of pageText.matchAll(INLINE_STYLE_PATTERN)) {
    for (const { property, value } of parseDeclarations(declarationsText)) {
      if (isLiteralMonoFontStack(property, value)) duplicates.push({ found: `style="${property}: ${value}"`, advice: MONO_FONT_ADVICE });
    }
  }
  for (const [, tagName, declaration] of pageText.matchAll(SINGLE_INLINE_DECLARATION_PATTERN)) {
    const width = declaration.match(/^width\s*:\s*(\d+(?:\.\d+)?)(rem|px)$/i);
    if (width && /^(input|select)$/i.test(tagName)) duplicates.push({ found: `<${tagName} style="${declaration}">`, advice: `class="${getWidthClass(Number(width[1]), width[2])}"` });
    else if (/^margin-(left|inline-start)\s*:\s*auto$/i.test(declaration)) duplicates.push({ found: `style="${declaration}"`, advice: 'class="push-end"' });
    else if (/^margin-top\s*:\s*1rem$/i.test(declaration)) duplicates.push({ found: `style="${declaration}"`, advice: 'class="mt-1"' });
  }
  return duplicates;
}

/** A declaration value with every `var(…)` collapsed — a literal fallback never shows while the kit token exists. */
function mapToValueWithoutVarFallbacks(value) {
  let previousValue;
  let currentValue = value;
  do {
    previousValue = currentValue;
    currentValue = currentValue.replace(/var\([^()]*\)/gi, 'var()');
  } while (currentValue !== previousValue);
  return currentValue;
}

/** Is a colour declaration's value a literal that ignores dark mode? */
export function isHardcodedColor(property, value) {
  if (!COLOR_PROPERTY_PATTERN.test(property) || property.startsWith('--')) return false;
  const plainValue = mapToValueWithoutVarFallbacks(value);
  return !/light-dark\(/i.test(plainValue) && COLOR_LITERAL_PATTERN.test(plainValue);
}

/** Hard-coded colours in the rules of one stylesheet text, a marked rule skipped → [{ found }]; `source` prefixes each. */
function getRuleHardcodedColors(cssText, source = '') {
  const checkedText = mapToCssWithoutComments(cssText.replace(MARKED_RULE_PATTERN, ''));
  return [...checkedText.matchAll(RULE_PATTERN)].flatMap(([, selector, body]) =>
    parseDeclarations(body)
      .filter(({ property, value }) => isHardcodedColor(property, value))
      .map(({ property, value }) => ({ found: `${source}${mapToCompactSelector(selector)} { ${property}: ${value} }` }))
  );
}

/**
 * The CSS a page's scripts hand its components — the stylesheet text in template literals
 * (customStyles, getCustomStylesCallback, a render callback's `<style>`) and `custom-styles="…"`
 * attributes. It lands in a shadow root, where only the component's tokens follow the theme.
 * A `<script data-kmwc-fixed-colors>` is skipped.
 */
export function getScriptCssTexts(pageText) {
  const templateTexts = [...pageText.matchAll(SCRIPT_ELEMENT_PATTERN)]
    .filter(([, attributeText]) => !attributeText.includes(FIXED_COLORS_ATTRIBUTE))
    .flatMap(([, , scriptText]) => [...scriptText.matchAll(TEMPLATE_LITERAL_PATTERN)].map(([, templateText]) => templateText.replace(TEMPLATE_INTERPOLATION_PATTERN, 'var()')));
  const attributeTexts = [...pageText.matchAll(CUSTOM_STYLES_ATTRIBUTE_PATTERN)].map(([, cssText]) => cssText);
  return [...templateTexts, ...attributeTexts];
}

/**
 * Hard-coded colours in one page's `<style>` blocks, `style="…"` attributes and the CSS its
 * scripts hand components (or in a page stylesheet): they stay the same in dark mode while the
 * kit around them flips. `var()` fallbacks and `light-dark()` pairs follow the theme; a
 * `<style>` / `<script>` / element carrying `data-kmwc-fixed-colors` and a rule marked
 * `/* kmwc-fixed-colors *\/` are skipped. Returns [{ found }].
 */
export function getHardcodedColors(pageText, { isStylesheet = false } = {}) {
  if (isStylesheet) return getRuleHardcodedColors(pageText);
  const styleText = getStyleElements(pageText)
    .filter(({ attributeText }) => !attributeText.includes(FIXED_COLORS_ATTRIBUTE))
    .map(({ cssText }) => cssText)
    .join('\n');
  const hardcodedColors = [
    ...getRuleHardcodedColors(styleText),
    ...getScriptCssTexts(pageText).flatMap((cssText) => getRuleHardcodedColors(cssText, 'script CSS: ')),
  ];
  for (const match of pageText.matchAll(INLINE_STYLE_PATTERN)) {
    // The element's own attribute opts its style="…" out: markup a render callback draws
    // inside a shadow root can't be reached by page CSS, so inline is the only way there.
    const tagText = pageText.slice(pageText.lastIndexOf('<', match.index), pageText.indexOf('>', match.index + match[0].length) + 1);
    if (tagText.includes(FIXED_COLORS_ATTRIBUTE)) continue;
    for (const { property, value } of parseDeclarations(match[1])) {
      if (isHardcodedColor(property, value)) hardcodedColors.push({ found: `style="${property}: ${value}"` });
    }
  }
  return hardcodedColors;
}

/**
 * The page stylesheets → [{ file, text }]: examples-local.css (the plugin links it into every
 * page) and every other local stylesheet a page links — not the component's own CSS (src/,
 * dist/) or a package's.
 */
export function getPageStylesheets(root, pages) {
  const linkedPaths = pages
    .flatMap(({ text }) => getStartTags(text))
    .filter(({ tagName, attributes }) => tagName === 'link' && (attributes.get('rel') || '').split(/\s+/).includes('stylesheet'))
    .map(({ attributes }) => attributes.get('href') || '')
    .filter((href) => href && !isAbsoluteUrl(href) && !href.startsWith('//'))
    .map((href) => mapToPathWithoutLeadingSlash(href.replace(/[?#].*$/, '')).replace(/^\.\//, ''));
  return getUniqueSorted([LOCAL_STYLESHEET_FILE, ...linkedPaths])
    .filter((path) => !NON_PAGE_STYLESHEET_PATTERN.test(path))
    .flatMap((path) => {
      const text = getFileTextOrNull(join(root, path));
      return text == null ? [] : [{ file: path, text }];
    });
}

/**
 * Doctor step: page CSS that re-implements the kit (a local .kbd after the kit styled <kbd>, a
 * monospace stack, inline widths …), and colours that ignore dark mode — in the pages, the
 * stylesheets they link and the CSS their scripts hand components.
 */
export function checkPageCss({ pages, pageStylesheets }, { addPass, addWarning }) {
  const kitClassNames = getKitClassNames();
  const sources = [...pages.map((page) => ({ ...page, isStylesheet: false })), ...pageStylesheets.map((stylesheet) => ({ ...stylesheet, isStylesheet: true }))];

  const kitDuplicateSources = sources
    .map(({ file, text, isStylesheet }) => ({ file, duplicates: getKitDuplicates(text, kitClassNames, { isStylesheet }) }))
    .filter((source) => source.duplicates.length);
  for (const { file, duplicates } of kitDuplicateSources) {
    const shownDuplicates = renderFirstItems(duplicates, (duplicate) => `${duplicate.found} → ${duplicate.advice}`);
    addWarning(CHECK_NAMES.pages, `${file}: ${duplicates.length} rule(s) / style(s) the kit already covers — ${shownDuplicates}`, 'use the kit (devkit docs/examples.md)');
  }
  if (pages.length && !kitDuplicateSources.length) addPass(CHECK_NAMES.pages, 'no page CSS re-implements the kit');

  const hardcodedColorSources = sources
    .map(({ file, text, isStylesheet }) => ({ file, hardcodedColors: getHardcodedColors(text, { isStylesheet }) }))
    .filter((source) => source.hardcodedColors.length);
  for (const { file, hardcodedColors } of hardcodedColorSources) {
    addWarning(
      CHECK_NAMES.pages,
      `${file}: ${hardcodedColors.length} hard-coded colour(s) that don't follow dark mode — ${renderFirstItems(hardcodedColors, ({ found }) => found)}`,
      `use the kit's --kmwc-* tokens or light-dark() (in script CSS: the component's own --<prefix>-* tokens); fixed colours on purpose: <style ${FIXED_COLORS_ATTRIBUTE}> / <script ${FIXED_COLORS_ATTRIBUTE}>, or /* ${FIXED_COLORS_MARKER} */ before one rule`
    );
  }
  if (pages.length && !hardcodedColorSources.length) addPass(CHECK_NAMES.pages, 'page CSS colours follow the theme');
}
