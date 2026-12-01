/**
 * Provider: a headless Chromium for the commands that look at pages (check-pages, social-image).
 * The caller hands in the component's own `chromium` (peer-modules provider): providers don't
 * call each other.
 */

/** Run `callback(browser)` in a fresh Chromium, closed afterwards whatever happens → the callback's result. */
export async function withChromium(chromium, callback) {
  const browser = await chromium.launch();
  try {
    return await callback(browser);
  } finally {
    await browser.close();
  }
}
