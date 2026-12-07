/**
 * Value readouts — a `<pre>` that shows what a component holds, kept current, no
 * page script:
 *
 *   <pre data-kmwc-value-readout="picker" data-kmwc-property="selectedValue" data-kmwc-event="change"></pre>
 *
 * The readout shows the named element's property (default `value`) as pretty-printed
 * JSON, at first (once a custom element is defined), after each of its events
 * (space-separated, default `change`) and after a `data-kmwc-call` on it. A value that
 * isn't JSON (a function, a cycle) shows as text.
 */
import { CALL_DONE_EVENT, VALUE_READOUT_ATTRIBUTES } from './constants.js';

const DEFAULT_PROPERTY = 'value';
const DEFAULT_EVENTS = 'change';
const attachedReadouts = new WeakSet();

/** A value as the readout shows it: pretty-printed JSON, `undefined` spelled out, else its text. */
export function renderValueText(value) {
  if (value === undefined) return 'undefined';
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch (error) {
    // JSON.stringify's TypeError: a cycle or a BigInt — show the value's text instead.
    if (!(error instanceof TypeError)) throw error;
    return String(value);
  }
}

/** Keep every value readout under `root` current. Idempotent; a readout whose element is missing is skipped. */
export function attachValueReadouts(root = document) {
  for (const readout of root.querySelectorAll(`[${VALUE_READOUT_ATTRIBUTES.source}]`)) {
    if (attachedReadouts.has(readout)) continue;
    const sourceElement = document.getElementById(readout.getAttribute(VALUE_READOUT_ATTRIBUTES.source));
    if (!sourceElement) continue;
    attachedReadouts.add(readout);
    const propertyName = readout.getAttribute(VALUE_READOUT_ATTRIBUTES.property) || DEFAULT_PROPERTY;
    const eventNames = (readout.getAttribute(VALUE_READOUT_ATTRIBUTES.events) || DEFAULT_EVENTS).split(/\s+/).filter(Boolean);
    const renderReadout = () => {
      readout.textContent = renderValueText(sourceElement[propertyName]);
    };
    for (const eventName of [...eventNames, CALL_DONE_EVENT]) sourceElement.addEventListener(eventName, renderReadout);
    const tagName = sourceElement.localName;
    if (tagName.includes('-')) customElements.whenDefined(tagName).then(renderReadout);
    else renderReadout();
  }
}
