/**
 * The platform's modifier key in specs. Core's `Mod` is ⌘ on Apple platforms and Ctrl elsewhere,
 * decided in the page: the page setting `window.components.os`, else Client Hints, then
 * `navigator.platform`, then the user agent (core environment.ts `getOS` / `detectOS`, da94380).
 * Playwright's WebKit keeps a Mac user agent on every host but reports the host in
 * `navigator.platform`, and Playwright's `ControlOrMeta` follows the host — so a spec asks the page,
 * in core's order.
 */

/** Does the page see an Apple platform (macOS, iOS, iPadOS) — core's ⌘ instead of Ctrl? */
export function checkApplePlatform(page) {
  return page.evaluate(() => {
    // window.components.os: an OS family the page set, or 'auto' (detect) — set before core loads too.
    const pageOs = window.components?.os;
    if (pageOs && pageOs !== 'auto') return pageOs === 'ios' || pageOs === 'macos';
    const clientHintsPlatform = navigator.userAgentData?.platform?.toLowerCase();
    if (clientHintsPlatform) return /mac|ios/.test(clientHintsPlatform) && !clientHintsPlatform.includes('android');
    const platform = (navigator.platform ?? '').toLowerCase();
    if (/iphone|ipad|ipod/.test(platform) || platform.startsWith('mac')) return true;
    if (platform.startsWith('win') || /linux|android/.test(platform)) return false;
    return /iphone|ipod|ipad|macintosh|mac os x/i.test(navigator.userAgent);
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
