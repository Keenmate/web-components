export interface KmwcPageConfig {
  id: string;
  title: string;
  tagline: string;
  version: string;
  packageName: string;
  buildTimestamp: string | null;
  mode: 'dev' | 'build';
  canonicalOrigin: string;
  storagePrefix: string;
  isSpotlightEnabled: boolean;
  repository: string;
  homepage: string;
  /** The @keenmate/web-components-devkit version that built the page (shown in the page footers). */
  devkitVersion: string;
  devkitHomepage: string;
}

/** One card on the examples index (plain data model). */
export interface ExamplePage {
  href: string;
  title: string;
  description?: string;
  icon?: string;
  badge?: string;
}

export interface ExamplesIndexConfig {
  pages: ExamplePage[];
  title?: string;
  tagline?: string;
  links?: Array<{ label: string; href: string }>;
  /** Where the page is rendered; defaults to <body>. */
  containerElement?: Element;
  /** @deprecated use `containerElement` (still read). */
  containerEl?: Element;
}

export interface ChapterNavConfig {
  /** Cross-page jump list (the index passes its registry). */
  items?: Array<{ label: string; href: string }>;
  /** "Back to Examples" target; '' hides it. */
  indexHref?: string;
}

/** One entry of the spotlight's chapter index (virtual:kmwc-chapters). */
export interface Chapter {
  /** Section code (`TH07`), null for an uncoded heading (`Summary`). */
  code: string | null;
  /** Heading text without the code. */
  title: string;
  /** Heading text as shown (`TH07 · Title`). */
  label: string;
  pageHref: string;
  pageTitle: string;
  /** `examples-theming.html#th07` — by code, else by the heading slug. */
  href: string;
}

export interface Section {
  heading: HTMLElement;
  section: HTMLElement;
  id: string;
  label: string;
}

export type Theme = 'light' | 'dark' | 'auto';

/** One event-log line: the event `name`, its `detail` (text, or anything JSON-able — pretty-printed). */
export interface LogLineSpec {
  name: string;
  detail?: unknown;
  /** The contract's role names (D-NC-23); no variant = the panel's default colour. */
  variant?: 'info' | 'success' | 'warning' | 'danger';
  /** Defaults to the current local time. */
  time?: string;
}

export function attachControlsPersistence(pageId: string, root?: ParentNode): { clear(): void };

/** One group of the builder's property grid: attribute names from the component's manifest, in this order. */
export interface BuilderGroupSpec {
  title: string;
  attributes: string[];
  /** Open on load; default closed. */
  isOpen?: boolean;
}

/** A data property the builder offers a JSON box for (paste, drop or load a file). */
export interface BuilderDataSpec {
  /** The element property it sets (`options`, `items`). */
  property: string;
  /** The box's title; default "Data". */
  label?: string;
  /** The demo data the page starts with (and Reset goes back to). */
  value?: unknown;
}

/** What a page tells the builder beyond the manifest. Every attribute / CSS-variable name must be in the manifest. */
export interface BuilderConfig {
  /** The element to build; default the container's first custom element. */
  target?: HTMLElement;
  /** The grid's groups; attributes in none of them (and not excluded) go in one "Other attributes" group. */
  groups?: BuilderGroupSpec[];
  /** Attributes the grid leaves out (an id-like `name`, one a demo can't show). */
  excludedAttributes?: string[];
  /** CSS custom properties from the manifest to offer as text fields (set on the element's style). */
  cssVariables?: string[];
  data?: BuilderDataSpec[];
  /** Comment lines for the copied markup, from the attribute texts (null = not written): what an attribute needs from script. */
  getMarkupNotes?: (attributeTexts: Record<string, string | null>) => string[];
  /** The manifest's elements, instead of `virtual:kmwc-manifest` (a page outside the kmwc Vite plugin). */
  manifestElements?: BuilderManifestElement[];
}

/** A custom element as the builder reads it from the Custom Elements Manifest. */
export interface BuilderManifestElement {
  tagName: string;
  attributes: Array<{ name: string; typeText: string; defaultText: string | null; description: string; isDeprecated: boolean }>;
  cssProperties: Array<{ name: string; defaultText: string | null; description: string }>;
}

/**
 * Turn `container` into a builder for its custom element: a property grid generated from the
 * component's Custom Elements Manifest, JSON boxes for its data, presets in localStorage (save,
 * delete, export, import), Reset, and the markup to copy. Rejects on a name the manifest lacks.
 */
export function attachBuilder(container: HTMLElement, builderConfig?: BuilderConfig): Promise<{ getMarkup(): string; reset(): void }>;

export function renderExamplesIndex(indexConfig: ExamplesIndexConfig): HTMLElement;

/** Mount every kit part again after rendering sections late: copy links, chapter nav and links, spotlight, version badges, demo copy buttons, stacked tables, width readouts, CSS-variable controls, value readouts, demo wiring, theme switch, footer. */
export function mountExamplesKit(): void;
export function mountChapterNav(navConfig?: ChapterNavConfig): { unmount(): void } | null;

