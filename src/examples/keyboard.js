/**
 * Keyboard helpers the spotlight needs — MIRRORS of the web-components-core
 * functions web-commandpalette calls (environment, actions/shortcut,
 * dom/text-input), in devkit naming. The kit never imports core; see
 * scripts/spotlight-mirror.json.
 */

const APPLE_PLATFORM_PATTERN = /mac|iphone|ipad|ipod|^ios$/i;
/** Safari reports a key that is part of an IME composition as keyCode 229. */
const IME_KEY_CODE = 229;

/** Is this an Apple device — what `Mod` means (⌘ there, Ctrl elsewhere)? */
// mirrors web-components-core environment/environment.ts isApple (getOS: the page's window.components.os, else
// detectOS: Client Hints, then navigator.platform — WebKit keeps a Mac user agent on every host — then the user agent)
export const isApple = () => {
  const pageOs = typeof window !== 'undefined' ? window.components?.os : undefined;
  if (pageOs && pageOs !== 'auto') return pageOs === 'ios' || pageOs === 'macos';
  return typeof navigator !== 'undefined' && APPLE_PLATFORM_PATTERN.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
};

/** A key's label per OS ([Windows / Linux, Apple]) — the keys the spotlight's footer names. */
// mirrors web-components-core actions/shortcut.ts KEY_LABELS + keyLabel() (the footer's keys)
const KEY_LABELS = {
  escape: ['Esc', 'Esc'],
  enter: ['Enter', '↩'],
  arrowup: ['↑', '↑'],
  arrowdown: ['↓', '↓'],
};
export const getKeyLabel = (key) => KEY_LABELS[key.toLowerCase()]?.[isApple() ? 1 : 0] ?? (key.length === 1 ? key.toUpperCase() : key);

/** Keycap text for a Ctrl/⌘ + key shortcut: `Ctrl+K` / `⌘K`, `Ctrl+Enter` / `⌘↩`. */
// mirrors web-commandpalette src/keyboard.ts chordKeycap() (core formatShortcut('Mod+<key>'))
export const getChordKeycap = (key) => (!key ? '' : isApple() ? `⌘${getKeyLabel(key)}` : `Ctrl+${getKeyLabel(key)}`);

/**
 * Does the keydown match `Mod+<letter>` — ⌘ on Apple, Ctrl elsewhere, no other modifier? Falls back
 * to the physical key, so the chord works on a non-Latin layout too.
 */
// mirrors web-components-core actions/shortcut.ts matchesShortcut() for a 'Mod+<letter>' chord
export function isModChord(event, letter) {
  const isOnApple = isApple();
  if (event.ctrlKey === isOnApple || event.metaKey !== isOnApple || event.altKey || event.shiftKey) return false;
  return event.key?.toLowerCase() === letter || event.code === `Key${letter.toUpperCase()}`;
}

/** Is the key part of an IME composition (Enter that commits a syllable)? Then it isn't the spotlight's. */
// mirrors web-components-core dom/text-input.ts isImeEnter()
export const isImeEnter = (event) => event.isComposing || event.keyCode === IME_KEY_CODE;
