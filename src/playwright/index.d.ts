import type { Locator, Page, PlaywrightTestConfig, Project, Response, TestType, PlaywrightTestArgs, PlaywrightTestOptions, PlaywrightWorkerArgs, PlaywrightWorkerOptions, Expect } from '@playwright/test';
import type { ClipboardApiName, RecordedCall, RecordedEvent } from '../fixtures/index.js';

/** What the recorders write — declared once, by the page side (/fixtures). */
export type { ClipboardApiName, RecordedCall, RecordedEvent };

export type {
  Browser,
  BrowserContext,
  ConsoleMessage,
  ElementHandle,
  Expect,
  Frame,
  FrameLocator,
  JSHandle,
  Locator,
  Page,
  PlaywrightTestConfig,
  Project,
  Request,
  Response,
  Route,
  TestInfo,
} from '@playwright/test';

export interface PlaywrightPresetConfig extends Omit<PlaywrightTestConfig, 'projects' | 'use' | 'webServer'> {
  /** Component root; defaults to `process.cwd()`. */
  root?: string;
  /** Replaces the default projects (chromium, firefox, webkit — plus the touch pair with `hasTouchProjects`). */
  projects?: Project[];
  /** Adds `touch-chromium` (Pixel 7) and `touch-webkit` (iPhone 14), which run only `*.touch.spec.ts`. */
  hasTouchProjects?: boolean;
  /** Merged over the default `use` (baseURL is http://127.0.0.1:<kmwc.ports.dev>); takes the base test's options too. */
  use?: PlaywrightTestConfig<Partial<BaseTestOptions>>['use'];
  /** Merged over the default webServer (`npm run dev` on kmwc.ports.dev); an array replaces it. */
  webServer?: Partial<NonNullable<Exclude<PlaywrightTestConfig['webServer'], unknown[]>>> | PlaywrightTestConfig['webServer'];
}

export function definePlaywrightConfig(presetConfig?: PlaywrightPresetConfig): PlaywrightTestConfig;
export function getDefaultProjects(playwrightDevices: typeof import('@playwright/test').devices, config?: { hasTouchProjects?: boolean }): Project[];
export const devices: typeof import('@playwright/test').devices;
export const TOUCH_SPEC_PATTERN: string;
/** The host the dev / preview servers bind and the preset targets (`127.0.0.1`). */
export const DEV_SERVER_HOST: string;

// ── The base test ────────────────────────────────────────────────────────────

export interface RecordedConsoleMessage {
  type: string;
  text: string;
}

export interface BaseTestFixtures {
  /** Uncaught page errors; the test fails when it isn't empty at the end. A provoked one is taken out with expectPageErrors. */
  pageErrors: string[];
  /** `console.error` texts and failed requests of the page (`HTTP 404: <url>`, `request failed: <url> (…)`; a made-up `*.test` / `*.invalid` host's failure excluded); the test fails when it isn't empty at the end. A provoked one is taken out with expectConsoleErrors. */
  consoleErrors: string[];
  /** Console messages of the page, in order. */
  consoleMessages: RecordedConsoleMessage[];
}

export interface BaseTestOptions {
  /** Fix every page's clock at this instant (`page.clock.setFixedTime`) — for date-dependent components. */
  fixedTime: string | number | Date | undefined;
  /** Page errors the guard lets pass (matched against the message) — a browser's own noise only, with a comment why. */
  ignoredPageErrors: RegExp[];
  /** Console errors the guard lets pass (matched against the text) — a browser's own noise only, with a comment why. */
  ignoredConsoleErrors: RegExp[];
  /** `*.test` URLs load (200, an empty body of the extension's type) — for a test that needs the load to succeed. Off by default: a route turns the page's HTTP cache off. */
  shouldServeTestHosts: boolean;
}

export const test: TestType<PlaywrightTestArgs & PlaywrightTestOptions & BaseTestFixtures & BaseTestOptions, PlaywrightWorkerArgs & PlaywrightWorkerOptions>;
export const expect: Expect<{}>;

// ── Fixture pages ────────────────────────────────────────────────────────────

export type RecordedTimelineEntry = ({ kind: 'event' } & RecordedEvent) | ({ kind: 'call' } & RecordedCall);

