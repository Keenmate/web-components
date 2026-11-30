/**
 * Spec-side helpers for fixture pages (rulebook testing.md): open a page and wait for its ready
 * signal, read what the page recorded, drive an element's properties and methods. The page
 * side is `@keenmate/web-components-devkit/fixtures`.
 */
import { FIXTURE_PAGE_CONTRACT } from '../constants.js';

const URL_SUFFIX_PATTERN = /(?=[?#])/;

/** `'selection'` → `/test/selection.html`; a query or hash is kept; a path starting with `/` is taken as-is. */
export function getFixtureUrl(area) {
  const [path, ...suffixParts] = area.split(URL_SUFFIX_PATTERN);
  const pagePath = path.startsWith('/') ? path : `${FIXTURE_PAGE_CONTRACT.pagesPath}${path}`;
  return `${pagePath.endsWith('.html') ? pagePath : `${pagePath}.html`}${suffixParts.join('')}`;
}

/**
 * Wait for the fixture page's ready signal (`<html data-fixture-ready>`, set by its
 * markFixtureReady()) — after loadFixture's navigation, or after a reload. Fails with the page's
 * own message when markFixtureReady() timed out (`<html data-fixture-error>`).
 *
 * @param {import('@playwright/test').Page} page
 */
export async function waitForFixtureReady(page) {
  const { readyAttribute, errorAttribute } = FIXTURE_PAGE_CONTRACT;
  const root = page.locator(`html[${readyAttribute}], html[${errorAttribute}]`);
  await root.waitFor({ state: 'attached' });
  const errorText = await root.getAttribute(errorAttribute);
  if (errorText !== null) throw new Error(`fixture page ${page.url()}: ${errorText}`);
}

/**
 * Open a fixture page and wait for its ready signal. Returns the navigation response.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} area
 */
export async function loadFixture(page, area) {
  const response = await page.goto(getFixtureUrl(area));
  await waitForFixtureReady(page);
  return response;
}

/** `'<tag#id>'` as recorded, or `'#id'` for any tag with that id. */
function isSameElement(recorded, wanted) {
  return wanted.startsWith('#') ? recorded.endsWith(`${wanted}>`) : recorded === wanted;
}

/**
 * The events the page's recorders recorded — all, those named `filter`, or those matching a
 * `{ name, currentTarget, target }` filter (`currentTarget: '#single'`: what the recorder on
 * #single stored, not a document recorder's copy of the same event).
 *
 * @param {import('@playwright/test').Page} page
 * @param {string | { name?: string, currentTarget?: string, target?: string }} [filter]
 */
export async function getRecordedEvents(page, filter) {
  const events = await page.evaluate((globalName) => window[globalName]?.events ?? [], FIXTURE_PAGE_CONTRACT.globalName);
  const { name, currentTarget, target } = typeof filter === 'string' ? { name: filter } : (filter ?? {});
  return events.filter(
    (event) =>
      (name === undefined || event.name === name) &&
      (currentTarget === undefined || isSameElement(event.currentTarget, currentTarget)) &&
      (target === undefined || isSameElement(event.target, target))
  );
}

/** The calls the page's createCallRecorder() callbacks recorded, optionally only those named `name`. */
export async function getRecordedCalls(page, name) {
  const calls = await page.evaluate((globalName) => window[globalName]?.calls ?? [], FIXTURE_PAGE_CONTRACT.globalName);
  return name === undefined ? calls : calls.filter((call) => call.name === name);
}

/** Events and calls in the order they happened, each with `kind: 'event' | 'call'`. */
export async function getRecordedTimeline(page) {
  const [events, calls] = await Promise.all([getRecordedEvents(page), getRecordedCalls(page)]);
  return [...events.map((event) => ({ kind: 'event', ...event })), ...calls.map((call) => ({ kind: 'call', ...call }))].sort(
    (first, second) => first.order - second.order
  );
}

/**
 * The timeline (getRecordedTimeline) as one label per step — "callback, then event" reads as
 * `['onBeforeOpen', 'open event']`. `mapEntry(entry)` writes a label of its own (a call's argument,
 * the event's `currentTarget`).
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ mapEntry?: (entry: { kind: 'event' | 'call', name: string, [key: string]: unknown }) => string }} [config]
 */
export async function getRecordedSteps(page, { mapEntry = (entry) => (entry.kind === 'call' ? entry.name : `${entry.name} event`) } = {}) {
  return (await getRecordedTimeline(page)).map(mapEntry);
}

/**
 * The element that really has focus — `document.activeElement` followed down through open shadow
 * roots — as `{ tagName, id, className, text }` (lower-case tag, trimmed text), or null on the body.
 *
 * @param {import('@playwright/test').Page} page
 */
export function getFocusedElement(page) {
  return page.evaluate(() => {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    if (!element || element === document.body) return null;
    return { tagName: element.localName, id: element.id, className: typeof element.className === 'string' ? element.className : '', text: (element.textContent ?? '').trim() };
  });
}

/** Forget what was recorded so far — events, calls and the page's log text — e.g. after a setup step that fires events. */
export async function clearRecordings(page) {
  await page.evaluate(({ globalName, logTestIdSuffix }) => {
    const hooks = window[globalName];
    if (hooks) {
      hooks.events = [];
      hooks.calls = [];
    }
    for (const eventLog of document.querySelectorAll(`pre[data-testid$="${logTestIdSuffix}"]`)) eventLog.textContent = '';
  }, FIXTURE_PAGE_CONTRACT);
}

/** The lines of the page's `<pre data-testid="<area>-log">` (empty lines dropped). */
export async function getLogLines(page, area) {
  const logText = (await page.getByTestId(`${area}${FIXTURE_PAGE_CONTRACT.logTestIdSuffix}`).textContent()) ?? '';
  return logText.split('\n').filter(Boolean);
}

/** Deep enough for a component's data (tree nodes, rows); the recorders' 6 keeps event payloads small. */
const PROPERTY_MAX_DEPTH = 32;

/**
 * An element property, made serializable in the page by the fixture module's mapToSerializable
 * (a Set arrives as an array, a File as `{ name, size, type }` — page.evaluate alone turns them
 * into `{}`). On a page without the fixture module the value is returned as page.evaluate sees it.
 */
export function getProperty(locator, propertyName) {
  return locator.evaluate(
    (element, [name, { globalName, kitName }, maxDepth]) => {
      const kit = window[globalName]?.[kitName];
      return kit ? kit.mapToSerializable(element[name], { maxDepth }) : element[name];
    },
    [propertyName, FIXTURE_PAGE_CONTRACT, PROPERTY_MAX_DEPTH]
  );
}

/** Set an element property, then wait for its `whenSettled()` when it has one (core elements). */
export async function setProperty(locator, propertyName, value) {
  await locator.evaluate(async (element, [name, propertyValue]) => {
    element[name] = propertyValue;
    if (typeof element.whenSettled === 'function') await element.whenSettled();
  }, [propertyName, value]);
}

/** Set an element attribute (`null` removes it), then wait for its `whenSettled()` when it has one. */
export async function setAttribute(locator, attributeName, value) {
  await locator.evaluate(async (element, [name, attributeValue]) => {
    if (attributeValue === null) element.removeAttribute(name);
    else element.setAttribute(name, String(attributeValue));
    if (typeof element.whenSettled === 'function') await element.whenSettled();
  }, [attributeName, value]);
}

/** Call an element method and return its awaited result, made serializable like getProperty's. */
export function callMethod(locator, methodName, ...args) {
  return locator.evaluate(
    async (element, [name, methodArgs, { globalName, kitName }, maxDepth]) => {
      const result = await element[name](...methodArgs);
      const kit = window[globalName]?.[kitName];
      return kit ? kit.mapToSerializable(result, { maxDepth }) : result;
    },
    [methodName, args, FIXTURE_PAGE_CONTRACT, PROPERTY_MAX_DEPTH]
  );
}

/**
 * Start recording events from a spec — the page-side attachEventRecorder for an element a test
 * creates or a listener only one test needs. A Locator records on its element, a Page on
 * `document`. Records land in `window.fixture.events` like the page's own; the page must have
 * loaded the fixture module (every fixture page does, through markFixtureReady).
 *
 * `mapDetail(detail, event)` projects what is recorded, as on the page — a fact the serialized
 * detail loses (a getter, a non-enumerable `controller`). It is sent as its source, like an init
 * script: it can't close over spec variables.
 *
 * @param {import('@playwright/test').Locator | import('@playwright/test').Page} target
 * @param {string[]} eventNames
 * @param {{ logTestId?: string, shouldPrintToLog?: boolean, mapDetail?: (detail: any, event: Event) => unknown }} [config]
 */
export async function attachEventRecorder(target, eventNames, { logTestId, shouldPrintToLog = true, mapDetail } = {}) {
  const isPage = 'goto' in target;
  const elementLocator = isPage ? target.locator(':root') : target;
  await elementLocator.evaluate(
    (element, [names, recorderLogTestId, isPrinting, mapDetailSource, isDocument, { globalName, kitName }]) => {
      const kit = window[globalName]?.[kitName];
      if (!kit) throw new Error('attachEventRecorder: the page has not loaded @keenmate/web-components-devkit/fixtures (markFixtureReady)');
      const mapDetail = mapDetailSource ? new Function(`return (${mapDetailSource});`)() : undefined;
      kit.attachEventRecorder(isDocument ? document : element, names, { logTestId: recorderLogTestId, shouldPrintToLog: isPrinting, mapDetail });
    },
    [eventNames, logTestId, shouldPrintToLog, mapDetail?.toString(), isPage, FIXTURE_PAGE_CONTRACT]
  );
}

/**
 * Record a callback property from a spec: sets `element[propertyName]` to the page-side
 * createCallRecorder(propertyName) — calls land in `window.fixture.calls` (getRecordedCalls,
 * getRecordedTimeline) with the arguments made serializable. `returnValue` is what the callback
 * returns (a `before*` veto: `false`); without it, undefined. `mapArgs(...args)` returns the
 * arguments to record (sent as source, like attachEventRecorder's mapDetail).
 *
 * @param {import('@playwright/test').Locator} locator
 * @param {string} propertyName
 * @param {{ returnValue?: unknown, logTestId?: string, shouldPrintToLog?: boolean, mapArgs?: (...args: any[]) => unknown[] }} [config]
 */
export async function attachCallRecorder(locator, propertyName, { returnValue, logTestId, shouldPrintToLog = true, mapArgs } = {}) {
  await locator.evaluate(
    (element, [name, result, recorderLogTestId, isPrinting, mapArgsSource, { globalName, kitName }]) => {
      const kit = window[globalName]?.[kitName];
      if (!kit) throw new Error('attachCallRecorder: the page has not loaded @keenmate/web-components-devkit/fixtures (markFixtureReady)');
      const mapArgs = mapArgsSource ? new Function(`return (${mapArgsSource});`)() : undefined;
      element[name] = kit.createCallRecorder(name, () => result, { logTestId: recorderLogTestId, shouldPrintToLog: isPrinting, mapArgs });
    },
    [propertyName, returnValue, logTestId, shouldPrintToLog, mapArgs?.toString(), FIXTURE_PAGE_CONTRACT]
  );
}

/**
 * Run `script` in every page of `page` before the page's own scripts, with the page's
 * `window.fixture` (created here; the page's ensureFixtureHooks() keeps it) and `arg` — for a
 * hook a test needs before load: a spy on a prototype, a list the spy fills. `script` is sent as
 * its source, like page.addInitScript's, so it can't close over spec variables; pass them in
 * `arg` (JSON-serializable).
 *
 * @template TArg
 * @param {import('@playwright/test').Page} page
 * @param {(hooks: Record<string, any>, arg: TArg) => void} script
 * @param {TArg} [arg]
 */
export async function attachFixtureInitScript(page, script, arg) {
  const { globalName } = FIXTURE_PAGE_CONTRACT;
  await page.addInitScript({ content: `(${script})((window.${globalName} ??= {}), ${JSON.stringify(arg ?? null)});` });
}

/**
 * Replace the clipboard in every page of `page` with a recorder: what a copy button writes —
 * through `navigator.clipboard.writeText` or the `document.execCommand('copy')` fallback (the
 * selected text) — lands in `window.fixture.clipboard` (read it with getClipboardText), and
 * `readText` returns the last text. Works the same in Chromium, Firefox and WebKit (no clipboard
 * permissions, which only Chromium grants), and parallel workers never race on the real OS
 * clipboard. With `shouldFail` (or setClipboardFailing later) writes reject and execCommand
 * returns false — for a component's "copy failed" path. `shouldFail` may also name the APIs that
 * fail (`['writeText']`: the async API rejects, the `execCommand('copy')` fallback still records —
 * a component's fallback path). The stubs stay writable, so a test may still replace one. Call it
 * before the page loads.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{ shouldFail?: boolean | Array<'writeText' | 'readText' | 'execCommand'> }} [config]
 */
export async function attachClipboardRecorder(page, { shouldFail = false } = {}) {
  await page.addInitScript(
    ([globalName, failingAtStart]) => {
      // Read the hooks at call time: a page may replace window.fixture after this script ran.
      const getHooks = () => {
        const hooks = (window[globalName] ??= {});
        hooks.clipboard ??= [];
        return hooks;
      };
      // true / false for every API, or the list of APIs that fail.
      const isFailing = (apiName) => {
        const failing = getHooks().isClipboardFailing ?? failingAtStart;
        return Array.isArray(failing) ? failing.includes(apiName) : Boolean(failing);
      };
      getHooks();
      const recordText = (text) => {
        if (isFailing('writeText')) return Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
        getHooks().clipboard.push(String(text));
        return Promise.resolve();
      };
      const readText = () =>
        isFailing('readText') ? Promise.reject(new DOMException('Read permission denied.', 'NotAllowedError')) : Promise.resolve(getHooks().clipboard.at(-1) ?? '');
      const stub = { value: undefined, writable: true, configurable: true };
      if (navigator.clipboard) {
        Object.defineProperty(navigator.clipboard, 'writeText', { ...stub, value: recordText });
        Object.defineProperty(navigator.clipboard, 'readText', { ...stub, value: readText });
      } else {
        Object.defineProperty(navigator, 'clipboard', { ...stub, value: { writeText: recordText, readText } });
      }
      const runCommand = document.execCommand.bind(document);
      Object.defineProperty(document, 'execCommand', {
        ...stub,
        value: (commandId, ...commandArgs) => {
          if (String(commandId).toLowerCase() !== 'copy') return runCommand(commandId, ...commandArgs);
          if (isFailing('execCommand')) return false;
          // A text field's selection isn't in getSelection() in every engine — read it from the field.
          const field = document.activeElement;
          const isTextField = field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement;
          getHooks().clipboard.push(isTextField ? field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? field.value.length) : String(document.getSelection()));
          return true;
        },
      });
    },
    [FIXTURE_PAGE_CONTRACT.globalName, shouldFail]
  );
}

/** Make the clipboard recorder's writes (and reads) fail from now on — or succeed again; a list fails only those APIs (`['writeText']`). */
export async function setClipboardFailing(page, isFailing) {
  await page.evaluate(([globalName, isFailingNow]) => {
    window[globalName].isClipboardFailing = isFailingNow;
  }, [FIXTURE_PAGE_CONTRACT.globalName, isFailing]);
}

/** The last text written through the clipboard recorder (attachClipboardRecorder), or null. */
export function getClipboardText(page) {
  return page.evaluate((globalName) => window[globalName]?.clipboard?.at(-1) ?? null, FIXTURE_PAGE_CONTRACT.globalName);
}
