/**
 * `@keenmate/web-components-devkit/fixtures` — the module fixture pages (test/*.html) import.
 * Browser-safe: no `node:` imports. The rules are the rulebook's testing.md; the spec side
 * (loadFixture, getRecordedEvents, …) is `@keenmate/web-components-devkit/playwright`.
 *
 *     import { markFixtureReady, attachEventRecorder } from '@keenmate/web-components-devkit/fixtures';
 *     attachEventRecorder(document.getElementById('single'), ['change']);
 *     markFixtureReady();
 */
import { FIXTURE_PAGE_CONTRACT } from '../constants.js';

const RECORDED_DETAIL_MAX_DEPTH = 6;
const UNDEFINED_ELEMENT_SELECTOR = ':not(:defined)';
const DEFAULT_READY_TIMEOUT = 10_000;
// A core element held by a `defer` gate settles only once released (core's whenSettled()).
const DEFERRED_ATTRIBUTE = 'defer';

/** Order of every event and call recorded on this page — one timeline across both lists. */
let recordingOrder = 0;

/**
 * `window.fixture` — the page's one hooks object: `events`, `calls`, whatever the page adds.
 * A hooks object the page (or an init script) created itself gets the missing lists added.
 * The recorders are also reachable as `window.fixture.kit` (not enumerable), which is how the
 * spec-side helpers (attachEventRecorder on a locator, getProperty) use them.
 * `events`, `calls`, `clipboard` and `kit` are the devkit's: a page that put something else
 * there gets an error naming the key (markFixtureReady reports it as the page's error).
 */
export function ensureFixtureHooks() {
  const hooks = (window[FIXTURE_PAGE_CONTRACT.globalName] ??= {});
  for (const listName of FIXTURE_PAGE_CONTRACT.reservedListNames) {
    if (hooks[listName] !== undefined && !Array.isArray(hooks[listName])) {
      throw new Error(`window.${FIXTURE_PAGE_CONTRACT.globalName}.${listName} is the devkit's list — name the page's own hook differently`);
    }
  }
  hooks.events ??= [];
  hooks.calls ??= [];
  const kitDescriptor = Object.getOwnPropertyDescriptor(hooks, FIXTURE_PAGE_CONTRACT.kitName);
  if (kitDescriptor?.enumerable) {
    throw new Error(`window.${FIXTURE_PAGE_CONTRACT.globalName}.${FIXTURE_PAGE_CONTRACT.kitName} is the devkit's — name the page's own hook differently`);
  }
  if (!kitDescriptor) {
    Object.defineProperty(hooks, FIXTURE_PAGE_CONTRACT.kitName, {
      value: { attachEventRecorder, createCallRecorder, mapToSerializable },
      enumerable: false,
    });
  }
  return hooks;
}

/** Every element matching `selector`, in the document and in open shadow roots. */
function getDeepElements(selector, root = document) {
  const elements = [...root.querySelectorAll(selector)];
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) elements.push(...getDeepElements(selector, element.shadowRoot));
  }
  return elements;
}

function getUndefinedTagNames() {
  return new Set(getDeepElements(UNDEFINED_ELEMENT_SELECTOR).map((element) => element.localName).filter((tagName) => tagName.includes('-')));
}

/** Custom elements with a `whenSettled()` (every core element) that aren't held by a defer gate. */
function getSettleableElements() {
  return getDeepElements('*').filter(
    (element) => element.localName.includes('-') && typeof element.whenSettled === 'function' && !element.hasAttribute(DEFERRED_ATTRIBUTE)
  );
}

function waitForFrames(count) {
  return new Promise((resolve) => {
    const handleFrame = (remaining) => (remaining === 0 ? resolve() : requestAnimationFrame(() => handleFrame(remaining - 1)));
    handleFrame(count);
  });
}

/**
 * Tell the spec the page is ready: `<html data-fixture-ready>`, set once
 * - every custom element on the page (and in open shadow roots) is defined — pass
 *   `shouldAwaitDefinitions: false` for a page that keeps an element undefined on purpose;
 * - every element with a `whenSettled()` (core elements) has applied its inputs and built —
 *   elements with a `defer` attribute are skipped; `shouldAwaitSettled: false` skips all;
 * - two frames have rendered.
 * Call it after the page's own setup (options assigned, data fetched, recorders attached).
 * When that takes longer than `timeout` ms, the page sets `<html data-fixture-error="…">`
 * instead, naming what it waited for, and loadFixture fails with that message — as it does when
 * the page put its own value under a reserved `window.fixture` key (ensureFixtureHooks).
 *
 * @param {{ shouldAwaitDefinitions?: boolean, shouldAwaitSettled?: boolean, timeout?: number }} [config]
 */