/** `'selection'` → `/test/selection.html` (a query or hash kept; a path starting with `/` taken as-is). */
export function getFixtureUrl(area: string): string;
/** Wait for `<html data-fixture-ready>` (e.g. after a reload); fails with the page's message when markFixtureReady() timed out. */
export function waitForFixtureReady(page: Page): Promise<void>;
/** Open a fixture page and wait for its ready signal (waitForFixtureReady). */
export function loadFixture(page: Page, area: string): Promise<Response | null>;
export interface RecordedEventSpec {
  name?: string;
  /** Where the recorder listens: `'<tag#id>'` as recorded, `'#id'`, or `'[#document]'`. */
  currentTarget?: string;
  /** What dispatched the event, same forms. */
  target?: string;
}
/** The recorded events — all, those named `filter`, or those matching a RecordedEventSpec. */
export function getRecordedEvents<TDetail = unknown>(page: Page, filter?: string | RecordedEventSpec): Promise<RecordedEvent<TDetail>[]>;
export function getRecordedCalls<TArgs extends unknown[] = unknown[]>(page: Page, name?: string): Promise<RecordedCall<TArgs>[]>;
/** Events and calls in the order they happened. */
export function getRecordedTimeline(page: Page): Promise<RecordedTimelineEntry[]>;
/** The timeline as one label per step: a call's name, `"<name> event"` for an event — or `mapEntry`'s label. */
export function getRecordedSteps(page: Page, config?: { mapEntry?: (entry: RecordedTimelineEntry) => string }): Promise<string[]>;
/** The element that really has focus (activeElement followed through open shadow roots), or null on the body. */
export function getFocusedElement(page: Page): Promise<{ tagName: string; id: string; className: string; text: string } | null>;
/** Forget the recorded events and calls, and empty the page's logs. */
export function clearRecordings(page: Page): Promise<void>;
/** Lines of the page's `<pre data-testid="<area>-log">`. */
export function getLogLines(page: Page, area: string): Promise<string[]>;
/** An element property, made serializable in the page (Set → array, Map → object, File → `{ name, size, type }`). */
export function getProperty<TValue = unknown>(locator: Locator, propertyName: string): Promise<TValue>;
/** Set an element property, then await its `whenSettled()` when it has one. */
export function setProperty(locator: Locator, propertyName: string, value: unknown): Promise<void>;
/** Set an element attribute (`null` removes it), then await its `whenSettled()` when it has one. */
export function setAttribute(locator: Locator, attributeName: string, value: string | number | boolean | null): Promise<void>;
/** Call an element method; its awaited result is made serializable like getProperty's. */
export function callMethod<TResult = unknown>(locator: Locator, methodName: string, ...args: unknown[]): Promise<TResult>;
/** Record events from a spec: on the locator's element, or on `document` for a Page. `mapDetail` / `mapArgs` are sent as source (no closures). The page must have loaded the fixture module. */
export function attachEventRecorder(target: Locator | Page, eventNames: string[], config?: { logTestId?: string; shouldPrintToLog?: boolean; mapDetail?: (detail: any, event: Event) => unknown }): Promise<void>;
/** Set an element's callback property to a call recorder (calls → getRecordedCalls / getRecordedTimeline); it returns `returnValue`. */
export function attachCallRecorder(locator: Locator, propertyName: string, config?: { returnValue?: unknown; logTestId?: string; shouldPrintToLog?: boolean; mapArgs?: (...args: any[]) => unknown[] }): Promise<void>;
/**
 * Run `script` in every page before the page's own scripts, with the page's `window.fixture`
 * (created here, kept by the page) and `arg`. Sent as source: pass spec values in `arg` (JSON).
 */
export function attachFixtureInitScript<TArg = null>(page: Page, script: (hooks: Record<string, any>, arg: TArg) => void, arg?: TArg): Promise<void>;
/**
 * Replace the clipboard with a recorder (writeText, readText and execCommand('copy'); all engines,
 * no permissions, no OS clipboard). `shouldFail` makes writes reject. Call before the page loads.
 */
export function attachClipboardRecorder(page: Page, config?: { shouldFail?: boolean | ClipboardApiName[] }): Promise<void>;
/** Make the clipboard recorder fail (or succeed again) from now on; a list fails only those APIs. */
export function setClipboardFailing(page: Page, isFailing: boolean | ClipboardApiName[]): Promise<void>;
/** A clipboard API the recorder can fail on its own: `['writeText']` keeps the execCommand('copy') fallback working. */
/** The last text written through the clipboard recorder, or null. */
export function getClipboardText(page: Page): Promise<string | null>;

// ── Waits ────────────────────────────────────────────────────────────────────

