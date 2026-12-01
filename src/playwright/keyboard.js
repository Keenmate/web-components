/**
 * The platform's modifier key in specs. Core's `Mod` is ⌘ on Apple platforms and Ctrl elsewhere,
 * decided from the page's user agent — and Playwright's Desktop Safari reports a Mac user agent on
 * every host OS, while its `ControlOrMeta` follows the host. So a spec asks the page, like core.
 */

/** Does the page report an Apple platform (macOS, iOS, iPadOS) — core's ⌘ instead of Ctrl? */
export function checkApplePlatform(page) {
  return page.evaluate(() => {
    const platform = navigator.userAgentData?.platform;
    if (platform) return /^(macOS|iOS)$/i.test(platform);
    return /Macintosh|Mac OS X|iPhone|iPad/i.test(navigator.userAgent);
  });
}

/** Press `Mod+<key>` as the page sees the platform: `Meta+<key>` on Apple, `Control+<key>` elsewhere. */
export async function pressModChord(page, key) {
  await page.keyboard.press(`${(await checkApplePlatform(page)) ? 'Meta' : 'Control'}+${key}`);
}

/** The keycap core draws for `Mod+<key>`: `⌘K` on Apple platforms, `Ctrl+K` elsewhere (the key upper-cased). */
export async function getModKeycap(page, key) {
  const keyText = key.length === 1 ? key.toUpperCase() : key;
  return (await checkApplePlatform(page)) ? `⌘${keyText}` : `Ctrl+${keyText}`;
}
