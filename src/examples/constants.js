/**
 * Side layer: every class name, selector, id and storage key the examples kit
 * emits or reads. Kit-generated DOM follows the rulebook's prefix + BEM rule
 * (`kmwc__element--modifier` shape, block `kmwc-<feature>`); the page
 * vocabulary authors write (`.card`, `.controls`, …) is deliberately NOT here
 * — it's styled by the kit but owned by the pages.
 */

/** The chapter nav's texts: its title on one page and on the index (cross-page), and the link back. */
export const CHAPTER_NAV_LABELS = {
  pageTitle: 'On this page',
  crossPageTitle: 'Examples',
  backLink: '← Back to Examples',
};

/** The page config's `mode`: the dev server or a built site. */
export const PAGE_MODES = { dev: 'dev', build: 'build' };

export const CHAPTER_NAV_CLASSES = {
  root: 'kmwc-chapter-nav',
  rootOpen: 'kmwc-chapter-nav--open',
  toggle: 'kmwc-chapter-nav__toggle',
  panel: 'kmwc-chapter-nav__panel',
  back: 'kmwc-chapter-nav__back',
  title: 'kmwc-chapter-nav__title',
  list: 'kmwc-chapter-nav__list',
  item: 'kmwc-chapter-nav__item',
  itemActive: 'kmwc-chapter-nav__item--active',
};

export const CHAPTER_NAV_PANEL_ID = 'kmwc-chapter-nav-panel';

/**
 * Spotlight: the cross-page chapter search (spotlight.js). Element names
 * mirror web-commandpalette's `pa-command-palette__*` shell (pure-admin's
 * canonical command-palette snippet) under the kit prefix; `trigger` and
 * `itemCode` are the spotlight's own.
 */
export const SPOTLIGHT_CLASSES = {
  root: 'kmwc-spotlight',
  rootActive: 'kmwc-spotlight--active',
  rootFullscreen: 'kmwc-spotlight--fullscreen',
  backdrop: 'kmwc-spotlight__backdrop',
  backdropClosing: 'kmwc-spotlight__backdrop--closing',
  container: 'kmwc-spotlight__container',
  containerClosing: 'kmwc-spotlight__container--closing',
  fullscreenBar: 'kmwc-spotlight__fullscreen-bar',
  fullscreenTitle: 'kmwc-spotlight__fullscreen-title',
  close: 'kmwc-spotlight__close',
  search: 'kmwc-spotlight__search',
  inputWrapper: 'kmwc-spotlight__input-wrapper',
  input: 'kmwc-spotlight__input',
  results: 'kmwc-spotlight__results',
  homeSection: 'kmwc-spotlight__home-section',
  homeHeading: 'kmwc-spotlight__home-heading',
  item: 'kmwc-spotlight__item',
  itemActive: 'kmwc-spotlight__item--active',
  itemCode: 'kmwc-spotlight__item-code',
  itemContent: 'kmwc-spotlight__item-content',
  itemTitle: 'kmwc-spotlight__item-title',
  empty: 'kmwc-spotlight__empty',
  footer: 'kmwc-spotlight__footer',
  hint: 'kmwc-spotlight__hint',
  key: 'kmwc-spotlight__key',
  live: 'kmwc-spotlight__live',
  trigger: 'kmwc-spotlight__trigger',
  triggerKey: 'kmwc-spotlight__trigger-key',
};

export const SPOTLIGHT_RESULTS_ID = 'kmwc-spotlight-results';
export const SPOTLIGHT_ITEM_ID_PREFIX = 'kmwc-spotlight-item-';
/** The Ctrl/⌘ + letter that toggles the spotlight (wcp: `openKey`, default `k`). */
export const SPOTLIGHT_OPEN_KEY = 'k';
/** PgUp / PgDn step (wcp palette.ts PAGE_STEP). */
export const SPOTLIGHT_PAGE_STEP = 8;
/** Touch phone → fullscreen sheet (wcp: core's device classification, approximated in CSS terms). */
export const SPOTLIGHT_FULLSCREEN_MEDIA = '(pointer: coarse) and (max-width: 768px)';
/** core's shared scroll lock: `globalThis[Symbol.for(key)]`, so the spotlight and a component's sheet share one count. */
export const SCROLL_LOCK_STATE_KEY = 'km-scroll-lock';
/** Inline styles the lock writes on <body> / <html> and restores (core scroll-lock.ts). */
export const SCROLL_LOCK_BODY_PROPERTIES = ['position', 'top', 'left', 'right', 'width', 'overflow', 'padding-right'];
export const SCROLL_LOCK_ROOT_PROPERTIES = ['overflow-x'];

