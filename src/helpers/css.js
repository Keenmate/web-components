/**
 * Side layer: stylesheet text helpers for the checks that read page and
 * component CSS. Pure string work, no CSS parser.
 */

const CSS_COMMENT_PATTERN = /\/\*[\s\S]*?\*\//g;
const STYLE_ELEMENT_PATTERN = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;

/** The stylesheet without its comments. */
export function mapToCssWithoutComments(cssText) {
  return cssText.replace(CSS_COMMENT_PATTERN, '');
}

/** Top-level selectors of a stylesheet (one per comma part, comments and at-rule wrappers ignored). */
export function getRuleSelectors(cssText) {
  return [...mapToCssWithoutComments(cssText).matchAll(/(^|[{};])\s*([^{};@]+?)\s*\{/g)]
    .flatMap((match) => match[2].split(',').map((part) => part.trim()))
    .filter(Boolean);
}

/** `color: red; background: url(a:b)` → [{ property: 'color', value: 'red' }, …] — empty values skipped. */
export function parseDeclarations(declarationsText) {
  return declarationsText.split(';').flatMap((declaration) => {
    const [property, ...valueParts] = declaration.split(':');
    const value = valueParts.join(':').trim();
    return value ? [{ property: property.trim(), value }] : [];
  });
}

/** A page's `<style>` elements → [{ attributeText, cssText }]. */
export function getStyleElements(html) {
  return [...html.matchAll(STYLE_ELEMENT_PATTERN)].map(([, attributeText, cssText]) => ({ attributeText, cssText }));
}

/**
 * The element a selector styles, as a selector of its own: the last compound with
 * pseudo-classes / -elements dropped (`.tree .badge:hover::after` → `.badge`), or
 * null when there's no class / id / attribute to look for (`:root`, `div`, `from`). Pure.
 */
export function getSelectorSubject(selector) {
  let depth = 0;
  let start = 0;
  for (let index = 0; index < selector.length; index++) {
    const character = selector[index];
    if (character === '(' || character === '[') depth++;
    else if (character === ')' || character === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(character)) start = index + 1;
  }
  const subject = selector.slice(start).replace(/::?[\w-]+(\([^()]*\))?/g, '').trim();
  return /[.#[]/.test(subject) ? subject : null;
}
