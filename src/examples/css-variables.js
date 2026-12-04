/**
 * CSS-variable controls for theming demos — declarative, no page script:
 *
 *   <input type="range" id="gap" min="0" max="32" value="8"
 *          data-kmwc-css-variable="--ms-gap" data-kmwc-css-unit="px" data-kmwc-css-target="#demo">
 *   <output for="gap"></output>
 *   <pre data-kmwc-css-variables-readout></pre>
 *   <button data-kmwc-css-variables-reset>Reset</button>
 *
 * An input sets its variable on the page (`:root`), or on the elements its
 * `data-kmwc-css-target` selector matches, on every `input` / `change` — also the
 * ones attachControlsPersistence replays on reload. An empty value removes the
 * variable (the component's default shows); `data-kmwc-css-start-is-default` keeps the start
 * value unapplied until the reader changes it (a colour input showing the default). `<output for>` shows the value; a
 * readout lists every variable the controls set, as CSS; a reset button puts each
 * control back to the value its markup started with and unloads a loaded font.
 *
 * Fonts: `<input data-kmwc-font-link="font-family-input-id">` takes a pasted
 * stylesheet URL or `<link>` tag; on change (or a `data-kmwc-font-link-load="<input id>"`
 * button) it loads the stylesheet, fills the named family input with the font's name,
 * and dispatches `kmwc-font-link-load` on `document` (`detail: { url, fontFamily }`) for a
 * component that has to import the font into its shadow root.
 */
import { CSS_VARIABLE_ATTRIBUTES, FONT_LINK_ELEMENT_ID, FONT_LINK_LOAD_EVENT } from './constants.js';

const ROOT_TARGET_LABEL = ':root';
const HREF_PATTERN = /href=["']([^"']+)["']/;
const GOOGLE_FONTS_FAMILY_PATTERN = /family=([^:&]+)/;
const FALLBACK_FONT_FAMILY = 'sans-serif';

const attachedElements = new WeakSet();
/** `data-kmwc-css-start-is-default` controls the reader has changed since the start (or the last reset). */
const changedControls = new WeakSet();
let isResetting = false;

/** The elements a control styles: its target selector's matches, else <html>. */
function getTargetElements(control) {
  const targetSelector = control.getAttribute(CSS_VARIABLE_ATTRIBUTES.target);
  return targetSelector ? [...document.querySelectorAll(targetSelector)] : [document.documentElement];
}

/** The control's value with its unit, '' when empty. */
function getDisplayedValue(control) {
  const value = control.type === 'checkbox' ? (control.checked ? control.value : '') : control.value.trim();
  return value === '' ? '' : `${value}${control.getAttribute(CSS_VARIABLE_ATTRIBUTES.unit) ?? ''}`;
}

/**
 * The value a control applies: its value with the unit, '' when the variable is removed (an empty
 * value, or a start-is-default control not changed yet). null for an unchecked radio — its group's
 * checked radio decides.
 */
function getAppliedValue(control) {
  if (control.type === 'radio' && !control.checked) return null;
  if (control.hasAttribute(CSS_VARIABLE_ATTRIBUTES.startIsDefault) && !changedControls.has(control)) return '';
  return getDisplayedValue(control);
}

/** Every control bound to a variable, in document order. */
const getVariableControls = () => [...document.querySelectorAll(`[${CSS_VARIABLE_ATTRIBUTES.variable}]`)];

/** The variables the controls set right now, as CSS: one block per target. */
export function renderCssVariablesText(controls = getVariableControls()) {
  const declarationsByTarget = new Map();
  for (const control of controls) {
    const value = getAppliedValue(control);
    if (!value) continue; // empty, or an unchecked radio
    const targetLabel = control.getAttribute(CSS_VARIABLE_ATTRIBUTES.target) || ROOT_TARGET_LABEL;
    const declarations = declarationsByTarget.get(targetLabel) ?? [];
    declarations.push(`  ${control.getAttribute(CSS_VARIABLE_ATTRIBUTES.variable)}: ${value};`);
    declarationsByTarget.set(targetLabel, declarations);
  }
  if (!declarationsByTarget.size) return `${ROOT_TARGET_LABEL} {\n  /* no overrides — the component defaults */\n}`;
  return [...declarationsByTarget].map(([targetLabel, declarations]) => `${targetLabel} {\n${declarations.join('\n')}\n}`).join('\n\n');
}

function renderReadouts() {
  const readoutText = renderCssVariablesText();
  for (const readout of document.querySelectorAll(`[${CSS_VARIABLE_ATTRIBUTES.readout}]`)) readout.textContent = readoutText;
}