/**
 * A section code at the start of a heading label: `TH07 · Title` (rulebook
 * example-pages.md). Forgiving on purpose — `EV4b` counts; enforcing the
 * format is the rulebook check's job.
 */
export const CHAPTER_CODE_PATTERN = /^([A-Z]{2,3}\d+[a-z]?)\s*·\s*/;

export const COPY_LINK_CLASSES = {
  root: 'kmwc-copy-link',
  rootCopied: 'kmwc-copy-link--copied',
  rootFailed: 'kmwc-copy-link--failed',
  icon: 'kmwc-copy-link__icon',
  iconLink: 'kmwc-copy-link__icon--link',
  iconCheck: 'kmwc-copy-link__icon--check',
  label: 'kmwc-copy-link__label',
};

export const INDEX_PAGE_CLASSES = {
  body: 'kmwc-index',
  page: 'kmwc-index__page',
  header: 'kmwc-index__header',
  tagline: 'kmwc-index__tagline',
  version: 'kmwc-index__version',
  cards: 'kmwc-index__cards',
  card: 'kmwc-index__card',
  icon: 'kmwc-index__icon',
  cardTitle: 'kmwc-index__card-title',
  cardDescription: 'kmwc-index__card-description',
  badge: 'kmwc-index__badge',
  footer: 'kmwc-index__footer',
  devkit: 'kmwc-index__devkit',
};

/** The footer the kit appends to every example page but the index (page-footer.js). */
export const PAGE_FOOTER_CLASSES = {
  root: 'kmwc-page-footer',
  devkit: 'kmwc-page-footer__devkit',
};

/**
 * appendLogLine() (log-line.js). The one exception to "kit DOM is kmwc-prefixed":
 * it writes the `.log-line` page vocabulary (widgets.css) so a line it adds is the
 * same markup a page writes by hand. `variant` is the contract's role name
 * (D-NC-23); it maps onto the existing line modifiers.
 */
export const LOG_LINE_CLASSES = {
  root: 'log-line',
  time: 'log-line__time',
  name: 'log-line__name',
};

export const LOG_LINE_VARIANT_CLASSES = {
  info: 'log-line--info',
  success: 'log-line--ok',
  warning: 'log-line--warn',
  danger: 'log-line--err',
};

/**
 * attachWidthReadouts() (resize-frame.js, css/resize-frame.css). Like the log line, page
 * vocabulary the kit writes to: the page authors the `.resize-frame` and the
 * `.width-readout`; the kit keeps the readout's width and its narrow modifier current.
 */
export const RESIZE_FRAME_CLASSES = {
  frame: 'resize-frame',
  readout: 'width-readout',
  readoutNarrow: 'width-readout--narrow',
};
/** On a readout: the id of the element it measures (empty → the `.resize-frame` it sits in). */
export const WIDTH_READOUT_ATTRIBUTE = 'data-kmwc-width-readout';
/** On a readout: below this many px the readout turns `--narrow` (the component's own threshold). */
export const NARROW_BELOW_ATTRIBUTE = 'data-kmwc-narrow-below';

/**
 * CSS-variable controls (css-variables.js): an input carrying the variable name sets it on
 * the page (or on the elements `data-kmwc-css-target` selects), `<output for>` shows it.
 */
export const CSS_VARIABLE_ATTRIBUTES = {
  variable: 'data-kmwc-css-variable',
  unit: 'data-kmwc-css-unit',
  target: 'data-kmwc-css-target',
  startIsDefault: 'data-kmwc-css-start-is-default',
  readout: 'data-kmwc-css-variables-readout',
  reset: 'data-kmwc-css-variables-reset',
  fontLink: 'data-kmwc-font-link',
  fontLinkLoad: 'data-kmwc-font-link-load',
};
/** The `<link>` the font-link control adds to <head>. */
export const FONT_LINK_ELEMENT_ID = 'kmwc-font-link';
/** Dispatched on `document` after a font link loads — `detail: { url, fontFamily }` (a page passes the URL into a shadow root). */
export const FONT_LINK_LOAD_EVENT = 'kmwc-font-link-load';

