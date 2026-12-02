/**
 * SPOTLIGHT — search every chapter of every example page and jump to it.
 *
 * MIRRORS web-commandpalette (wcp) without depending on it: the keyboard map,
 * open / close (focus return, body scroll lock, phone fullscreen sheet, exit
 * animation) and the list movement live here; the markup in spotlight-render.js;
 * the search in chapter-search.js; the core functions wcp calls in keyboard.js,
 * scroll-lock.js, search-normalize.js and dom.js. Every block marked
 * `mirrors …` keeps the wcp / core structure line for line, in devkit naming —
 * scripts/spotlight-mirror.json records the commits they are aligned to and
 * `npm run check:spotlight-mirror` lists what changed there since. A bug fixed
 * in one gets ported to the other.
 *
 * Spotlight-only: a single fixed list (no modes, wizards, providers, usage),
 * rows are links (Ctrl/⌘+Enter or a modified click opens a new tab), the
 * header "Search" trigger button, and the chapter data: the Vite plugin's
 * site-wide index (vite/chapter-index.js, imported on first use) with the
 * current page's chapters read live from the DOM.
 *
 * Ctrl/⌘+K toggles. Off with package.json#kmwc.examples.isSpotlightEnabled =
 * false. Styles: css/spotlight.css.
 */
import { ensureSectionAnchors, getChapterCode, getChapterTitle } from './sections.js';
import { createButton, getDeepActiveElement } from './dom.js';
import { searchChapters } from './chapter-search.js';
import { scrollToChapterHash } from './chapter-links.js';
import { getPageConfig } from './page-config.js';
import { getChordKeycap, isImeEnter, isModChord } from './keyboard.js';
import { lockBodyScroll } from './scroll-lock.js';
import { createShell, getItemId, renderFooterHtml, renderLabel, renderRowsHtml, SEARCH_ICON_HTML, SPOTLIGHT_LABELS } from './spotlight-render.js';
import { mapToEscapedHtml } from '../helpers/html.js';
import {
  DEFAULT_INDEX_HREF,
  SPOTLIGHT_CLASSES,
  SPOTLIGHT_FULLSCREEN_MEDIA,
  SPOTLIGHT_OPEN_KEY,
  SPOTLIGHT_PAGE_STEP,
} from './constants.js';

const KEY_DIRECTIONS = { ArrowDown: 'down', ArrowUp: 'up', PageDown: 'pageDown', PageUp: 'pageUp', Home: 'home', End: 'end' };

/** The new active index after a move. Arrows wrap, the rest clamp. */
// mirrors web-commandpalette src/palette.ts CommandPaletteEngine.move()
export function getMovedIndex(activeIndex, length, direction) {
  if (!length) return activeIndex;
  const fromIndex = activeIndex < 0 ? 0 : activeIndex;
  switch (direction) {
    case 'down': return activeIndex >= length - 1 ? 0 : activeIndex + 1;
    case 'up': return activeIndex <= 0 ? length - 1 : activeIndex - 1;
    case 'pageDown': return Math.min(length - 1, fromIndex + SPOTLIGHT_PAGE_STEP);
    case 'pageUp': return Math.max(0, fromIndex - SPOTLIGHT_PAGE_STEP);
    case 'home': return 0;
    case 'end': return length - 1;
  }
  return activeIndex;
}

// ── chapter data (spotlight only) ────────────────────────────────────────────

let chapterIndexPromise = null;
/** The site-wide index from the Vite plugin; empty when served without it. */
function loadChapterIndex() {
  // A literal id: Vite resolves it to the plugin's virtual module (vite/index.js).
  chapterIndexPromise ??= import('virtual:kmwc-chapters').then(
    (chapterIndexModule) => chapterIndexModule.default || [],
    () => []
  );
  return chapterIndexPromise;
}

function getCurrentPageHref() {
  return decodeURIComponent(location.pathname.split('/').pop() || DEFAULT_INDEX_HREF);
}

