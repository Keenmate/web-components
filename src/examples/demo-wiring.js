/**
 * Demo wiring — what example pages used to write a script for, as markup:
 *
 *   <button data-kmwc-call="picker: open(); scrollToIndex(55)">Jump</button>
 *   <button data-kmwc-call="picker: getSelected()" data-kmwc-call-output="picked">Read</button>
 *   <label><input type="checkbox" data-kmwc-attribute="picker:multiple"> multiple</label>
 *   <select data-kmwc-attribute="picker:display-mode">…</select>
 *   <div class="log-panel" id="picker-log" data-kmwc-event-log="picker: change, open, close"></div>
 *   <button data-kmwc-clear="picker-log">Clear log</button>
 *
 * Each value starts with the target element's id and a colon.
 *
 * - `data-kmwc-call`: on click, the steps run in order on the target, each awaited (`open()`
 *   resolves before `scrollToIndex()` runs): `method(args)` calls a method, `property = value`
 *   sets a property. Arguments are literals — numbers, `true` / `false` / `null`, strings in
 *   single or double quotes, JSON arrays and objects — or `#<id>`, the value of that control at
 *   the click (a checkbox: checked; a radio: its group's checked value; a number / range: a
 *   number; else its text): `scrollToValue('7212', { "block": #scroll-block })`.
 *   `data-kmwc-call-output="<id>"` shows the last step's result there, as a value readout does;
 *   a `.log-panel` gets a line instead (the call and its result). The element's value readouts
 *   re-read after the steps (`kmwc-call-done`). A mistake (no such element,
 *   control or method, a step that isn't a call) throws with the attribute's text, so
 *   check-pages and the e2e guard report it.
 * - `data-kmwc-attribute`: an input / select / textarea sets the attribute on the target at
 *   once and on every `input` / `change` — the ones attachControlsPersistence replays too. A
 *   checkbox sets it to its `value` attribute (none: empty, a boolean attribute) when checked;
 *   unchecked it removes it, or sets `data-kmwc-unchecked`'s value (`multiple="false"`). A
 *   radio sets its value when it's the checked one; an empty value (text, select, radio)
 *   removes it. Several targets: `"<id>, <id>:<attribute>"`. Both ways: when the element
 *   changes the attribute itself (a component reflecting a click), the control follows.
 * - `data-kmwc-event-log`: a `.log-panel` gets a line per event (space- or comma-separated
 *   names) — the event's name and its `detail` (appendLogLine).
 * - `data-kmwc-clear`: on click, empties the element with that id (a log panel, a readout).
 * - `data-kmwc-reset`: on click, puts every control in its `.control-panel` (or in the element
 *   whose id it names) back to the value its markup started with and fires `input` / `change`, so
 *   the attributes, CSS variables and saved values follow.
 *
 * Calls and clears are one document listener, so markup added later works without a remount;
 * attribute controls and logs attach in mountExamplesKit() (call attachDemoWiring() again for
 * late markup — idempotent).
 */
import { CALL_DONE_EVENT, DEMO_WIRING_ATTRIBUTES } from './constants.js';
import { appendLogLine } from './log-line.js';
import { renderValueText } from './value-readout.js';

