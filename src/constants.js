/**
 * Side layer: names the devkit's Node side (CLI, Vite preset, checks) shares —
 * file names a component repo has, so every module looks for the same set.
 * The examples kit's own vocabulary lives in examples/constants.js.
 */

/** Vite config files, in Vite's own lookup order. */
export const VITE_CONFIG_FILES = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts', 'vite.config.cjs', 'vite.config.mts', 'vite.config.cts'];

/** Playwright config files. */
export const PLAYWRIGHT_CONFIG_FILES = ['playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'playwright.config.mts'];

/** A component's own page CSS next to the kit (loaded by its pages, read by the page checks). */
export const LOCAL_STYLESHEET_FILE = 'examples-local.css';

export const DEVKIT_PACKAGE_NAME = '@keenmate/web-components-devkit';

/** Keenmate's GitHub organisation — every component repo lives under it. */
export const KEENMATE_GITHUB_URL = 'https://github.com/keenmate';
