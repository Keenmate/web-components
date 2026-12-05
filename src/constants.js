/**
 * Side layer: names the devkit's modules share — the registry's kinds, file
 * names a component repo has, Keenmate URLs — so every module looks for the
 * same set. Pure and browser-safe (the examples kit imports it); the kit's own
 * vocabulary lives in examples/constants.js, the devkit's path in devkit-root.js.
 */
export const DEVKIT_PACKAGE_NAME = '@keenmate/web-components-devkit';
/** The runtime foundation every component builds on, and its id in components.json. */
export const CORE_PACKAGE_NAME = '@keenmate/web-components-core';
export const CORE_REGISTRY_ID = 'web-components-core';

/** components.json `kind`s. A repo's kind picks its port range and which rulebook suites apply. */
export const REGISTRY_KINDS = {
  component: 'component',
  library: 'library',
  showcase: 'showcase',
  docs: 'docs',
  test: 'test',
};

/** Vite config files, in Vite's own lookup order. */
export const VITE_CONFIG_FILES = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts', 'vite.config.cjs', 'vite.config.mts', 'vite.config.cts'];

/** Playwright config files. */
export const PLAYWRIGHT_CONFIG_FILES = ['playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'playwright.config.mts'];
export const VITEST_CONFIG_FILES = ['vitest.config.ts', 'vitest.config.js', 'vitest.config.mjs', 'vitest.config.mts'];

/** A component's own page CSS next to the kit (loaded by its pages, read by the page checks). */
export const LOCAL_STYLESHEET_FILE = 'examples-local.css';

/** The link-preview card `kmwc social-image` writes to the repo root (picked up as examples.socialImage). */
export const SOCIAL_IMAGE_FILE = 'social.png';

/**
 * Ports: every registry entry owns one block of PORT_BLOCK_SIZE — dev = the block, preview = +1,
 * examples image = +10 — numbered by 100 inside its kind's range.
 */
export const PORT_BLOCK_SIZE = 100;
export const PREVIEW_PORT_OFFSET = 1;
export const IMAGE_PORT_OFFSET = 10;
export const PORT_RANGES = [
  { kinds: [REGISTRY_KINDS.component], firstBlock: 12100, lastBlock: 14900 },
  { kinds: [REGISTRY_KINDS.library], firstBlock: 15000, lastBlock: 15900 },
  { kinds: [REGISTRY_KINDS.showcase, REGISTRY_KINDS.docs], firstBlock: 16000, lastBlock: 16900 },
  { kinds: [REGISTRY_KINDS.test], firstBlock: 17000, lastBlock: 17900 },
];

/** The dev server port when kmwc.ports.dev is missing (Vite's own default). */
export const DEFAULT_DEV_PORT = 5173;

/** Root-level HTML files that are fragments, not pages (never built as entries). */
export const NON_PAGE_HTML_FILES = ['plausible-snippet.html'];

/** Keenmate's GitHub organisation — every component repo lives under it. */
export const KEENMATE_GITHUB_URL = 'https://github.com/keenmate';
/** A component's package.json `author` and `license` when it names none (and what `kmwc new` writes). */
export const KEENMATE_AUTHOR = 'Keenmate s.r.o.';
export const DEFAULT_LICENSE = 'MIT';

/** Files the devkit now owns — finding one of these in a component is a doctor error. */
export const LEGACY_FILES = [
  'examples-chapter-nav.js',
  'examples-copy-link.js',
  'examples-controls-store.js',
  'examples-shared.css',
  'plausible-snippet.html',
  'scripts/check-variable-manifest.mjs',
];

/**
 * Files that must never reach a consumer's node_modules (`kmwc doctor` checks
 * the `npm pack` file list). AI-assistant guidance (CLAUDE.md / .claude/)
 * slips in whenever a `files` entry is a directory glob like `src/css`, so the
 * scaffold's allowlist excludes it with PACKAGE_FILES_EXCLUSIONS.
 */
export const PACKAGE_LEAK_RULES = [
  { pattern: /(^|\/)CLAUDE\.md$/i, label: 'CLAUDE.md (AI-assistant guidance)' },
  { pattern: /(^|\/)\.claude\//, label: '.claude/ (AI-assistant commands)' },
  { pattern: /^(test|tests|e2e)\//, label: 'test / e2e sources' },
  { pattern: /\.(spec|test)\.[cm]?[jt]sx?$/, label: '*.spec / *.test files' },
  { pattern: /^(examples-[^/]*\.html|index\.html|partials\/)/, label: 'example pages' },
  { pattern: /^(dist-examples|test-results|playwright-report)\//, label: 'build / test output' },
  { pattern: /(^|\/)(\.makefile\.env|Makefile\.local)$/, label: 'local make config' },
];

/** Negated `files` entries the scaffold adds (npm applies them after the globs). */
export const PACKAGE_FILES_EXCLUSIONS = ['!**/CLAUDE.md', '!**/.claude'];

/** The variable manifest's `$schema` (Keenmate/schemas, served by schemas.keenmate.dev). */
export const MANIFEST_SCHEMA_URL = 'https://schemas.keenmate.dev/component-variables/v1.schema.json';

/**
 * The host the dev and preview servers bind and the e2e preset targets: IPv4, because
 * "localhost" can resolve to ::1 only, and Firefox then sometimes gets connection refused under
 * parallel load. A browser opening http://localhost:<port> still reaches it.
 */
export const DEV_SERVER_HOST = '127.0.0.1';

/**
 * The browsers the built CSS is written for — the first ones with light-dark() (Chrome / Edge 123,
 * Firefox 120, Safari 17.5), at the floor the components state. Vite 8's CSS minifier (Lightning
 * CSS) lowers light-dark() for anything older into --lightningcss-light / -dark variables, which
 * resolve where a token is defined (:root, :host) instead of where it's used: a data-theme="dark"
 * section can no longer flip the tokens.
 */
export const CSS_BUILD_TARGETS = ['chrome123', 'edge123', 'firefox128', 'safari18'];

/**
 * The dev server answers this path with `{ root }`, the checkout it serves. Playwright reuses any
 * server already on the port — another checkout's (a git worktree, a second clone) would be
 * tested in place of this one — so the e2e preset asks first (playwright/dev-server-check.js).
 */
export const DEV_SERVER_ROOT_PATH = '/__kmwc/root';

/**
 * The fixture-page contract (rulebook testing.md), shared by the page module (/fixtures)
 * and the spec helpers (/playwright): the ready attribute on <html> (and the one a page that
 * timed out sets instead), the one page-hooks global and the recorders it carries, where
 * fixture pages live and the test-id suffix of a page's event log.
 */
export const FIXTURE_PAGE_CONTRACT = {
  readyAttribute: 'data-fixture-ready',
  errorAttribute: 'data-fixture-error',
  globalName: 'fixture',
  kitName: 'kit',
  pagesPath: '/test/',
  logTestIdSuffix: '-log',
  /** `window.fixture` lists the devkit owns: the recorders' and the clipboard recorder's. A page names its own hooks differently. */
  reservedListNames: ['events', 'calls', 'clipboard'],
};