const EVENT_NAME_PATTERN = /^[\w:.-]+$/;
const CALL_STEP_PATTERN = /^([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)$/;
const SET_STEP_PATTERN = /^([A-Za-z_$][\w$]*)\s*=\s*([\s\S]+)$/;
const ATTRIBUTE_NAME_PATTERN = /^[A-Za-z][\w:.-]*$/;
const EVENT_NAMES_SEPARATOR = /[\s,]+/;
const CLOSING_BRACKETS = { '(': ')', '[': ']', '{': '}' };
const CONTROL_REFERENCE_PATTERN = /^#([A-Za-z][\w-]*)/;
/** The parsed form of a `#<id>` argument: an object with this one key, resolved at the click. */
export const CONTROL_REFERENCE_KEY = '#control';
const TARGET_IDS_SEPARATOR = /\s*,\s*/;
const LOG_PANEL_CLASS = 'log-panel';
const CONTROL_PANEL_SELECTOR = '.control-panel';
const FORM_CONTROL_SELECTOR = 'input, select, textarea';

const attachedControls = new WeakSet();
const attachedLogs = new WeakSet();
let isClickListenerAttached = false;

/** `"<id>: <rest>"` → { targetId, rest }; no id or colon is the page's mistake, named with the attribute. */
function parseTargetSpec(attributeName, text) {
  const colonIndex = text.indexOf(':');
  const targetId = colonIndex > 0 ? text.slice(0, colonIndex).trim() : '';
  if (!targetId) throw new Error(`kmwc: ${attributeName}="${text}" — expected "<element id>: …"`);
  return { targetId, rest: text.slice(colonIndex + 1).trim() };
}

/** Split `text` on `separator` outside quotes and brackets. */
function splitOutsideQuotes(text, separator) {
  const parts = [];
  const closingStack = [];
  let quote = null;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quote) {
      if (character === '\\') index++;
      else if (character === quote) quote = null;
    } else if (character === "'" || character === '"') quote = character;
    else if (CLOSING_BRACKETS[character]) closingStack.push(CLOSING_BRACKETS[character]);
    else if (character === closingStack.at(-1)) closingStack.pop();
    else if (character === separator && !closingStack.length) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** JS-style literals → JSON text: single-quoted strings become JSON strings, `#id` a control reference; the rest is kept. */
function mapToJsonText(literalText) {
  let jsonText = '';
  for (let index = 0; index < literalText.length; index++) {
    const character = literalText[index];
    const referenceMatch = character === '#' ? literalText.slice(index).match(CONTROL_REFERENCE_PATTERN) : null;
    if (referenceMatch) {
      jsonText += JSON.stringify({ [CONTROL_REFERENCE_KEY]: referenceMatch[1] });
      index += referenceMatch[0].length - 1;
      continue;
    }
    if (character !== "'" && character !== '"') {
      jsonText += character;
      continue;
    }
    let value = '';
    for (index++; index < literalText.length && literalText[index] !== character; index++) {
      value += literalText[index] === '\\' ? literalText[++index] : literalText[index];
    }
    jsonText += JSON.stringify(value);
  }
  return jsonText;
}

/**
 * `data-kmwc-call`'s text → { targetId, steps: [{ kind: 'call', name, args } | { kind: 'set', name, value }] }.
 * Throws on anything that isn't one of the two step shapes, or on an argument that isn't a literal.
 */
export function parseCallSpec(text) {
  const attributeName = DEMO_WIRING_ATTRIBUTES.call;
  const { targetId, rest } = parseTargetSpec(attributeName, text);
  const steps = splitOutsideQuotes(rest, ';').map((stepText) => {
    const callMatch = stepText.match(CALL_STEP_PATTERN);
    const setMatch = callMatch ? null : stepText.match(SET_STEP_PATTERN);
    if (!callMatch && !setMatch) throw new Error(`kmwc: ${attributeName}="${text}" — "${stepText}" is neither method(args) nor property = value`);
    try {
      return callMatch
        ? { kind: 'call', name: callMatch[1], args: JSON.parse(`[${mapToJsonText(callMatch[2])}]`) }
        : { kind: 'set', name: setMatch[1], value: JSON.parse(mapToJsonText(setMatch[2])) };
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new Error(`kmwc: ${attributeName}="${text}" — "${stepText}": arguments must be literals (numbers, true / false / null, quoted strings, JSON)`);
    }
  });
  if (!steps.length) throw new Error(`kmwc: ${attributeName}="${text}" — no steps after the colon`);
  return { targetId, steps };
}

/** The element a wiring attribute names; a missing one is the page's mistake. */
function getTarget(attributeName, text, targetId) {
  const target = document.getElementById(targetId);
  if (!target) throw new Error(`kmwc: ${attributeName}="${text}" — no element with id "${targetId}"`);
  return target;
}

const isControlReference = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && CONTROL_REFERENCE_KEY in value;

/** A control's value as a call argument: checked for a checkbox, the group's checked value for a radio, a number for number / range. */
function getControlArgumentValue(control) {
  if (control.type === 'checkbox') return control.checked;
  if (control.type === 'radio') {
    const scope = control.form ?? control.ownerDocument;
    const checkedRadio = [...scope.querySelectorAll('input[type="radio"]')].find((radio) => radio.name === control.name && radio.checked);
    return checkedRadio?.value ?? null;
  }
  if (control.type === 'number' || control.type === 'range') return Number.isNaN(control.valueAsNumber) ? null : control.valueAsNumber;
  return control.value;
}

/** Every `#id` in a step's arguments → that control's value now. */
function resolveControlReferences(value, text) {
  if (isControlReference(value)) return getControlArgumentValue(getTarget(DEMO_WIRING_ATTRIBUTES.call, text, value[CONTROL_REFERENCE_KEY]));
  if (Array.isArray(value)) return value.map((item) => resolveControlReferences(item, text));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveControlReferences(item, text)]));
  return value;
}