const isCurrentPage = (pageHref, currentPageHref) => pageHref === currentPageHref || pageHref.replace(/\.html$/, '') === currentPageHref;

/** The current page's chapters, read from the DOM (same shape as the index entries). */
function getLivePageChapters(currentPageHref) {
  const pageTitle = document.querySelector('h1')?.textContent.trim() || document.title;
  return ensureSectionAnchors().map((section) => {
    const code = getChapterCode(section.label);
    return {
      code,
      title: getChapterTitle(section.label),
      label: section.label,
      pageHref: currentPageHref,
      pageTitle,
      href: `${currentPageHref}#${code ? code.toLowerCase() : section.id}`,
    };
  });
}

/** This page first (live), then every other page from the index. */
function mapToSearchedChapters(indexedChapters) {
  const currentPageHref = getCurrentPageHref();
  const otherPageChapters = indexedChapters.filter((chapter) => !isCurrentPage(chapter.pageHref, currentPageHref));
  return [...getLivePageChapters(currentPageHref), ...otherPageChapters];
}

// ── the spotlight ────────────────────────────────────────────────────────────

let mountedSpotlight = null;

/**
 * Mount (or remount) the spotlight. Returns null when the site turned it off.
 * @returns {{ open(): void, close(): void, toggle(): void, unmount(): void } | null}
 */
