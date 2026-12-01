/**
 * Side layer: copy to the clipboard, and the brief "copied" feedback every kit
 * copy button shows (the section copy-links, the code blocks' Copy buttons).
 */
import { COPY_ANNOUNCEMENTS, COPY_FEEDBACK_DURATION_MS, LIVE_REGION_CLASS } from './constants.js';

/** The page's live region, created on first use. */
function getLiveRegion() {
  let liveRegion = document.querySelector(`.${LIVE_REGION_CLASS}`);
  if (!liveRegion) {
    liveRegion = document.createElement('div');
    liveRegion.className = LIVE_REGION_CLASS;
    liveRegion.setAttribute('role', 'status');
    document.body.append(liveRegion);
  }
  return liveRegion;
}

/** Say `message` through the live region; emptied first, so the same text twice is announced twice. */
function announceText(message) {
  const liveRegion = getLiveRegion();
  liveRegion.textContent = '';
  requestAnimationFrame(() => {
    liveRegion.textContent = message;
  });
}

/** Async Clipboard API (secure contexts) with an execCommand fallback. Resolves to `isCopied`. */
export function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => copyTextWithExecCommand(text)
    );
  }
  return Promise.resolve(copyTextWithExecCommand(text));
}

function copyTextWithExecCommand(text) {
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.style.cssText = 'position:fixed;top:-1000px;opacity:0';
  document.body.appendChild(textArea);
  textArea.select();
  try {
    return document.execCommand('copy');
  } catch (error) {
    // A browser that refuses the command outright (a SecurityError) — the copy failed.
    if (!(error instanceof DOMException)) throw error;
    return false;
  } finally {
    textArea.remove();
  }
}

/**
 * On click: copy `getText()`, show the outcome with `renderResult(isCopied)` and announce it
 * through the live region (a button's own text change isn't reliably read out), and after
 * COPY_FEEDBACK_DURATION_MS go back with `renderIdle()` (a second click restarts the wait).
 * @param {HTMLButtonElement} button
 * @param {{ getText: () => string, renderResult: (isCopied: boolean) => void, renderIdle: () => void }} copyAction
 */
export function attachCopyAction(button, { getText, renderResult, renderIdle }) {
  let revertTimer = null;
  button.addEventListener('click', (event) => {
    event.preventDefault();
    copyText(getText()).then((isCopied) => {
      renderResult(isCopied);
      announceText(isCopied ? COPY_ANNOUNCEMENTS.copied : COPY_ANNOUNCEMENTS.failed);
      clearTimeout(revertTimer);
      revertTimer = setTimeout(renderIdle, COPY_FEEDBACK_DURATION_MS);
    });
  });
}
