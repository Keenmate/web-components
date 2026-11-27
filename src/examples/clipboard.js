/**
 * Side layer: copy to the clipboard, and the brief "copied" feedback every kit
 * copy button shows (the section copy-links, the code blocks' Copy buttons).
 */
import { COPY_FEEDBACK_DURATION_MS } from './constants.js';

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
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', '');
    textArea.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(textArea);
    textArea.select();
    const isCopied = document.execCommand('copy');
    textArea.remove();
    return isCopied;
  } catch {
    return false;
  }
}

/**
 * On click: copy `getText()`, show the outcome with `renderResult(isCopied)`, and after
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
      clearTimeout(revertTimer);
      revertTimer = setTimeout(renderIdle, COPY_FEEDBACK_DURATION_MS);
    });
  });
}