/** How long expectUnchanged watches by default (ms). */
export const UNCHANGED_DURATION: number;
/** Read a value now, keep reading it for `duration` ms (default UNCHANGED_DURATION), fail on the first change; returns the value. */
export function expectUnchanged<TValue>(read: () => TValue | Promise<TValue>, config?: { duration?: number; message?: string }): Promise<TValue>;
/** Wait for every finite CSS transition / animation on the element and inside it (light DOM and open shadow trees) to finish. */
export function waitForAnimations(locator: Locator): Promise<void>;
/** Wait for `count` animation frames in the page (default 2) — for work deferred to requestAnimationFrame that leaves no state to wait for. */
export function waitForFrames(page: Page, count?: number): Promise<void>;
/** `read()` reaches `expected` (polled), then holds it for expectUnchanged's window. */
export function expectSettled<TValue>(read: () => TValue | Promise<TValue>, expected: TValue, config?: { duration?: number; message?: string }): Promise<void>;

// ── Errors a test provokes on purpose ───────────────────────────────────────

/** The test provoked these uncaught page errors: wait until each pattern matched one, then take only the matches out of `pageErrors` (an unnamed error still fails the test). A pattern matching any text throws. */
export function expectPageErrors(pageErrors: string[], patterns: RegExp[], config?: { message?: string; timeout?: number }): Promise<void>;
/** The test provoked these console errors: wait until each pattern matched one, then take only the matches out of `consoleErrors`. A pattern matching any text throws. Name the component's own words only — Chromium appends the stack, WebKit applies `%c` and prints a logged `Error` without its message. */
export function expectConsoleErrors(consoleErrors: string[], patterns: RegExp[], config?: { message?: string; timeout?: number }): Promise<void>;

// ── The platform's modifier key ──────────────────────────────────────────────

/** Does the page see an Apple platform (core's ⌘ instead of Ctrl)? Decided in core's order: the page setting `window.components.os`, Client Hints, `navigator.platform`, then the user agent. */
export function checkApplePlatform(page: Page): Promise<boolean>;
/** Press `Mod+<key>` as the page sees the platform: Meta on Apple, Control elsewhere. */
export function pressModChord(page: Page, key: string): Promise<void>;
/** The keycap core draws for `Mod+<key>`: `⌘K` on Apple, `Ctrl+K` elsewhere. */
export function getModKeycap(page: Page, key: string): Promise<string>;

// ── Viewports ────────────────────────────────────────────────────────────────

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export const VIEWPORTS: {
  readonly phonePortrait: ViewportSize;
  readonly phoneLandscape: ViewportSize;
  readonly tabletPortrait: ViewportSize;
  readonly desktop: ViewportSize;
};

// ── Contrast ─────────────────────────────────────────────────────────────────

/** `[red, green, blue, alpha]`: channels 0–255, alpha 0–1. */
export type RgbaColor = [number, number, number, number];

/** `rgb()` / `rgba()`, `color(srgb …)` and hex; anything else throws (convert it with getRgbaColors). */
export function parseColor(colorText: string): RgbaColor;
export function getCompositeColor(foreground: RgbaColor | string, background: RgbaColor | string): RgbaColor;
export function getRelativeLuminance(color: RgbaColor | string): number;
/** WCAG ratio of `foreground` on `background` (translucent foreground painted over the background, translucent background over white). */
export function getContrastRatio(foreground: RgbaColor | string, background: RgbaColor | string): number;
/** Any CSS colours → `rgba(…)` strings, converted in the page. */
export function getRgbaColors(pageOrLocator: Page | Locator, colors: string[]): Promise<string[]>;
export interface RenderedColorsConfig {
  /** What is painted behind a transparent page; default: the browser's `Canvas` colour for the root's color-scheme. */
  canvasColor?: string;
  /** The colour measured instead of the text colour: `'outline-color'` (a focus ring), `'border-top-color'`, … Default `'color'`. */
  foregroundProperty?: string;
}
/** An element's text colour and the opaque background behind it (own + ancestors' backgrounds in the flat tree, over the canvas). */
export function getRenderedColors(locator: Locator, config?: RenderedColorsConfig): Promise<{ foreground: RgbaColor; background: RgbaColor }>;
/** WCAG contrast of an element's text against what is painted behind it (getRenderedColors). */
export function getRenderedContrast(locator: Locator, config?: RenderedColorsConfig): Promise<number>;
