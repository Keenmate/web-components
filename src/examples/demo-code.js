/**
 * Copy buttons for the code blocks <kmwc-demo> generates, and for hand-written
 * `.code-block`s that name their language (COPYABLE_CODE_SELECTOR). The code is
 * rendered at build time (page-composer.js); this only adds the "Copy"
 * affordance. A block that already has a button (a page's own `.copy-button`)
 * is left alone. Styles: css/demo.css.
 */
import { attachCopyAction } from './clipboard.js';
import { createButton } from './dom.js';
import { COPYABLE_CODE_SELECTOR, DEMO_CLASSES } from './constants.js';

const COPY_LABEL = 'Copy';

/** The block's code as shown: its <code> or <pre>, else its own text without buttons. */
function getCodeText(codeBlock) {
  const codeElement = codeBlock.querySelector('code, pre');
  if (codeElement) return codeElement.textContent;
  return [...codeBlock.childNodes].filter((node) => node.nodeName !== 'BUTTON').map((node) => node.textContent).join('');
}

export function attachDemoCopyButtons(root = document) {
  for (const codeBlock of root.querySelectorAll(COPYABLE_CODE_SELECTOR)) {
    if (codeBlock.querySelector('button')) continue;
    const button = createButton(DEMO_CLASSES.copyButton);
    button.textContent = COPY_LABEL;
    attachCopyAction(button, {
      getText: () => getCodeText(codeBlock),
      renderResult: (isCopied) => {
        button.textContent = isCopied ? 'Copied!' : 'Ctrl/Cmd+C';
        button.classList.toggle(DEMO_CLASSES.copyButtonCopied, isCopied);
      },
      renderIdle: () => {
        button.textContent = COPY_LABEL;
        button.classList.remove(DEMO_CLASSES.copyButtonCopied);
      },
    });
    codeBlock.appendChild(button);
  }
}
