/**
 * The spotlight's markup — MIRRORS web-commandpalette src/render.ts (the
 * dialog shell, rows, page sections, footer hints) in devkit naming; see
 * scripts/spotlight-mirror.json. Spotlight-only: rows are links, and a chapter's
 * section code takes the row's icon slot.
 */
import { SPOTLIGHT_CLASSES, SPOTLIGHT_ITEM_ID_PREFIX, SPOTLIGHT_RESULTS_ID } from './constants.js';
import { renderHighlightedText } from './chapter-search.js';
import { getChordKeycap, getKeyLabel } from './keyboard.js';
import { mapToEscapedHtml } from '../helpers/html.js';

export const SPOTLIGHT_LABELS = {
  dialogLabel: 'Search chapters',
  placeholder: 'Search chapters — code (TH07) or title',
  close: 'Close',
  navigate: 'Navigate',
  jump: 'Jump',
  newTab: 'New tab',
  noResults: 'No chapter matches “{query}”',
  noChapters: 'No chapters indexed',
  resultsCount: '{count} chapters',
  thisPage: '{page} · this page',
};

export const SEARCH_ICON_HTML =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line>' +
  '</svg>';
const CLOSE_ICON_HTML =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>';

/** A row's element id (the input's `aria-activedescendant` points at it). */
export const getItemId = (index) => `${SPOTLIGHT_ITEM_ID_PREFIX}${index}`;

/** A label with its `{name}` placeholders filled from `values`; an unknown one stays. */
export const renderLabel = (template, values) => template.replace(/\{(\w+)\}/g, (placeholder, name) => (name in values ? String(values[name]) : placeholder));

/** The dialog shell. */
// mirrors web-commandpalette src/render.ts createShell() (no tokens / context pill / confirmation);
// the results list is no tab stop of its own (core createActiveDescendant): the input is the one stop
export function createShell() {
  const classes = SPOTLIGHT_CLASSES;
  const labels = SPOTLIGHT_LABELS;
  const root = document.createElement('div');
  root.className = classes.root;
  root.innerHTML = `
    <div class="${classes.backdrop}"></div>
    <div class="${classes.container}" role="dialog" aria-modal="true" aria-label="${labels.dialogLabel}">
      <div class="${classes.fullscreenBar}">
        <span class="${classes.fullscreenTitle}">${labels.dialogLabel}</span>
        <button type="button" class="${classes.close}" aria-label="${labels.close}">${CLOSE_ICON_HTML}</button>
      </div>
      <div class="${classes.search}">
        <div class="${classes.inputWrapper}">
          <input type="text" class="${classes.input}" autocomplete="off" spellcheck="false" placeholder="${labels.placeholder}"
            aria-label="${labels.dialogLabel}" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="${SPOTLIGHT_RESULTS_ID}">
        </div>
      </div>
      <div class="${classes.results}" id="${SPOTLIGHT_RESULTS_ID}" role="listbox" tabindex="-1"></div>
      <div class="${classes.footer}"></div>
      <div class="${classes.live}" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  const query = (className) => root.querySelector(`.${className}`);
  return {
    root,
    backdrop: query(classes.backdrop),
    container: query(classes.container),
    closeButton: query(classes.close),
    input: query(classes.input),
    results: query(classes.results),
    footer: query(classes.footer),
    live: query(classes.live),
  };
}

// mirrors web-commandpalette src/render.ts itemHtml() (a link; the code takes the icon slot)
function renderItemHtml(chapter, index, isActive, needle) {
  const classes = SPOTLIGHT_CLASSES;
  return (
    `<a class="${classes.item}${isActive ? ` ${classes.itemActive}` : ''}"` +
    ` id="${getItemId(index)}" data-index="${index}" role="option" aria-selected="${isActive}" href="${mapToEscapedHtml(chapter.href)}">` +
    (chapter.code ? `<span class="${classes.itemCode}"><bdi>${renderHighlightedText(chapter.code, needle)}</bdi></span>` : '') +
    `<span class="${classes.itemContent}">` +
    `<span class="${classes.itemTitle}"><bdi>${renderHighlightedText(chapter.title, needle)}</bdi></span>` +
    `</span>` +
    `</a>`
  );
}

/** A heading + rows. */
// mirrors web-commandpalette src/render.ts sectionHtml()
function renderSectionHtml(heading, rowsHtml) {
  const classes = SPOTLIGHT_CLASSES;
  return (
    `<div class="${classes.homeSection}" role="group"${heading ? ` aria-label="${mapToEscapedHtml(heading)}"` : ''}>` +
    (heading ? `<div class="${classes.homeHeading}"><span aria-hidden="true">${mapToEscapedHtml(heading)}</span></div>` : '') +
    `${rowsHtml}</div>`
  );
}

/** Rows, with a heading section per run of the same page. */
// mirrors web-commandpalette src/render.ts rowsHtml()
export function renderRowsHtml(chapters, activeIndex, needle, getGroupHeading) {
  let html = '';
  let group;
  let rowsHtml = '';
  const flush = () => {
    html += group ? renderSectionHtml(getGroupHeading(group), rowsHtml) : rowsHtml;
    rowsHtml = '';
  };
  chapters.forEach((chapter, index) => {
    if (chapter.pageHref !== group) {
      flush();
      group = chapter.pageHref;
    }
    rowsHtml += renderItemHtml(chapter, index, index === activeIndex, needle);
  });
  flush();
  return html;
}

// mirrors web-commandpalette src/render.ts footerHtml() hint() — key labels per OS through core formatShortcut
export function renderFooterHtml() {
  const classes = SPOTLIGHT_CLASSES;
  const labels = SPOTLIGHT_LABELS;
  const renderHint = (key, text) =>
    `<div class="${classes.hint}"><span class="${classes.key}">${mapToEscapedHtml(key)}</span><span>${mapToEscapedHtml(text)}</span></div>`;
  return [
    renderHint(getKeyLabel('ArrowUp') + getKeyLabel('ArrowDown'), labels.navigate),
    renderHint(getKeyLabel('Enter'), labels.jump),
    renderHint(getChordKeycap('Enter'), labels.newTab),
    renderHint(getKeyLabel('Escape'), labels.close),
  ].join('');
}