export function mountSpotlight() {
  mountedSpotlight?.unmount();
  mountedSpotlight = null;
  if (!getPageConfig().isSpotlightEnabled) return null;

  const classes = SPOTLIGHT_CLASSES;
  const shell = createShell();
  const { root, backdrop, container, closeButton, input, results, footer, live } = shell;
  footer.innerHTML = renderFooterHtml();

  const shortcutKeycap = getChordKeycap(SPOTLIGHT_OPEN_KEY);
  const triggerButton = createButton(classes.trigger);
  triggerButton.setAttribute('aria-label', `${SPOTLIGHT_LABELS.dialogLabel} (${shortcutKeycap})`);
  triggerButton.title = `${SPOTLIGHT_LABELS.dialogLabel} (${shortcutKeycap})`;
  triggerButton.innerHTML = `${SEARCH_ICON_HTML}<kbd class="${classes.triggerKey}">${shortcutKeycap}</kbd>`;

  document.body.append(triggerButton, root);
  const fullscreenQuery = window.matchMedia?.(SPOTLIGHT_FULLSCREEN_MEDIA);

  // ── state ────────────────────────────────────────────────────────────────
  let isOpen = false;
  let searchedChapters = [];
  let shownChapters = [];
  let activeIndex = -1;
  let returnFocusElement = null;
  let releaseScroll = null;
  let closingAnimation = null;

  // ── render ───────────────────────────────────────────────────────────────
  function renderResults() {
    const needle = input.value;
    const currentPageHref = getCurrentPageHref();
    shownChapters = searchChapters(searchedChapters, needle);
    activeIndex = shownChapters.length ? 0 : -1;
    const getGroupHeading = (pageHref) => {
      const pageTitle = shownChapters.find((chapter) => chapter.pageHref === pageHref)?.pageTitle ?? pageHref;
      return isCurrentPage(pageHref, currentPageHref) ? renderLabel(SPOTLIGHT_LABELS.thisPage, { page: pageTitle }) : pageTitle;
    };
    if (shownChapters.length) results.innerHTML = renderRowsHtml(shownChapters, activeIndex, needle, getGroupHeading);
    else {
      const emptyText = searchedChapters.length ? renderLabel(SPOTLIGHT_LABELS.noResults, { query: needle.trim() }) : SPOTLIGHT_LABELS.noChapters;
      results.innerHTML = `<div class="${classes.empty}">${mapToEscapedHtml(emptyText)}</div>`;
    }
    live.textContent = renderLabel(SPOTLIGHT_LABELS.resultsCount, { count: shownChapters.length });
    reconcileActiveItem();
  }

  // mirrors web-commandpalette src/render.ts Renderer #paintActive() + #reconcileActiveDescendant() (core createActiveDescendant: ARIA + scroll the list)
  function reconcileActiveItem() {
    const previousItem = results.querySelector(`.${classes.itemActive}`);
    const nextItem = activeIndex >= 0 ? results.querySelector(`#${getItemId(activeIndex)}`) : null;
    if (previousItem !== nextItem) {
      if (previousItem) {
        previousItem.classList.remove(classes.itemActive);
        previousItem.setAttribute('aria-selected', 'false');
      }
      if (nextItem) {
        nextItem.classList.add(classes.itemActive);
        nextItem.setAttribute('aria-selected', 'true');
      }
    }
    if (activeIndex >= 0) input.setAttribute('aria-activedescendant', getItemId(activeIndex));
    else input.removeAttribute('aria-activedescendant');
    if (nextItem) scrollItemIntoResults(nextItem);
  }

  /** Scroll the results list (never the page) so `item` shows: the nearest edge, like `block: 'nearest'`. */
  // mirrors web-components-core dom/scroll-container.ts scrollIntoContainer() (vertical, container = the list)
  function scrollItemIntoResults(item) {
    const listTop = results.getBoundingClientRect().top + results.clientTop;
    const listBottom = listTop + results.clientHeight;
    const itemBox = item.getBoundingClientRect();
    if (itemBox.top < listTop) results.scrollTop += itemBox.top - listTop;
    else if (itemBox.bottom > listBottom) results.scrollTop += Math.min(itemBox.bottom - listBottom, itemBox.top - listTop);
  }

  function setActiveIndex(index) {
    if (index < 0 || index >= shownChapters.length || index === activeIndex) return;
    activeIndex = index;
    reconcileActiveItem();
  }

  // ── commit (spotlight only: rows are links) ──────────────────────────────
  function commitChapter(chapter, isNewTab) {
    if (!chapter) return;
    if (isNewTab) {
      window.open(chapter.href, '_blank', 'noopener');
      return;
    }
    close();
    if (!isCurrentPage(chapter.pageHref, getCurrentPageHref())) {
      location.href = chapter.href;
      return;
    }
    const hash = chapter.href.slice(chapter.href.indexOf('#'));
    // Same hash again fires no hashchange — scroll ourselves.
    if (location.hash === hash) scrollToChapterHash(hash);
    else location.hash = hash;
  }

  // ── open / close ─────────────────────────────────────────────────────────
  // mirrors web-commandpalette src/web-component.ts open()
  function open() {
    // Re-opened while the closing animation runs: stop it, the dialog animates in again.
    completeClosingNow();
    if (isOpen) return;
    isOpen = true;
    returnFocusElement = getDeepActiveElement();
    input.value = '';
    root.classList.toggle(classes.rootFullscreen, !!fullscreenQuery?.matches);
    root.classList.add(classes.rootActive);
    releaseScroll = lockBodyScroll();
    loadChapterIndex().then((indexedChapters) => {
      searchedChapters = mapToSearchedChapters(indexedChapters);
      if (isOpen) renderResults();
    });
    input.focus();
  }

  /**
   * Closed at once — scroll lock and focus return happen now; only the exit animation (backdrop
   * fade, dialog slide-up) plays after, then the dialog hides. Reduced motion / the phone sheet:
   * no animation, it hides at once.
   */
  // mirrors web-commandpalette src/web-component.ts close()
  function close() {
    if (!isOpen) return;
    isOpen = false;
    releaseScroll?.();
    releaseScroll = null;
    const backElement = returnFocusElement;
    returnFocusElement = null;
    // Blur first: when focus came from <body> (not focusable), it would otherwise stay in the hidden input.
    input.blur();
    if (backElement?.isConnected && typeof backElement.focus === 'function') backElement.focus();
    animateClose();
  }

  // mirrors web-commandpalette src/web-component.ts #animateClose() (core animateOut: done once every animation ends)
  function animateClose() {
    container.classList.add(classes.containerClosing);
    backdrop.classList.add(classes.backdropClosing);
    const animations = [container, backdrop].flatMap((element) => element.getAnimations?.() ?? []);
    if (!animations.length) {
      removeDialog();
      return;
    }
    const closing = { isCancelled: false };
    closingAnimation = closing;
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!closing.isCancelled) removeDialog();
    });
  }

  // mirrors web-commandpalette src/web-component.ts #removeDialog()
  function removeDialog() {
    closingAnimation = null;
    root.classList.remove(classes.rootActive);
    container.classList.remove(classes.containerClosing);
    backdrop.classList.remove(classes.backdropClosing);
  }

  // mirrors web-commandpalette src/web-component.ts #completeClosingNow()
  function completeClosingNow() {
    if (!closingAnimation) return;
    closingAnimation.isCancelled = true;
    removeDialog();
  }

  // mirrors web-commandpalette src/web-component.ts toggle()
  function toggle() {
    if (isOpen) close();
    else open();
  }

  // ── events ───────────────────────────────────────────────────────────────
  // Safari doesn't focus a clicked button: focus the trigger first, so closing returns focus to it.
  triggerButton.addEventListener('click', () => {
    triggerButton.focus({ preventScroll: true });
    open();
  });
  input.addEventListener('input', renderResults);

  // mirrors web-commandpalette src/keyboard.ts handleInputKeydown() (no wizard / paging / favorites keys)
  input.addEventListener('keydown', (event) => {
    if (isImeEnter(event)) return;
    const direction = KEY_DIRECTIONS[event.key];
    if (direction) {
      event.preventDefault();
      setActiveIndex(getMovedIndex(activeIndex, shownChapters.length, direction));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commitChapter(shownChapters[activeIndex], event.ctrlKey || event.metaKey);
    } else if (event.key === 'Tab') {
      event.preventDefault(); // wcp: Tab selects one wizard step — a jump list has none; keep focus here
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  // Keep focus in the input while clicking rows (the click still follows the link).
  results.addEventListener('mousedown', (event) => event.preventDefault());

  results.addEventListener('pointermove', (event) => {
    const itemElement = event.target.closest?.('[data-index]');
    if (itemElement) setActiveIndex(Number(itemElement.dataset.index));
  });

  results.addEventListener('click', (event) => {
    const itemElement = event.target.closest?.('[data-index]');
    // Modified clicks (new tab / window) are the browser's.
    if (!itemElement || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    commitChapter(shownChapters[Number(itemElement.dataset.index)], false);
  });

  backdrop.addEventListener('click', close);
  closeButton.addEventListener('click', close);

  // Focus trap: from anywhere else in the dialog (the fullscreen close button) Tab returns to the input.
  // mirrors web-commandpalette src/web-component.ts container keydown (no feedback line)
  container.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && event.target !== input) {
      event.preventDefault();
      input.focus();
    } else if (event.key === 'Escape' && event.target !== input) {
      event.preventDefault();
      close();
    }
  });

  // mirrors web-commandpalette src/keyboard.ts bindGlobalKeys() (the Mod+openKey binding only — no `g <letter>` sequences)
  // and the guard of core actions/shortcut.ts bindShortcuts(): a page handler's preventDefault() and an IME composition keep the key
  const handleDocumentKeydown = (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (isModChord(event, SPOTLIGHT_OPEN_KEY)) {
      event.preventDefault();
      toggle();
    }
  };
  document.addEventListener('keydown', handleDocumentKeydown);

  // Warm the index once the page is idle, so the first open is instant.
  (window.requestIdleCallback || setTimeout)(() => loadChapterIndex());

  mountedSpotlight = {
    open,
    close,
    toggle,
    unmount() {
      document.removeEventListener('keydown', handleDocumentKeydown);
      close();
      triggerButton.remove();
      root.remove();
    },
  };
  return mountedSpotlight;
}
