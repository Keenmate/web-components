/**
 * The shared base test (rulebook testing.md → "The base test"). A component's e2e/fixtures.ts
 * extends it; specs import `test` / `expect` from there, never from @playwright/test.
 *
 * Built on the runner's own @playwright/test instance (getRunningPlaywright), so linked
 * checkouts don't load a second copy.
 */
import { getRunningPlaywright } from '../providers/peer-modules-provider.js';

const playwright = getRunningPlaywright();

export const expect = playwright.expect;

/**
 * Hosts a test may invent (RFC 6761 reserved names, never resolvable): a request to one fails, and
 * the console guard doesn't count it — `*.invalid` when the load must fail, `*.test` when it doesn't
 * matter. With `shouldServeTestHosts`, `*.test` loads instead (an empty body of the type its
 * extension names). Any other request that fails is a real problem (a missing asset, a typo, a
 * fixture that needs the internet).
 */
const RESERVED_HOST_SUFFIXES = ['.test', '.invalid'];
const SERVED_HOST_SUFFIX = '.test';
const ONE_PIXEL_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const STUB_RESPONSES = {
  svg: { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' },
  png: { contentType: 'image/png', body: ONE_PIXEL_PNG },
  css: { contentType: 'text/css', body: '' },
  js: { contentType: 'text/javascript', body: '' },
  json: { contentType: 'application/json', body: '{}' },
  html: { contentType: 'text/html', body: '<!doctype html><title>stub</title>' },
};
// Other images get the PNG (browsers sniff the bytes); anything else an empty text body.
const IMAGE_EXTENSION_PATTERN = /^(gif|jpe?g|webp|avif|ico|bmp)$/;
const DEFAULT_STUB_RESPONSE = { contentType: 'text/plain', body: '' };

// The browser's own line for a failed request (Chromium, WebKit): the guard records the request itself, with its URL.
const BROWSER_REQUEST_ERROR_PATTERN = /^Failed to load resource\b/;
// Firefox's line when a blocked submit meets a form-associated host that can't take focus itself — it
// still focuses the validity anchor inside, so the line is noise. Chromium words a real one (an anchor
// that can't take focus) "An invalid form control … is not focusable": that one still counts.
const FIREFOX_UNFOCUSABLE_HOST_PATTERN = /^\[JavaScript Error: "The invalid form control with name=.* is not focusable\."/;
// Firefox's line when a CORS request fails (a CSS mask-image, a font): the URL it names. A made-up
// host's request never counts (below), so neither does Firefox's line about it.
const FIREFOX_CORS_BLOCKED_PATTERN = /^\[JavaScript Error: "Cross-Origin Request Blocked: .* the remote resource at (\S+?)\. \(Reason:/;
// A request the page called off isn't a failure (Chromium, Firefox, WebKit wording).
const CANCELLED_REQUEST_PATTERN = /ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i;
const IGNORED_REQUEST_PATTERN = /\/favicon\.ico(\?|$)/;

const isHostWithSuffix = (url, suffix) => new URL(url).hostname.endsWith(suffix);

function getStubResponse(url) {
  const extension = new URL(url).pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? '';
  return STUB_RESPONSES[extension] ?? (IMAGE_EXTENSION_PATTERN.test(extension) ? STUB_RESPONSES.png : DEFAULT_STUB_RESPONSE);
}

export const test = playwright.test.extend({
  /** When set (an ISO string, epoch ms or Date), every page's clock is fixed at that instant before the test opens it. */
  fixedTime: [undefined, { option: true }],

  /**
   * `*.test` URLs load (200, an empty body of the type the extension names, any origin may read
   * it) — for a test that needs the load to succeed (an image's onload, data a component fetches).
   * Off by default: a route turns the browser's HTTP cache off for the page, which slows a suite.
   */
  shouldServeTestHosts: [false, { option: true }],

  page: async ({ page, fixedTime, shouldServeTestHosts }, use) => {
    if (fixedTime !== undefined) await page.clock.setFixedTime(fixedTime);
    if (shouldServeTestHosts) {
      // Registered before the test runs, so a test's own page.route for the same URL wins.
      await page.route(
        (url) => isHostWithSuffix(url, SERVED_HOST_SUFFIX),
        // Playwright answers a cross-origin request's CORS itself: a fixture page may fetch it.
        (route) => route.fulfill({ status: 200, ...getStubResponse(route.request().url()) })
      );
    }
    await use(page);
  },

  /**
   * Page errors the guard below lets pass: a list of RegExps matched against the message — for
   * a browser's own noise (WebKit's "ResizeObserver loop …"), set in e2e/fixtures.ts or per
   * describe with a comment why. Never for the component's own errors.
   */
  ignoredPageErrors: [[], { option: true }],

  /**
   * Fails a test whose page threw an uncaught error — at load or later. The listener attaches
   * before the test's first navigation. A test that provokes an error on purpose proves it with
   * expectPageErrors(pageErrors, [/…/]), which takes out only the errors it names.
   */
  pageErrors: [
    async ({ page, ignoredPageErrors }, use, testInfo) => {
      const pageErrors = [];
      page.on('pageerror', (error) => {
        const message = error.message ?? String(error);
        if (!ignoredPageErrors.some((pattern) => pattern.test(message))) pageErrors.push(message);
      });
      await use(pageErrors);
      // Only when the test otherwise passed — never bury a more specific failure under this one.
      // 'passed', not "as expected": a test.fail() test whose body passed must still fail here.
      if (pageErrors.length > 0 && testInfo.status === 'passed') {
        expect(pageErrors, 'uncaught page error(s) during the test').toEqual([]);
      }
    },
    { auto: true },
  ],

  /**
   * Console errors the guard below lets pass: a list of RegExps matched against the text — for
   * a browser's own noise, set in e2e/fixtures.ts or per describe with a comment why. Never for
   * the component's own errors.
   */
  ignoredConsoleErrors: [[], { option: true }],

  /**
   * Fails a test whose page logged a `console.error` or whose request failed — a fixture page runs
   * nothing of anyone else's, so an error is the component's and a failed request a missing asset.
   * Requests are recorded here (`HTTP 404: <url>`, `request failed: <url> (<reason>)`) the same in
   * every browser: Firefox logs none, Chromium and WebKit log "Failed to load resource" without
   * the URL, so that line is dropped. Not counted: warnings, a cancelled request (a src swapped
   * mid-load, navigating away), a made-up `*.test` / `*.invalid` host that doesn't answer,
   * favicon.ico. (An error status still counts, whatever the host — a test's own route answered it.)
   * A test that provokes an error on purpose proves it with expectConsoleErrors(consoleErrors,
   * [/…/]), which takes out only the errors it names.
   */
  consoleErrors: [
    async ({ page, ignoredConsoleErrors }, use, testInfo) => {
      const consoleErrors = [];
      const addError = (text) => {
        if (!ignoredConsoleErrors.some((pattern) => pattern.test(text))) consoleErrors.push(text);
      };
      const isMadeUpHost = (url) => URL.canParse(url) && RESERVED_HOST_SUFFIXES.some((suffix) => isHostWithSuffix(url, suffix));
      const isBrowserNoise = (text) =>
        BROWSER_REQUEST_ERROR_PATTERN.test(text) ||
        FIREFOX_UNFOCUSABLE_HOST_PATTERN.test(text) ||
        isMadeUpHost(text.match(FIREFOX_CORS_BLOCKED_PATTERN)?.[1] ?? '');
      page.on('console', (message) => {
        if (message.type() === 'error' && !isBrowserNoise(message.text())) addError(message.text());
      });
      page.on('response', (response) => {
        if (response.status() >= 400 && !IGNORED_REQUEST_PATTERN.test(response.url())) addError(`HTTP ${response.status()}: ${response.url()}`);
      });
      page.on('requestfailed', (request) => {
        const reason = request.failure()?.errorText ?? '';
        if (IGNORED_REQUEST_PATTERN.test(request.url()) || isMadeUpHost(request.url()) || CANCELLED_REQUEST_PATTERN.test(reason)) return;
        addError(`request failed: ${request.url()} (${reason})`);
      });
      await use(consoleErrors);
      // As pageErrors: only when the test otherwise passed.
      if (consoleErrors.length > 0 && testInfo.status === 'passed') {
        expect(consoleErrors, 'console error(s) or failed request(s) during the test').toEqual([]);
      }
    },
    { auto: true },
  ],

  /** The page's console messages as `{ type, text }` — for specs that assert on logging or warnings. */
  consoleMessages: async ({ page }, use) => {
    const consoleMessages = [];
    page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
    await use(consoleMessages);
  },
});
