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

export const test = playwright.test.extend({
  /** When set (an ISO string, epoch ms or Date), every page's clock is fixed at that instant before the test opens it. */
  fixedTime: [undefined, { option: true }],

  page: async ({ page, fixedTime }, use) => {
    if (fixedTime !== undefined) await page.clock.setFixedTime(fixedTime);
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
   * before the test's first navigation. A test that provokes an error on purpose asserts on the
   * list and empties it (`pageErrors.length = 0`), with a comment why.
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
   * Fails a test whose page logged a `console.error` — a fixture page runs nothing of anyone
   * else's, so an error is the component's (or a fixture's missing asset: the browser logs a
   * failed request as one). Warnings don't count. A test that provokes an error on purpose asserts
   * on the list and empties it (`consoleErrors.length = 0`), with a comment why.
   */
  consoleErrors: [
    async ({ page, ignoredConsoleErrors }, use, testInfo) => {
      const consoleErrors = [];
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (!ignoredConsoleErrors.some((pattern) => pattern.test(text))) consoleErrors.push(text);
      });
      await use(consoleErrors);
      // As pageErrors: only when the test otherwise passed.
      if (consoleErrors.length > 0 && testInfo.status === 'passed') {
        expect(consoleErrors, 'console error(s) during the test').toEqual([]);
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
