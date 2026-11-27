/**
 * Keyboard helpers the spotlight needs — MIRRORS of the web-components-core
 * functions web-commandpalette calls (environment, actions/shortcut,
 * dom/text-input), in devkit naming. The kit never imports core; see
 * scripts/spotlight-mirror.json.
 */

const APPLE_PLATFORM_PATTERN = /Mac|iPhone|iPad/;
/** Safari reports a key that is part of an IME composition as keyCode 229. */
const IME_KEY_CODE = 229;

/** Is this an Apple device — what `Mod` means (⌘ there, Ctrl elsewhere)? */
// mirrors web-components-core environment/environment.ts isApple
export const isApple = () => typeof navigator !== 'undefined' && APPLE_PLATFORM_PATTERN.test(navigator.platform || navigator.userAgent);

/** Keycap text for a Ctrl/⌘ + letter shortcut: `Ctrl+K` / `⌘K`. */
// mirrors web-commandpalette src/keyboard.ts chordKeycap() (core formatShortcut('Mod+<key>'))
export const getChordKeycap = (letter) => (!letter ? '' : isApple() ? `⌘${letter.toUpperCase()}` : `Ctrl+${letter.toUpperCase()}`);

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