/**
 * Dispatched (not bubbling) on a `data-kmwc-call` target after its steps ran — value readouts of that
 * element re-read on it, so `search('an')` shows in a `searchTerm` readout without an event of its own.
 */
export const CALL_DONE_EVENT = 'kmwc-call-done';

/** Value readouts (value-readout.js): a `<pre>` showing an element's property, kept current on its events. */
export const VALUE_READOUT_ATTRIBUTES = {
  source: 'data-kmwc-value-readout',
  property: 'data-kmwc-property',
  events: 'data-kmwc-event',
};

/**
 * Demo wiring (demo-wiring.js): a button calls a component's methods, a control sets one of its
 * attributes, a log panel lists its events, a button empties an element, a button resets a panel.
 */
export const DEMO_WIRING_ATTRIBUTES = {
  call: 'data-kmwc-call',
  callOutput: 'data-kmwc-call-output',
  attribute: 'data-kmwc-attribute',
  unchecked: 'data-kmwc-unchecked',
  eventLog: 'data-kmwc-event-log',
  clear: 'data-kmwc-clear',
  reset: 'data-kmwc-reset',
};

/** <kmwc-demo> output (rendered at build time by page-composer.js) + the kit's copy button. */
export const DEMO_CLASSES = {
  root: 'kmwc-demo',
  rootCodeHidden: 'kmwc-demo--code-hidden',
  preview: 'kmwc-demo__preview',
  tabs: 'kmwc-demo__tabs',
  tab: 'kmwc-demo__tab',
  codeToggle: 'kmwc-demo__code-toggle',
  code: 'kmwc-demo__code',
  copyButton: 'kmwc-demo__copy',
  copyButtonCopied: 'kmwc-demo__copy--copied',
};

/** The tabs a demo's code is split into (page-composer.js): the component markup, each shown script, the controls (`controls-shown` only). */
export const DEMO_CODE_TAB_LABELS = { markup: 'HTML', script: 'JS', controls: 'Controls' };
/** A demo's top-level elements with one of these classes are its controls (blocks.md 2, 2b): not in the HTML tab. */
export const DEMO_CONTROL_CLASS_NAMES = ['control-panel', 'controls'];
/** The Hide code / Show code toggle, and where the choice is kept — one for every demo of every page. */
export const DEMO_CODE_TOGGLE_LABELS = { hide: 'Hide code', show: 'Show code' };
export const DEMO_CODE_HIDDEN_STORAGE_KEY = 'kmwc:examples:demo-code-hidden';

/**
 * Code blocks that get the kit's Copy button: every demo's, and a hand-written
 * `.code-block` that names its language (it holds code to read; one without
 * may be an output a script fills).
 */
export const COPYABLE_CODE_SELECTOR = `.${DEMO_CLASSES.code}, .code-block[data-language]`;

export const THEME_SWITCH_CLASSES = {
  root: 'kmwc-theme-switch',
  icon: 'kmwc-theme-switch__icon',
};

/** Section containers and the chips that must not leak into a heading label. */
export const SECTION_CONTAINER_SELECTOR = '.container';
export const SECTION_SELECTOR = '.card, .example-section';
export const HEADING_CHIP_SELECTOR = `.badge, .${COPY_LINK_CLASSES.root}`;

/**
 * Tables that stack into cards on a phone (table-stack.js, css/tables.css):
 * every API table, unless `.table-scroll` keeps it a scrolling grid; any other
 * table opts in with `.table-stack`. Page vocabulary, kept here because the
 * kit's JS reads it.
 */
export const STACKED_TABLE_SELECTOR = '.reference-table:not(.table-scroll), .table-stack';
/** The cell attribute that carries its column name (css/tables.css shows it with attr()). */
export const STACKED_TABLE_LABEL_ATTRIBUTE = 'data-label';
export const STACKED_TABLE_ROLES = {
  table: 'table',
  rowGroup: 'rowgroup',
  row: 'row',
  columnHeader: 'columnheader',
  rowHeader: 'rowheader',
  cell: 'cell',
};