/** The control's variable on its targets set to its value (removed when empty), and the value shown in its outputs. */
function reconcileControlVariable(control) {
  const variableName = control.getAttribute(CSS_VARIABLE_ATTRIBUTES.variable);
  const value = getAppliedValue(control);
  if (value === null) return;
  for (const target of getTargetElements(control)) {
    if (value) target.style.setProperty(variableName, value);
    else target.style.removeProperty(variableName);
  }
  if (control.id) {
    for (const output of document.querySelectorAll('output')) {
      if (output.htmlFor.contains(control.id)) output.textContent = getDisplayedValue(control) || '—';
    }
  }
}

function handleVariableInput(event) {
  const control = event.currentTarget;
  if (!isResetting) changedControls.add(control);
  reconcileControlVariable(control);
  renderReadouts();
}

/** Each control back to the value its markup started with, replayed through the page's own listeners. */
function handleResetClick() {
  const controls = getVariableControls();
  for (const control of controls) {
    if (control.type === 'checkbox' || control.type === 'radio') control.checked = control.defaultChecked;
    else control.value = control.defaultValue;
    changedControls.delete(control);
  }
  // Replayed for the page's listeners and controls persistence; a start-is-default control stays unset.
  isResetting = true;
  try {
    for (const control of controls) {
      if (control.type === 'radio' && !control.checked) continue;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
  } finally {
    isResetting = false;
  }
  // A loaded font goes too: its inputs empty, its <link> removed, an empty URL announced.
  const fontLinkInputs = [...document.querySelectorAll(`[${CSS_VARIABLE_ATTRIBUTES.fontLink}]`)];
  for (const fontLinkInput of fontLinkInputs) fontLinkInput.value = '';
  if (document.getElementById(FONT_LINK_ELEMENT_ID)) {
    document.getElementById(FONT_LINK_ELEMENT_ID).remove();
    document.dispatchEvent(new CustomEvent(FONT_LINK_LOAD_EVENT, { detail: { url: '', fontFamily: '' } }));
  }
}

/** `<link href="…">` or a bare URL → the URL. */
function getFontUrl(text) {
  return text.match(HREF_PATTERN)?.[1] ?? text.trim();
}

/** Attach the font link's stylesheet to <head>, fill its family input and announce it. */
function attachFontLink(fontLinkInput) {
  const url = getFontUrl(fontLinkInput.value);
  // Already loaded: the Load button's click follows the input's own `change` (it blurred).
  if (!url || document.getElementById(FONT_LINK_ELEMENT_ID)?.getAttribute('href') === url) return;
  document.getElementById(FONT_LINK_ELEMENT_ID)?.remove();
  const linkElement = document.createElement('link');
  linkElement.id = FONT_LINK_ELEMENT_ID;
  linkElement.rel = 'stylesheet';
  linkElement.href = url;
  document.head.append(linkElement);

  const familyName = url.match(GOOGLE_FONTS_FAMILY_PATTERN)?.[1];
  const fontFamily = familyName ? `'${decodeURIComponent(familyName.replace(/\+/g, ' '))}', ${FALLBACK_FONT_FAMILY}` : '';
  const familyInput = document.getElementById(fontLinkInput.getAttribute(CSS_VARIABLE_ATTRIBUTES.fontLink));
  if (familyInput && fontFamily) {
    familyInput.value = fontFamily;
    familyInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.dispatchEvent(new CustomEvent(FONT_LINK_LOAD_EVENT, { detail: { url, fontFamily } }));
}

/** Wire every CSS-variable control, readout, reset button and font link under `root`. Idempotent. */
export function attachCssVariableControls(root = document) {
  const attachOnce = (selector, attach) => {
    for (const element of root.querySelectorAll(selector)) {
      if (attachedElements.has(element)) continue;
      attachedElements.add(element);
      attach(element);
    }
  };
  attachOnce(`[${CSS_VARIABLE_ATTRIBUTES.variable}]`, (control) => {
    control.addEventListener('input', handleVariableInput);
    control.addEventListener('change', handleVariableInput);
    reconcileControlVariable(control);
  });
  attachOnce(`[${CSS_VARIABLE_ATTRIBUTES.reset}]`, (button) => button.addEventListener('click', handleResetClick));
  attachOnce(`[${CSS_VARIABLE_ATTRIBUTES.fontLink}]`, (input) => input.addEventListener('change', () => attachFontLink(input)));
  attachOnce(`[${CSS_VARIABLE_ATTRIBUTES.fontLinkLoad}]`, (button) =>
    button.addEventListener('click', () => {
      const fontLinkInput = document.getElementById(button.getAttribute(CSS_VARIABLE_ATTRIBUTES.fontLinkLoad));
      if (fontLinkInput) attachFontLink(fontLinkInput);
    })
  );
  renderReadouts();
}
