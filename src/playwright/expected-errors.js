/**
 * Errors a test provokes on purpose (rulebook testing.md → "The base test"). The base test fails
 * a test on any uncaught page error or console error; a test that provokes one proves it here
 * instead of emptying the list — so an unrelated error in the same test still fails it.
 */
import { expect } from './base-test.js';

/** Throws for a pattern that matches anything (`/.*\/`, `/(?:)/`) — it would take out every error — or carries g / y. */
function checkPatterns(patterns) {
  for (const pattern of patterns) {
    if (pattern.global || pattern.sticky) throw new Error(`expected-error pattern ${pattern}: drop the g / y flag (test() would skip matches)`);
    if (pattern.test('')) throw new Error(`expected-error pattern ${pattern} matches any text — name the error (the component's log prefix, its message)`);
  }
}

/**
 * Wait until every pattern has matched an error in `errors` (polled, like `expect.poll`), then
 * take the matching errors out of the list. An error no pattern names stays, and the guard still
 * fails the test with it; a pattern that never matches fails here.
 *
 * @param {string[]} errors the `pageErrors` or `consoleErrors` fixture
 * @param {RegExp[]} patterns
 * @param {{ message?: string, timeout?: number }} [config]
 */
async function expectErrors(errors, patterns, { message, timeout } = {}) {
  checkPatterns(patterns);
  await expect
    .poll(() => patterns.filter((pattern) => !errors.some((error) => pattern.test(error))).map(String), {
      message: message ?? 'expected error(s) never happened',
      timeout,
    })
    .toEqual([]);
  for (let index = errors.length - 1; index >= 0; index -= 1) {
    if (patterns.some((pattern) => pattern.test(errors[index]))) errors.splice(index, 1);
  }
}

/** The test provoked these uncaught page errors on purpose: wait for each, then take only them out of `pageErrors`. */
export function expectPageErrors(pageErrors, patterns, config) {
  return expectErrors(pageErrors, patterns, { message: 'expected page error(s) never thrown', ...config });
}

/**
 * The test provoked these console errors on purpose: wait for each, then take only them out of
 * `consoleErrors`. Name the component's own words only: Chromium appends the stack, WebKit applies
 * `%c` and prints a logged `Error` as just `Error`, without its message.
 */
export function expectConsoleErrors(consoleErrors, patterns, config) {
  return expectErrors(consoleErrors, patterns, { message: 'expected console error(s) never logged', ...config });
}
