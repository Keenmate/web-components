/**
 * The code under each <kmwc-demo>: its tabs (HTML / JS / Controls, rendered at build time by
 * page-composer.js — one panel visible at a time), the Hide code toggle, and Copy buttons — for the
 * demo panels and for hand-written `.code-block`s that name their language (COPYABLE_CODE_SELECTOR).
 * A block that already has a button (a page's own `.copy-button`) is left alone. Styles: css/demo.css.
 *
 * Hide code is one choice for every demo of every page (localStorage), so a page under development
 * shows the demos without their code; a tab of a hidden demo shows that demo's code again.
 */
import { attachCopyAction } from './clipboard.js';
import { createButton } from './dom.js';
import { getStoredItem, removeStoredItem, setStoredItem } from './storage.js';
import { COPYABLE_CODE_SELECTOR, DEMO_CLASSES, DEMO_CODE_HIDDEN_STORAGE_KEY, DEMO_CODE_TOGGLE_LABELS } from './constants.js';

const TAB_KEY_STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const attachedDemos = new WeakSet();

const COPY_LABEL = 'Copy';

/** The block's code as shown: its <code> or <pre>, else its own text without buttons. */
function getCodeText(codeBlock) {
  const codeElement = codeBlock.querySelector('code, pre');
  if (codeElement) return codeElement.textContent;
  return [...codeBlock.childNodes].filter((node) => node.nodeName !== 'BUTTON').map((node) => node.textContent).join('');
}

/** Show one tab's panel; `shouldFocus` moves the focus with the selection (the keyboard). */
function selectTab(tabs, selectedTab, shouldFocus) {
  for (const tab of tabs) {
    const isSelected = tab === selectedTab;
    tab.setAttribute('aria-selected', String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !isSelected;
  }
  if (shouldFocus) selectedTab.focus();
}

function renderCodeHidden(demo, isHidden) {
  demo.classList.toggle(DEMO_CLASSES.rootCodeHidden, isHidden);
  const toggle = demo.querySelector(`.${DEMO_CLASSES.codeToggle}`);
  toggle.setAttribute('aria-expanded', String(!isHidden));
  toggle.textContent = isHidden ? DEMO_CODE_TOGGLE_LABELS.show : DEMO_CODE_TOGGLE_LABELS.hide;
}

/** Every demo on the page follows the stored Hide code choice. */
function renderAllCodeHidden(isHidden) {
  for (const demo of document.querySelectorAll(`.${DEMO_CLASSES.root}`)) {
    if (demo.querySelector(`.${DEMO_CLASSES.codeToggle}`)) renderCodeHidden(demo, isHidden);
  }
}

/** Wire the code tabs and the Hide code toggle of every demo under `root`. Idempotent. */
export function attachDemoCodeTabs(root = document) {
  const isHidden = getStoredItem(DEMO_CODE_HIDDEN_STORAGE_KEY) === 'true';
  for (const demo of root.querySelectorAll(`.${DEMO_CLASSES.root}`)) {
    const tabs = [...demo.querySelectorAll(`.${DEMO_CLASSES.tab}`)];
    if (!tabs.length || attachedDemos.has(demo)) continue;
    attachedDemos.add(demo);
    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        selectTab(tabs, tab, false);
        renderCodeHidden(demo, false);   // a tab of a hidden demo shows its code
      });
      tab.addEventListener('keydown', (event) => {
        const step = TAB_KEY_STEPS[event.key];
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : step ? (tabs.indexOf(tab) + step + tabs.length) % tabs.length : -1;
        if (index < 0) return;
        event.preventDefault();
        selectTab(tabs, tabs[index], true);
      });
    }
    demo.querySelector(`.${DEMO_CLASSES.codeToggle}`).addEventListener('click', () => {
      const shouldHide = !demo.classList.contains(DEMO_CLASSES.rootCodeHidden);
      if (shouldHide) setStoredItem(DEMO_CODE_HIDDEN_STORAGE_KEY, 'true');
      else removeStoredItem(DEMO_CODE_HIDDEN_STORAGE_KEY);
      renderAllCodeHidden(shouldHide);
    });
    renderCodeHidden(demo, isHidden);
  }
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
