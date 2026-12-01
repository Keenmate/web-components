/** One event recorded by a recorder (`attachEventRecorder()`, page or spec side). */
export interface RecordedEvent<TDetail = unknown> {
  name: string;
  /** `<tag#id>` of what dispatched the event. */
  target: string;
  /** `<tag#id>` (or `[#document]`, `[window]`) of where the recorder listens. */
  currentTarget: string;
  /** The event's detail, made serializable — or what the recorder's `mapDetail` returned. */
  detail: TDetail;
  bubbles: boolean;
  composed: boolean;
  /** Place in the page's one timeline of events and calls. */
  order: number;
}

/** One call recorded by a `createCallRecorder()` callback. */
export interface RecordedCall<TArgs extends unknown[] = unknown[]> {
  name: string;
  args: TArgs;
  /** Place in the page's one timeline of events and calls. */
  order: number;
}

export type ClipboardApiName = 'writeText' | 'readText' | 'execCommand';

export interface FixtureHooks {
  /** Events recorded by `attachEventRecorder()`. */
  events: RecordedEvent[];
  /** Calls recorded by `createCallRecorder()` callbacks. */
  calls: RecordedCall[];
  /** Texts written by copy buttons, when the spec attached the clipboard recorder. */
  clipboard?: string[];
  /** Set by the spec's clipboard recorder: every clipboard call fails while true, a list fails only those. */
  isClipboardFailing?: boolean | ClipboardApiName[];
  [hookName: string]: unknown;
}

declare global {
  interface Window {
    /** The fixture page's hooks (rulebook testing.md → "Page hooks"). */
    fixture?: FixtureHooks;
  }
}

/** `window.fixture`, created on first use; a hooks object the page made itself gets the missing lists. Throws when `events`, `calls`, `clipboard` or `kit` holds the page's own value. */
export function ensureFixtureHooks(): FixtureHooks;

export interface FixtureReadyConfig {
  /** Wait for every custom element on the page to be defined (default true). */
  shouldAwaitDefinitions?: boolean;
  /** Wait for `whenSettled()` of every element that has one, except `defer`red ones (default true). */
  shouldAwaitSettled?: boolean;
  /** Give up after this many ms and set `<html data-fixture-error>` instead (default 10 000). */
  timeout?: number;
}

/**
 * Set `<html data-fixture-ready>` once every custom element on the page is defined, every core
 * element has settled and two frames have rendered.
 */
export function markFixtureReady(config?: FixtureReadyConfig): Promise<void>;

export interface EventRecorderConfig {
  /** What to record and print instead of the event's detail (a projection, or a fact at dispatch time). */
  mapDetail?: (detail: any, event: Event) => unknown;
  /** The log to print to, on a page with several (`data-testid`); default: the page's first `-log`. */
  logTestId?: string;
  /** Print each event to the log (default true); false records only — for a log the spec reads line by line. */
  shouldPrintToLog?: boolean;
  /** The log line for one event; default `name: detail` (a string detail bare, anything else JSON). */
  renderLogLine?: (name: string, detail: unknown) => string;
}

/**
 * Record `eventNames` on `element` (or `document` / `window`) into `window.fixture.events`
 * (and the page's log when there is one). Returns a detach function.
 */
export function attachEventRecorder(element: EventTarget, eventNames: string[], config?: EventRecorderConfig): () => void;

/** A callback that records its calls in `window.fixture.calls`, then returns `implementation`'s result. */
export function createCallRecorder<T extends (...args: any[]) => any>(
  name: string,
  implementation?: T,
  config?: { mapArgs?: (...args: Parameters<T>) => unknown[]; logTestId?: string; shouldPrintToLog?: boolean }
): (...args: Parameters<T>) => ReturnType<T> | undefined;

/** A value page.evaluate can return: Set → array, Map → object, File → `{ name, size, type }`, elements → `<tag#id>`, functions → their name, depth-limited. */
export function mapToSerializable(value: unknown, config?: { maxDepth?: number }): unknown;
