/**
 * `@keenmate/web-components-devkit/examples` — named exports for example pages.
 * The page-level helpers (styles, chapter nav, spotlight, copy-links, version
 * badge, theme switch) are mounted automatically by the Vite plugin; import from here
 * only for the opt-in bits (controls persistence, index page) or to drive a
 * helper manually.
 */
export { attachControlsPersistence } from './controls-persistence.js';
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
export { attachDemoCodeTabs, attachDemoCopyButtons } from './demo-code.js';
export { attachStackedTables } from './table-stack.js';
export { attachWidthReadouts } from './resize-frame.js';
export { attachCssVariableControls, renderCssVariablesText } from './css-variables.js';
export { attachValueReadouts, renderValueText } from './value-readout.js';
export { attachDemoWiring, parseCallSpec } from './demo-wiring.js';
export { attachBuilder } from './builder.js';
export { mountPageFooter, renderFooterLineHtml } from './page-footer.js';
export { appendLogLine } from './log-line.js';
export { mountThemeSwitch, setTheme, getSavedTheme } from './theme-switch.js';
export { ensureSectionAnchors, generateSlug, getHeadingLabel, getChapterCode, mapToCodeKey, findSectionByHash } from './sections.js';
export { getPageConfig } from './page-config.js';
export { attachDomReadyHandler } from './dom.js';
// The constants a page or another site reads: the classes a hand-built index, footer or log panel
// uses, the theme names and storage, the chapter-code pattern, the font-link event. The kit's own
// classes, selectors and ids stay internal.
export {
  CHAPTER_CODE_PATTERN,
  INDEX_PAGE_CLASSES,
  PAGE_FOOTER_CLASSES,
  LOG_LINE_CLASSES,
  LOG_LINE_VARIANT_CLASSES,
  FONT_LINK_LOAD_EVENT,
  THEMES,
  DEFAULT_THEME,
  THEME_ATTRIBUTE,
  THEME_STORAGE_KEY,
} from './constants.js';