/** A call step as a log line names it: `scrollToValue("7212", {"block":"center"})`. */
const renderCallText = (name, args) => `${name}(${args.map((argument) => JSON.stringify(argument)).join(', ')})`;

/** Wait until a custom element's class is defined (its methods exist); a native element is ready. */
const whenDefined = (element) => (element.localName.includes('-') ? customElements.whenDefined(element.localName) : Promise.resolve());

/** Run a call button's steps in order, each awaited; show the last result when the button names an output. */
async function runCallButton(button) {
  const text = button.getAttribute(DEMO_WIRING_ATTRIBUTES.call);
  const { targetId, steps } = parseCallSpec(text);
  const target = getTarget(DEMO_WIRING_ATTRIBUTES.call, text, targetId);
  await whenDefined(target);
  let result;
  let lastStepText = '';
  for (const step of steps) {
    if (step.kind === 'set') {
      const value = resolveControlReferences(step.value, text);
      target[step.name] = value;
      result = value;
      lastStepText = `${step.name} = ${JSON.stringify(value)}`;
      continue;
    }
    if (typeof target[step.name] !== 'function') throw new Error(`kmwc: ${DEMO_WIRING_ATTRIBUTES.call}="${text}" — #${targetId} has no method ${step.name}()`);
    const args = resolveControlReferences(step.args, text);
    result = await target[step.name](...args);
    lastStepText = renderCallText(step.name, args);
  }
  target.dispatchEvent(new CustomEvent(CALL_DONE_EVENT));
  const outputId = button.getAttribute(DEMO_WIRING_ATTRIBUTES.callOutput);
  if (!outputId) return;
  const output = getTarget(DEMO_WIRING_ATTRIBUTES.callOutput, outputId, outputId);
  if (output.classList.contains(LOG_PANEL_CLASS)) appendLogLine(output, { name: lastStepText, detail: result });
  else output.textContent = renderValueText(result);
}

/** The one document listener for call and clear buttons (markup added later included). */
function handleWiringClick(event) {
  const callButton = event.target.closest?.(`[${DEMO_WIRING_ATTRIBUTES.call}]`);
  if (callButton) {
    // Rejections surface as unhandled — the page-error guard and check-pages report them.
    runCallButton(callButton);
    return;
  }
  const clearButton = event.target.closest?.(`[${DEMO_WIRING_ATTRIBUTES.clear}]`);
  if (clearButton) {
    const targetId = clearButton.getAttribute(DEMO_WIRING_ATTRIBUTES.clear);
    getTarget(DEMO_WIRING_ATTRIBUTES.clear, targetId, targetId).replaceChildren();
    return;
  }
  const resetButton = event.target.closest?.(`[${DEMO_WIRING_ATTRIBUTES.reset}]`);
  if (resetButton) resetControls(getResetScope(resetButton));
}

/** The controls a reset button puts back: those of the element it names, else of its control panel. */
function getResetScope(button) {
  const scopeId = button.getAttribute(DEMO_WIRING_ATTRIBUTES.reset);
  if (scopeId) return getTarget(DEMO_WIRING_ATTRIBUTES.reset, scopeId, scopeId);
  const panel = button.closest(CONTROL_PANEL_SELECTOR);
  if (!panel) throw new Error(`kmwc: ${DEMO_WIRING_ATTRIBUTES.reset} — the button is in no ${CONTROL_PANEL_SELECTOR}; name the element to reset`);
  return panel;
}

