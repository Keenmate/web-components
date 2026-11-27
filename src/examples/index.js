/**
 * `@keenmate/web-components-devkit/examples` — named exports for example pages.
 * The page-level helpers (styles, chapter nav, spotlight, copy-links, version
 * badge, theme switch) are mounted automatically by the Vite plugin; import from here
 * only for the opt-in bits (controls persistence, index page) or to drive a
 * helper manually.
 */
export { attachControlsPersistence, getControlsStorageKey } from './controls-persistence.js';
export { renderExamplesIndex } from './index-page.js';
export { mountExamplesKit } from './kit.js';
export { mountChapterNav } from './chapter-nav.js';
export { mountSpotlight } from './spotlight.js';
export { attachChapterLinks, scrollToChapterHash } from './chapter-links.js';
export { searchChapters, hasMatchingField, renderHighlightedText } from './chapter-search.js';
export { mapToEscapedHtml } from '../helpers/html.js';
export { attachCopyLinks, getSectionUrl } from './copy-link.js';
export { copyText } from './clipboard.js';
export { renderVersionBadges, getVersionLabel } from './version-badge.js';
export { attachDemoCopyButtons } from './demo-code.js';
export { attachStackedTables } from './table-stack.js';
export { attachWidthReadouts } from './resize-frame.js';
export { attachCssVariableControls, renderCssVariablesText } from './css-variables.js';
export { attachValueReadouts, renderValueText } from './value-readout.js';
export { mountPageFooter, renderFooterLineHtml } from './page-footer.js';
export { appendLogLine } from './log-line.js';
export { mountThemeSwitch, setTheme, getSavedTheme } from './theme-switch.js';
export { ensureSectionAnchors, generateSlug, getHeadingLabel, getChapterCode, mapToCodeKey, findSectionByHash } from './sections.js';
export { getPageConfig } from './page-config.js';
export { attachDomReadyHandler } from './dom.js';
export * from './constants.js';