export async function markFixtureReady({ shouldAwaitDefinitions = true, shouldAwaitSettled = true, timeout = DEFAULT_READY_TIMEOUT } = {}) {
  try {
    ensureFixtureHooks();
  } catch (error) {
    document.documentElement.setAttribute(FIXTURE_PAGE_CONTRACT.errorAttribute, error.message);
    return;
  }
  let waitingFor = '';
  const waitUntilReady = async () => {
    if (shouldAwaitDefinitions) {
      const tagNames = getUndefinedTagNames();
      waitingFor = `definition of ${[...tagNames].join(', ')}`;
      await Promise.all([...tagNames].map((tagName) => customElements.whenDefined(tagName)));
    }
    if (shouldAwaitSettled) {
      // Upgrades run on definition; the first build is staged on a microtask — let it start.
      await Promise.resolve();
      const elements = getSettleableElements();
      waitingFor = `whenSettled() of ${elements.map((element) => mapToSerializable(element)).join(', ')}`;
      await Promise.all(elements.map((element) => element.whenSettled()));
    }
    waitingFor = 'two animation frames';
    await waitForFrames(2);
    return true;
  };
  let timeoutId;
  const timedOut = new Promise((resolve) => {
    timeoutId = setTimeout(() => resolve(false), timeout);
  });
  const isReady = await Promise.race([waitUntilReady(), timedOut]);
  clearTimeout(timeoutId);
  if (isReady) document.documentElement.setAttribute(FIXTURE_PAGE_CONTRACT.readyAttribute, '');
  else document.documentElement.setAttribute(FIXTURE_PAGE_CONTRACT.errorAttribute, `not ready after ${timeout} ms — waiting for ${waitingFor}`);
}

/**
 * A value a spec can read through page.evaluate, which turns a Set, Map, File or Error into `{}`
 * on its own: a Set becomes an array, a Map an object, a File / Blob `{ name, size, type }`, an
 * Error `{ name, message }`, an AbortSignal `{ aborted, reason }`, an element `<tag#id>`, another
 * node `[#name]`, a function `[function name]`, an Event `{ type }`. Dates stay Dates. Deeper
 * than `maxDepth` levels a value becomes `[…]`; a value met again on the same path `[circular]`.
 *
 * @param {unknown} value
 * @param {{ maxDepth?: number }} [config]
 */
export function mapToSerializable(value, { maxDepth = RECORDED_DETAIL_MAX_DEPTH } = {}) {
  const ancestors = new Set();
  const mapValue = (item, depth) => {
    if (item === null || item === undefined || ['string', 'number', 'boolean'].includes(typeof item)) return item;
    if (typeof item === 'function') return `[function ${item.name || 'anonymous'}]`;
    if (typeof item === 'bigint' || typeof item === 'symbol') return String(item);
    if (item instanceof Element) return `<${item.localName}${item.id ? `#${item.id}` : ''}>`;
    if (item instanceof Node) return `[${item.nodeName}]`;
    if (item instanceof Date) return new Date(item);
    if (item instanceof Blob) return { name: item instanceof File ? item.name : undefined, size: item.size, type: item.type };
    if (item instanceof Error) return { name: item.name, message: item.message };
    if (item instanceof AbortSignal) return { aborted: item.aborted, reason: mapValue(item.reason, depth + 1) };
    if (item instanceof Event) return { type: item.type };
    if (item === window) return '[window]';
    if (depth >= maxDepth) return '[…]';
    if (ancestors.has(item)) return '[circular]';
    ancestors.add(item);
    const entries =
      item instanceof Map ? [...item].map(([key, entry]) => [String(key), entry]) : Array.isArray(item) || item instanceof Set ? null : Object.entries(item);
    const mapped = entries
      ? Object.fromEntries(entries.map(([key, entry]) => [key, mapValue(entry, depth + 1)]))
      : [...item].map((entry) => mapValue(entry, depth + 1));
    ancestors.delete(item);
    return mapped;
  };
  return mapValue(value, 0);
}