/** Every control back to its markup value, announced as the reader's change would be. */
function resetControls(scope) {
  for (const control of scope.querySelectorAll(FORM_CONTROL_SELECTOR)) {
    if (control.type === 'checkbox' || control.type === 'radio') control.checked = control.defaultChecked;
    else if (control.localName === 'select') for (const option of control.options) option.selected = option.defaultSelected;
    else control.value = control.defaultValue;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/** What a control sets: a string, null (remove the attribute), or undefined (leave it — an unchecked radio). */
function getControlAttributeValue(control) {
  if (control.type === 'checkbox') return control.checked ? (control.getAttribute('value') ?? '') : control.getAttribute(DEMO_WIRING_ATTRIBUTES.unchecked);
  if (control.type === 'radio' && !control.checked) return undefined;
  return control.value === '' ? null : control.value;
}

/** The attribute changed on the element (the component reflected it, a script set it): show it in the control. No event, so no loop. */
function syncControlFromAttribute(control, target, attributeName) {
  const value = target.getAttribute(attributeName);
  if (control.type === 'checkbox') control.checked = value !== null && value !== control.getAttribute(DEMO_WIRING_ATTRIBUTES.unchecked);
  else if (control.type === 'radio') control.checked = (value ?? '') === control.value;
  else if (control.value !== (value ?? '')) control.value = value ?? '';
}

function applyAttributeControl(control, target, attributeName) {
  const value = getControlAttributeValue(control);
  if (value === undefined) return;
  if (value === null) target.removeAttribute(attributeName);
  else target.setAttribute(attributeName, value);
}

/** Wire every attribute control and event log under `root`; one whose element is missing waits for a later call. */
export function attachDemoWiring(root = document) {
  if (!isClickListenerAttached) {
    document.addEventListener('click', handleWiringClick);
    isClickListenerAttached = true;
  }
  for (const control of root.querySelectorAll(`[${DEMO_WIRING_ATTRIBUTES.attribute}]`)) {
    if (!attachedControls.has(control)) reportMistakes(() => attachAttributeControl(control));
  }
  for (const panel of root.querySelectorAll(`[${DEMO_WIRING_ATTRIBUTES.eventLog}]`)) {
    if (!attachedLogs.has(panel)) reportMistakes(() => attachEventLog(panel));
  }
}

/** A page's wiring mistake is reported (check-pages, the e2e guard) without stopping the rest of the kit. */
function reportMistakes(callback) {
  try {
    callback();
  } catch (error) {
    reportError(error);
  }
}

/** An attribute control: set the attribute on each target now and on every input / change; follow it when a target changes it. */
function attachAttributeControl(control) {
  const text = control.getAttribute(DEMO_WIRING_ATTRIBUTES.attribute);
  const { targetId, rest: attributeName } = parseTargetSpec(DEMO_WIRING_ATTRIBUTES.attribute, text);
  if (!ATTRIBUTE_NAME_PATTERN.test(attributeName)) throw new Error(`kmwc: ${DEMO_WIRING_ATTRIBUTES.attribute}="${text}" — "${attributeName}" is not an attribute name`);
  const targets = targetId.split(TARGET_IDS_SEPARATOR).map((id) => document.getElementById(id));
  if (targets.includes(null)) return;
  attachedControls.add(control);
  const handleControlChange = () => targets.forEach((target) => applyAttributeControl(control, target, attributeName));
  control.addEventListener('input', handleControlChange);
  control.addEventListener('change', handleControlChange);
  handleControlChange();
  for (const target of targets) {
    new MutationObserver(() => syncControlFromAttribute(control, target, attributeName)).observe(target, { attributes: true, attributeFilter: [attributeName] });
  }
}

/** An event log: a line per named event of the target. */
function attachEventLog(panel) {
  const text = panel.getAttribute(DEMO_WIRING_ATTRIBUTES.eventLog);
  const { targetId, rest } = parseTargetSpec(DEMO_WIRING_ATTRIBUTES.eventLog, text);
  const eventNames = rest.split(EVENT_NAMES_SEPARATOR).filter(Boolean);
  if (!eventNames.length || !eventNames.every((eventName) => EVENT_NAME_PATTERN.test(eventName))) {
    throw new Error(`kmwc: ${DEMO_WIRING_ATTRIBUTES.eventLog}="${text}" — expected event names after the colon`);
  }
  const target = document.getElementById(targetId);
  if (!target) return;
  attachedLogs.add(panel);
  for (const eventName of eventNames) {
    target.addEventListener(eventName, (event) => appendLogLine(panel, { name: event.type, detail: event.detail ?? undefined }));
  }
}