/** The attribute that marks a version badge; `#version-badge` is the legacy id. */
export const VERSION_BADGE_ATTRIBUTE = 'data-kmwc-version';
export const VERSION_BADGE_SELECTOR = `[${VERSION_BADGE_ATTRIBUTE}], #version-badge`;

export const DEFAULT_INDEX_HREF = 'index.html';

/** `window[PAGE_CONFIG_GLOBAL]`: the page config the Vite plugin injects into every example page's <head>. */
export const PAGE_CONFIG_GLOBAL = '__KMWC__';
/** `window[CHAPTER_NAV_ITEMS_GLOBAL]`: the index page's cross-page list for the chapter nav. */
export const CHAPTER_NAV_ITEMS_GLOBAL = 'CHAPTER_NAV_ITEMS';

/** Page theme: `data-theme` on <html> — the same signal components react to. */
export const THEME_ATTRIBUTE = 'theme';
export const THEME_STORAGE_KEY = 'kmwc:examples:theme';
export const THEMES = ['light', 'dark', 'auto'];
export const DEFAULT_THEME = 'light';

/** A chapter counts as "current" once its top is within this many px of the viewport top. */
export const ACTIVE_CHAPTER_OFFSET_PX = 120;
export const COPY_FEEDBACK_DURATION_MS = 1600;

/**
 * The page's one polite live region (role="status", visually hidden): kit feedback a screen
 * reader would otherwise miss, such as a copy button's result.
 */
export const LIVE_REGION_CLASS = 'kmwc-live-region';
export const COPY_ANNOUNCEMENTS = {
  copied: 'Copied to the clipboard',
  failed: 'Copy failed — press Ctrl+C or Cmd+C to copy',
};

/** The builder (builder.js): the control each manifest type gets (builder-model.js). */
export const BUILDER_CONTROL_KINDS = {
  boolean: 'boolean',
  tristate: 'tristate',
  enum: 'enum',
  number: 'number',
  text: 'text',
  json: 'json',
};

/** `format` of a saved / exported builder preset — an import without it is refused. */
export const BUILDER_PRESET_FORMAT = 'kmwc-builder-preset';

/** Where the builder keeps its state: `<storagePrefix>:examples:builder:<tag>` → { current, presets }. */
export const BUILDER_STORAGE_KEY_PART = 'examples:builder';

/** Debounce of the autosave and of applying a data box while the reader types. */
export const BUILDER_TYPING_DELAY_MS = 400;

export const BUILDER_CLASSES = {
  root: 'kmwc-builder',
  toolbar: 'kmwc-builder__toolbar',
  presetField: 'kmwc-builder__preset-field',
  reset: 'kmwc-builder__reset',
  body: 'kmwc-builder__body',
  preview: 'kmwc-builder__preview',
  stage: 'kmwc-builder__stage',
  section: 'kmwc-builder__section',
  sectionHeader: 'kmwc-builder__section-header',
  sectionTitle: 'kmwc-builder__section-title',
  dataField: 'kmwc-builder__data-field',
  status: 'kmwc-builder__status',
  statusError: 'kmwc-builder__status--error',
  markup: 'kmwc-builder__markup',
  properties: 'kmwc-builder__properties',
  filter: 'kmwc-builder__filter',
  group: 'kmwc-builder__group',
  groupCount: 'kmwc-builder__group-count',
  row: 'kmwc-builder__row',
  rowChanged: 'kmwc-builder__row--changed',
  name: 'kmwc-builder__name',
  defaultHint: 'kmwc-builder__default',
  deprecated: 'kmwc-builder__deprecated',
  info: 'kmwc-builder__info',
  description: 'kmwc-builder__description',
};

/** The builder's texts. */
export const BUILDER_LABELS = {
  presetSelect: 'Preset',
  presetPlaceholder: '(no preset)',
  presetName: 'Preset name',
  save: 'Save',
  delete: 'Delete',
  export: 'Export',
  import: 'Import',
  isDataIncluded: 'with data',
  reset: 'Reset',
  data: 'Data',
  loadFile: 'Load file',
  markup: 'Markup',
  copy: 'Copy',
  copied: 'Copied!',
  filter: 'Filter properties',
  otherGroup: 'Other attributes',
  cssVariablesGroup: 'CSS variables',
  unset: '(unset)',
  defaultPrefix: 'default',
  deprecated: 'deprecated',
  aboutPrefix: 'About',
};