/** The log `<pre data-testid="…-log">`: the one named `logTestId`, else the page's first; null when none. */
function getEventLog(logTestId) {
  if (logTestId) return document.querySelector(`[data-testid="${logTestId}"]`);
  return document.querySelector(`pre[data-testid$="${FIXTURE_PAGE_CONTRACT.logTestIdSuffix}"]`);
}

function appendLogLine(line, logTestId) {
  const eventLog = getEventLog(logTestId);
  if (eventLog) eventLog.textContent += `${line}\n`;
}

/** `name: detail` — a string detail as it is, anything else as JSON; just `name` without a detail. */
function renderLogLine(name, detail) {
  if (detail === undefined || detail === null) return name;
  return `${name}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
}

/**
 * Record `eventNames` fired on `element` (an element, `document` or `window`). Each event goes
 * to `window.fixture.events` as `{ name, target, currentTarget, detail, bubbles, composed, order }`
 * — `target` is what dispatched it (`<tag#id>`), `currentTarget` where the recorder listens,
 * `order` its place in the one timeline shared with the call recorders — and, when the page has
 * a log, is printed there as `name: detail`. Returns a function that detaches the listeners.
 *
 * `config.mapDetail(detail, event)` replaces what is recorded and printed: a projection that
 * keeps a big detail readable (`(detail) => detail.file.name`), or a fact only true at dispatch
 * time (`() => element.selectedValue`). `config.logTestId` picks the log on a page with several;
 * `config.shouldPrintToLog: false` records without printing (a log the spec reads line by line);
 * `config.renderLogLine(name, detail)` writes the log line itself (a suite whose specs read an
 * older `name:detail` format).
 *
 * @param {EventTarget} element
 * @param {string[]} eventNames
 * @param {{ mapDetail?: (detail: unknown, event: Event) => unknown, logTestId?: string, shouldPrintToLog?: boolean, renderLogLine?: (name: string, detail: unknown) => string }} [config]
 */
export function attachEventRecorder(element, eventNames, { mapDetail, logTestId, shouldPrintToLog = true, renderLogLine: renderLine = renderLogLine } = {}) {
  const hooks = ensureFixtureHooks();
  const currentTarget = mapToSerializable(element);
  const handleEvent = (event) => {
    const detail = mapToSerializable(mapDetail ? mapDetail(event.detail, event) : event.detail);
    hooks.events.push({
      name: event.type,
      target: mapToSerializable(event.target),
      currentTarget,
      detail,
      bubbles: event.bubbles,
      composed: event.composed,
      order: ++recordingOrder,
    });
    if (shouldPrintToLog) appendLogLine(renderLine(event.type, detail), logTestId);
  };
  for (const eventName of eventNames) element.addEventListener(eventName, handleEvent);
  return () => {
    for (const eventName of eventNames) element.removeEventListener(eventName, handleEvent);
  };
}

/**
 * A callback that records its calls in `window.fixture.calls` as `{ name, args, order }` (and on
 * the page's log), then returns what `implementation` returns — for callback properties
 * (`onBeforeX`, renderers) a spec asserts were called. `order` is shared with the event
 * recorders, so a spec can assert "callback, then event". `config.mapArgs(...args)` replaces
 * the recorded arguments (an array) — e.g. a file name instead of the File; `config.shouldPrintToLog:
 * false` keeps the calls out of the page's log.
 *
 * @template {(...args: any[]) => any} T
 * @param {string} name
 * @param {T} [implementation]
 * @param {{ mapArgs?: (...args: Parameters<T>) => unknown[], logTestId?: string, shouldPrintToLog?: boolean }} [config]
 */
export function createCallRecorder(name, implementation, { mapArgs, logTestId, shouldPrintToLog = true } = {}) {
  const hooks = ensureFixtureHooks();
  return (...args) => {
    const recordedArgs = mapToSerializable(mapArgs ? mapArgs(...args) : args);
    hooks.calls.push({ name, args: recordedArgs, order: ++recordingOrder });
    if (shouldPrintToLog) appendLogLine(`${name}(${recordedArgs.map((arg) => JSON.stringify(arg) ?? 'undefined').join(', ')})`, logTestId);
    return implementation?.(...args);
  };
}