/** Ctrl/Cmd+K chapter search across every example page (mirrors web-commandpalette); null when `isSpotlightEnabled` is false. */
export function mountSpotlight(): { open(): void; close(): void; toggle(): void; unmount(): void } | null;
/** Resolve the URL hash (`#th07`, an anchor id or a heading slug) now and on every hash change. */
export function attachChapterLinks(): void;
export function scrollToChapterHash(hash?: string): boolean;
/** Chapters whose code or title contains the query; exact code (`th7` = TH07) first, then code prefix, then the rest. */
export function searchChapters<T extends Pick<Chapter, 'code' | 'title'>>(chapters: T[], query: string): T[];
/** Substring match of `needle` against any field (web-commandpalette matchesAny). */
export function hasMatchingField(fields: readonly unknown[], needle: string): boolean;
/** Escaped `text` with the occurrences of `needle` in <mark> (web-commandpalette highlight). */
export function renderHighlightedText(text: string, needle: string): string;
/** Escape `& < > " '` for HTML text and attribute values — use it whenever a page builds markup from data. */
export function mapToEscapedHtml(value: unknown): string;

export function attachCopyLinks(): void;
export function copyText(text: string): Promise<boolean>;
export function getSectionUrl(sectionId: string, canonicalOrigin?: string): string;

export function renderVersionBadges(root?: ParentNode): void;
/** A Copy button on every demo code block and every hand-written `.code-block[data-language]` without a button of its own. */
export function attachDemoCopyButtons(root?: ParentNode): void;

/** Wire the code tabs (HTML / JS / Controls) and the Hide code toggle of every <kmwc-demo> under `root` (mounted automatically). */
export function attachDemoCodeTabs(root?: ParentNode): void;
/** Label every cell of a stacking table (`.reference-table`, `.table-stack`) with its column header, and add table ARIA roles. Each table is watched, so rows written later are labelled too. */
export function attachStackedTables(root?: ParentNode): void;
/** Keep every `[data-kmwc-width-readout]` showing the live width of what it measures (the element it names, else its `.resize-frame`); `--narrow` below `data-kmwc-narrow-below`. */
export function attachWidthReadouts(root?: ParentNode): void;
/** Wire `[data-kmwc-css-variable]` controls (set the variable on `:root` or `data-kmwc-css-target`, show it in `<output for>`), `[data-kmwc-css-variables-readout]`, `[data-kmwc-css-variables-reset]` and `[data-kmwc-font-link]`. Idempotent. */
export function attachCssVariableControls(root?: ParentNode): void;
/** The variables the controls set right now, as CSS (`:root { --x: 1; }`, one block per target). */
export function renderCssVariablesText(controls?: Element[]): string;
/** Keep every `[data-kmwc-value-readout="<id>"]` showing that element's `data-kmwc-property` (default `value`) as JSON after each `data-kmwc-event` (default `change`). Idempotent. */
export function attachValueReadouts(root?: ParentNode): void;
/** A value as a readout shows it: pretty-printed JSON, `undefined` spelled out, else its text. */
export function renderValueText(value: unknown): string;
/** Wire `data-kmwc-call` buttons (call a component's methods), `data-kmwc-attribute` controls (set one of its attributes), `data-kmwc-event-log` panels (log its events), `data-kmwc-clear` buttons and `data-kmwc-reset` buttons (a control panel back to its markup values). Idempotent; mounted automatically. */
export function attachDemoWiring(root?: ParentNode): void;
/** `data-kmwc-call`'s text → the target id and its steps; throws on a step that isn't `method(literals)` or `property = literal`. */
export function parseCallSpec(text: string): { targetId: string; steps: Array<{ kind: 'call'; name: string; args: unknown[] } | { kind: 'set'; name: string; value: unknown }> };
export function getVersionLabel(pageConfig?: KmwcPageConfig): string;

/** Append the footer (Keenmate | GitHub | devkit version) to an example page; none on the index. */
export function mountPageFooter(): HTMLElement | null;
/** The footer line the index and the page footer share. */
export function renderFooterLineHtml(pageConfig: KmwcPageConfig, footerConfig: { links?: Array<{ label: string; href: string }>; devkitClass: string }): string;
/** Append a `.log-line` (time, name, detail) to a `.log-panel` and keep it in view. Throws on an unknown variant. */
export function appendLogLine(panel: HTMLElement, line: LogLineSpec): HTMLElement;
export function mountThemeSwitch(): { unmount(): void };
export function setTheme(theme: Theme): void;
export function getSavedTheme(): Theme;

export function ensureSectionAnchors(root?: Document): Section[];
export function generateSlug(text: string): string;
export function getHeadingLabel(heading: Element, fallbackLabel: string): string;
export function getChapterCode(label: string): string | null;
export function mapToCodeKey(code: string): string;
export function findSectionByHash(hash: string, sections: Section[]): Section | null;

export function getPageConfig(): KmwcPageConfig;
export function attachDomReadyHandler(handler: () => void): void;

/** `TH07 · Title` → group 1 is the section code. */
export const CHAPTER_CODE_PATTERN: RegExp;
export const INDEX_PAGE_CLASSES: Record<string, string>;
export const PAGE_FOOTER_CLASSES: { root: string; devkit: string };
export const LOG_LINE_CLASSES: { root: string; time: string; name: string };
export const LOG_LINE_VARIANT_CLASSES: Record<'info' | 'success' | 'warning' | 'danger', string>;
/** `document` event after a font link loads: `detail: { url: string; fontFamily: string }`. */
export const FONT_LINK_LOAD_EVENT: 'kmwc-font-link-load';
export const THEMES: Theme[];
export const DEFAULT_THEME: Theme;
/** `data-<THEME_ATTRIBUTE>` on `<html>`, and the localStorage key of the saved choice. */
export const THEME_ATTRIBUTE: string;
export const THEME_STORAGE_KEY: string;

declare global {
  interface Window {
    __KMWC__?: Partial<KmwcPageConfig>;
    CHAPTER_NAV_ITEMS?: Array<{ label: string; href: string }>;
  }
}
