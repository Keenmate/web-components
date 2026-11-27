/**
 * Side layer: names the devkit's Node side (CLI, Vite preset, checks) shares —
 * file names a component repo has, so every module looks for the same set.
 * The examples kit's own vocabulary lives in examples/constants.js.
 */

/** Vite config files, in Vite's own lookup order. */
export const VITE_CONFIG_FILES = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts', 'vite.config.cjs', 'vite.config.mts', 'vite.config.cts'];

/** Playwright config files. */
export const PLAYWRIGHT_CONFIG_FILES = ['playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'playwright.config.mts'];
