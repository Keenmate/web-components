/**
 * `@keenmate/web-components-devkit/playwright` — the shared Playwright preset, base test and
 * spec helpers (rulebook testing.md).
 *
 *     // playwright.config.ts
 *     import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright';
 *     export default definePlaywrightConfig();
 *
 *     // e2e/fixtures.ts
 *     import { test as base } from '@keenmate/web-components-devkit/playwright';
 *     export * from '@keenmate/web-components-devkit/playwright';
 *     export const test = base.extend({});
 *
 * Specs live in e2e/ and target fixture pages under test/*.html, served by the component's own
 * dev server on 127.0.0.1:kmwc.ports.dev (read from package.json, so the port can't drift from
 * vite.config / the Makefile). Workers: Playwright's default (half the cores), on CI too.
 * Video only for a retried test (CI retries twice, local runs never): recording every test and
 * deleting the passes cost CPU on every run.
 * A running dev server is reused only if it serves this checkout (dev-server-check.js runs before
 * any `globalSetup` of the repo's): another worktree's on the same port fails the run instead.
 * Default projects: Chromium, Firefox (at most two workers) and WebKit at a desktop size;
 * `hasTouchProjects` adds a phone on Chromium and on WebKit that run only `*.touch.spec.ts`. Pass `projects` to replace them; anything else is shallow-merged on top.
 */
import { fileURLToPath } from 'node:url';
import { getKmwcConfig } from '../managers/config-manager.js';
import { DEV_SERVER_HOST } from '../constants.js';
import { getPlaywright } from '../providers/peer-modules-provider.js';
import { VIEWPORTS } from './viewports.js';

export { test, expect } from './base-test.js';
export {
  getFixtureUrl,
  waitForFixtureReady,
  loadFixture,
  getRecordedEvents,
  getRecordedCalls,
  getRecordedTimeline,
  getRecordedSteps,
  getFocusedElement,
  clearRecordings,
  getLogLines,
  getProperty,
  setProperty,
  setAttribute,
  callMethod,
  attachEventRecorder,
  attachCallRecorder,
  attachFixtureInitScript,
  attachClipboardRecorder,
  setClipboardFailing,
  getClipboardText,
} from './fixture-helpers.js';
export { parseColor, getCompositeColor, getRelativeLuminance, getContrastRatio, getRgbaColors, getRenderedColors, getRenderedContrast } from './contrast.js';
export { VIEWPORTS } from './viewports.js';
export { expectUnchanged, expectSettled, waitForAnimations, waitForFrames, UNCHANGED_DURATION } from './waits.js';
export { expectPageErrors, expectConsoleErrors } from './expected-errors.js';
export { checkApplePlatform, pressModChord, getModKeycap } from './keyboard.js';
export { DEV_SERVER_HOST };

/** Specs that need real touch input or the phone presentation: run only in the touch projects. */
export const TOUCH_SPEC_PATTERN = '**/*.touch.spec.ts';

/** Firefox is slow to start several instances at once; more workers make it flaky, not faster. */
const FIREFOX_MAX_WORKERS = 2;
/** The preset's timeouts: one test, one `expect`, the dev server's start. */
const TIMEOUTS_MS = { test: 30_000, expect: 5_000, webServer: 60_000 };
/** Runs first: the server on the dev port must serve this checkout (Playwright reuses any). */
const DEV_SERVER_CHECK_PATH = fileURLToPath(new URL('./dev-server-check.js', import.meta.url));
/** The Playwright device descriptor of each default project. */
const PROJECT_DEVICE_NAMES = {
  chromium: 'Desktop Chrome',
  firefox: 'Desktop Firefox',
  webkit: 'Desktop Safari',
  touchChromium: 'Pixel 7',
  touchWebkit: 'iPhone 14',
};

/** Playwright's device descriptors, from the component's install (the config runs in its root). */
export const devices = new Proxy({}, { get: (_, deviceName) => getPlaywright(process.cwd()).devices[deviceName] });

/** The preset's projects: three desktop engines, plus the touch pair when asked for. */
export function getDefaultProjects(playwrightDevices, { hasTouchProjects = false } = {}) {
  const desktopProjects = [
    { name: 'chromium', device: PROJECT_DEVICE_NAMES.chromium },
    { name: 'firefox', device: PROJECT_DEVICE_NAMES.firefox, workers: FIREFOX_MAX_WORKERS },
    { name: 'webkit', device: PROJECT_DEVICE_NAMES.webkit },
  ].map(({ name, device, workers }) => ({
    name,
    testIgnore: TOUCH_SPEC_PATTERN,
    ...(workers ? { workers } : {}),
    use: { ...playwrightDevices[device], viewport: { ...VIEWPORTS.desktop } },
  }));
  if (!hasTouchProjects) return desktopProjects;
  return [
    ...desktopProjects,
    { name: 'touch-chromium', testMatch: TOUCH_SPEC_PATTERN, use: { ...playwrightDevices[PROJECT_DEVICE_NAMES.touchChromium] } },
    { name: 'touch-webkit', testMatch: TOUCH_SPEC_PATTERN, use: { ...playwrightDevices[PROJECT_DEVICE_NAMES.touchWebkit] } },
  ];
}

/** @param {import('./index.js').PlaywrightPresetConfig} [presetConfig] */
export function definePlaywrightConfig(presetConfig = {}) {
  const { root, projects, hasTouchProjects, use, webServer, globalSetup, ...restConfig } = presetConfig;
  const config = getKmwcConfig(root);
  const { defineConfig, devices: playwrightDevices } = getPlaywright(config.root);
  const baseUrl = `http://${DEV_SERVER_HOST}:${config.ports.dev}`;
  const isCi = !!process.env.CI;

  return defineConfig({
    testDir: './e2e',
    timeout: TIMEOUTS_MS.test,
    expect: { timeout: TIMEOUTS_MS.expect },
    fullyParallel: true,
    forbidOnly: isCi,
    globalSetup: [DEV_SERVER_CHECK_PATH, ...[globalSetup ?? []].flat()],
    retries: isCi ? 2 : 0,
    reporter: isCi ? 'github' : 'list',
    use: {
      baseURL: baseUrl,
      trace: 'on-first-retry',
      screenshot: 'only-on-failure',
      video: 'on-first-retry',
      ...use,
    },
    projects: projects || getDefaultProjects(playwrightDevices, { hasTouchProjects }),
    // An array (e.g. dev server + examples preview) is taken as-is.
    webServer: Array.isArray(webServer)
      ? webServer
      : {
          command: 'npm run dev',
          url: baseUrl,
          reuseExistingServer: !isCi,
          timeout: TIMEOUTS_MS.webServer,
          stdout: 'ignore',
          stderr: 'pipe',
          ...webServer,
        },
    ...restConfig,
  });
}
