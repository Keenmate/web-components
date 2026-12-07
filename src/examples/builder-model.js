/**
 * The builder's model — pure, no DOM: what the property grid shows for each attribute of the
 * component's Custom Elements Manifest, what a control's value writes on the element, the markup
 * the reader copies, and the shape of a saved / exported preset.
 *
 * The manifest is the one source: names, types, defaults and descriptions come from it, never
 * from a table on the page. A type maps to a control —
 *
 *   boolean                        checkbox      (`boolean | null`, no default: a three-way select)
 *   'a' | 'b' | 'c'                select
 *   number                         number field
 *   string, string | number        text field
 *   anything else (an object type, an array, a union with one) — a JSON / text area
 *
 * — and a value equal to the manifest default writes no attribute. A boolean that is off by
 * default is written bare when on (`disabled`), one that is on by default `="false"` when off:
 * what core's converters reflect, so the markup is what the component itself would write.
 */
import { BUILDER_CONTROL_KINDS, BUILDER_PRESET_FORMAT } from './constants.js';
import { mapToNormalizedText } from './search-normalize.js';

const NULLISH_TYPE_PARTS = new Set(['null', 'undefined']);
const QUOTED_LITERAL_PATTERN = /^(?:'([^']*)'|"([^"]*)")$/;
const FALSE_ATTRIBUTE_TEXTS = new Set(['false', '0', 'no', 'off']);
const TYPE_OPENING_BRACKETS = { '<': '>', '(': ')', '{': '}', '[': ']' };
const TEXT_TYPE_PARTS = new Set(['string', 'number']);
const MARKUP_INDENT = '    ';
const SEARCH_WORD_SEPARATOR_PATTERN = /[^\p{L}\p{N}]+/u;
const CAMEL_CASE_BOUNDARY_PATTERN = /(\p{Ll})(\p{Lu})/gu;

/** A text's search words: split on anything but letters and digits and at camelCase, lowercased, diacritics stripped. */
function getSearchWords(text) {
  return mapToNormalizedText(String(text).replace(CAMEL_CASE_BOUNDARY_PATTERN, '$1 $2')).split(SEARCH_WORD_SEPARATOR_PATTERN).filter(Boolean);
}

/**
 * Does a grid row match the filter? Every word of the query must appear in the row's fields, in
 * any order and across their separators: `pg accent`, `accent pg` and `pgaccent` all find
 * `--pg-accent-color`, `aria label` finds `ariaLabel`. An empty query matches everything.
 */
export function isMatchingFilter(query, fields) {
  const queryWords = getSearchWords(query);
  if (!queryWords.length) return true;
  const fieldText = fields.map((field) => getSearchWords(field).join('')).join(' ');
  return queryWords.every((queryWord) => fieldText.includes(queryWord));
}

/** The custom elements a manifest declares — tag, attributes, CSS custom properties — in the shape the builder reads. */
export function mapToManifestElements(manifest) {
  const elements = [];
  for (const module of manifest?.modules ?? []) {
    for (const declaration of module.declarations ?? []) {
      if (!declaration.customElement || !declaration.tagName) continue;
      elements.push({
        tagName: declaration.tagName,
        attributes: (declaration.attributes ?? [])
          .filter((attribute) => attribute.name)
          .map((attribute) => ({
            name: attribute.name,
            typeText: attribute.type?.text ?? '',
            defaultText: attribute.default ?? null,
            description: attribute.description ?? '',
            isDeprecated: Boolean(attribute.deprecated),
          })),
        cssProperties: (declaration.cssProperties ?? [])
          .filter((property) => property.name)
          .map((property) => ({ name: property.name, defaultText: property.default ?? null, description: property.description ?? '' })),
      });
    }
  }
  return elements;
}

/** A type's text split on its top-level `|` (`Array<string | number> | string` → two parts). */
function splitTypeText(typeText) {
  const parts = [];
  const closingStack = [];
  let start = 0;
  for (let index = 0; index < typeText.length; index++) {
    const character = typeText[index];
    if (TYPE_OPENING_BRACKETS[character]) closingStack.push(TYPE_OPENING_BRACKETS[character]);
    else if (character === closingStack.at(-1)) closingStack.pop();
    else if (character === '|' && !closingStack.length) {
      parts.push(typeText.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(typeText.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

const getQuotedValue = (text) => {
  const match = text.match(QUOTED_LITERAL_PATTERN);
  return match ? (match[1] ?? match[2]) : null;
};

/** A manifest default (source text: `'badges'`, `true`, `20`) → the attribute text it stands for; null for none / null / undefined. */
export function parseDefaultText(defaultText) {
  if (defaultText === null || defaultText === undefined) return null;
  const text = String(defaultText).trim();
  if (text === '' || NULLISH_TYPE_PARTS.has(text)) return null;
  return getQuotedValue(text) ?? text;
}

/**
 * A manifest attribute → the control the builder shows for it:
 * `{ name, kind, defaultValue, options?, description, isDeprecated }`. A boolean's defaultValue is
 * true / false; a tristate's is ''; every other kind's is the default's text, or '' for none.
 */
export function mapToControlSpec(attribute) {
  const typeParts = splitTypeText(attribute.typeText ?? '');
  const valueParts = typeParts.filter((part) => !NULLISH_TYPE_PARTS.has(part));
  const isNullable = valueParts.length < typeParts.length;
  const defaultText = parseDefaultText(attribute.defaultText);
  const spec = { name: attribute.name, description: attribute.description ?? '', isDeprecated: Boolean(attribute.isDeprecated) };
  if (valueParts.length === 1 && valueParts[0] === 'boolean') {
    if (isNullable && defaultText === null) return { ...spec, kind: BUILDER_CONTROL_KINDS.tristate, defaultValue: '' };
    return { ...spec, kind: BUILDER_CONTROL_KINDS.boolean, defaultValue: defaultText === 'true' };
  }
  if (valueParts.length && valueParts.every((part) => getQuotedValue(part) !== null)) {
    const options = valueParts.map(getQuotedValue);
    const defaultValue = options.includes(defaultText) ? defaultText : '';
    return { ...spec, kind: BUILDER_CONTROL_KINDS.enum, options: defaultValue === '' ? ['', ...options] : options, defaultValue };
  }
  const defaultValue = defaultText ?? '';
  if (valueParts.length && valueParts.every((part) => part === 'number')) return { ...spec, kind: BUILDER_CONTROL_KINDS.number, defaultValue };
  if (valueParts.length && valueParts.every((part) => TEXT_TYPE_PARTS.has(part))) return { ...spec, kind: BUILDER_CONTROL_KINDS.text, defaultValue };
  return { ...spec, kind: BUILDER_CONTROL_KINDS.json, defaultValue };
}

/**
 * The grid's groups for one manifest element and the page's builder config: the page's groups in
 * its order, then every attribute it neither grouped nor excluded (one "Other" group — or, with
 * no groups at all, one open group of them all), and the CSS variables it offers. A name the
 * manifest doesn't have is the page's mistake: it throws, naming them, so a config can't drift.
 */
export function getBuilderGroups(manifestElement, { groups = [], excludedAttributes = [], cssVariables = [] } = {}, labels = { other: 'Other', all: 'Attributes' }) {
  const specByName = new Map(manifestElement.attributes.map((attribute) => [attribute.name, mapToControlSpec(attribute)]));
  const cssPropertyByName = new Map(manifestElement.cssProperties.map((property) => [property.name, property]));
  const listedNames = [...groups.flatMap((group) => group.attributes), ...excludedAttributes];
  const unknownNames = [...listedNames.filter((name) => !specByName.has(name)), ...cssVariables.filter((name) => !cssPropertyByName.has(name))];
  if (unknownNames.length) throw new Error(`kmwc: the builder names what <${manifestElement.tagName}>'s manifest doesn't have: ${unknownNames.join(', ')}`);
  const resolvedGroups = groups.map((group) => ({ title: group.title, isOpen: Boolean(group.isOpen), specs: group.attributes.map((name) => specByName.get(name)) }));
  const listedNameSet = new Set(listedNames);
  const otherSpecs = [...specByName.values()].filter((spec) => !listedNameSet.has(spec.name));
  if (otherSpecs.length) resolvedGroups.push({ title: groups.length ? labels.other : labels.all, isOpen: !groups.length, specs: otherSpecs });
  const cssVariableSpecs = cssVariables.map((name) => ({
    name,
    kind: BUILDER_CONTROL_KINDS.text,
    defaultValue: '',
    defaultHint: parseDefaultText(cssPropertyByName.get(name).defaultText) ?? '',
    description: cssPropertyByName.get(name).description,
    isDeprecated: false,
  }));
  return { groups: resolvedGroups, cssVariableSpecs };
}

/** What a control's value writes: the attribute's text, or null — no attribute (the value is the default). */
export function getAttributeText(spec, value) {
  if (spec.kind === BUILDER_CONTROL_KINDS.boolean) {
    if (Boolean(value) === spec.defaultValue) return null;
    return value ? '' : 'false';
  }
  const text = String(value ?? '');
  if (spec.kind !== BUILDER_CONTROL_KINDS.json && text.trim() === '') return null;
  if (text === '' || text === spec.defaultValue) return null;
  return text;
}

/** The control value an attribute's text means (the markup's start, or the element changing it itself). */
export function getControlValue(spec, attributeText) {
  if (spec.kind === BUILDER_CONTROL_KINDS.boolean) {
    return attributeText === null ? spec.defaultValue : !FALSE_ATTRIBUTE_TEXTS.has(attributeText.trim().toLowerCase());
  }
  if (attributeText === null) return spec.defaultValue;
  return attributeText;
}

const mapToAttributeValueText = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * The markup the reader copies: the tag with every attribute that isn't its default (in the
 * grid's order), the CSS variables as a `style`, and a script stub for each data property.
 * @param {{ tagName: string, attributes: Array<[string, string]>, cssVariables?: Array<[string, string]>, dataProperties?: string[], notes?: string[] }} markupSpec
 */
export function renderBuilderMarkup({ tagName, attributes, cssVariables = [], dataProperties = [], notes = [] }) {
  const lines = attributes.map(([name, text]) => (text === '' ? `${MARKUP_INDENT}${name}` : `${MARKUP_INDENT}${name}="${mapToAttributeValueText(text)}"`));
  if (cssVariables.length) lines.push(`${MARKUP_INDENT}style="${mapToAttributeValueText(cssVariables.map(([name, value]) => `${name}: ${value}`).join('; '))}"`);
  let markup = lines.length ? `<${tagName}\n${lines.join('\n')}>\n</${tagName}>` : `<${tagName}></${tagName}>`;
  if (dataProperties.length) {
    const assignments = dataProperties.map((property) => `${MARKUP_INDENT}element.${property} = [/* your data */];`);
    markup += `\n\n<script type="module">\n${MARKUP_INDENT}const element = document.querySelector('${tagName}');\n${assignments.join('\n')}\n</script>`;
  }
  if (notes.length) markup += `\n\n${notes.map((note) => `<!-- ${note.replace(/--/g, '- -')} -->`).join('\n')}`;
  return markup;
}

/** A preset as saved and exported: the control values, CSS variables and (optionally) the data's JSON text. */
export function createPreset({ tagName, name, attributes, cssVariables, data }) {
  return { format: BUILDER_PRESET_FORMAT, tagName, name, attributes, cssVariables, ...(data ? { data } : {}) };
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isControlValue = (value) => typeof value === 'string' || typeof value === 'boolean';

/**
 * An exported preset's text → the preset; throws an Error whose message the builder shows (not
 * JSON, not a preset, another component's). Names the manifest doesn't know are dropped and
 * listed in `unknownNames` — a preset saved by an older version of the component.
 */
export function parsePresetText(text, { tagName, attributeNames, cssVariableNames, dataProperties }) {
  let preset;
  try {
    preset = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(`not JSON (${error.message})`);
  }
  if (!isPlainObject(preset) || preset.format !== BUILDER_PRESET_FORMAT) throw new Error(`not a builder preset (no "format": "${BUILDER_PRESET_FORMAT}")`);
  if (preset.tagName !== tagName) throw new Error(`a preset for <${preset.tagName}>, not <${tagName}>`);
  const unknownNames = [];
  const pickKnown = (values, knownNames, isValid) =>
    Object.fromEntries(
      Object.entries(isPlainObject(values) ? values : {}).filter(([name, value]) => {
        const isKnown = knownNames.includes(name) && isValid(value);
        if (!isKnown) unknownNames.push(name);
        return isKnown;
      })
    );
  return {
    preset: {
      ...preset,
      name: typeof preset.name === 'string' ? preset.name : '',
      attributes: pickKnown(preset.attributes, attributeNames, isControlValue),
      cssVariables: pickKnown(preset.cssVariables, cssVariableNames, (value) => typeof value === 'string'),
      ...(preset.data ? { data: pickKnown(preset.data, dataProperties, (value) => typeof value === 'string') } : {}),
    },
    unknownNames,
  };
}
