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
 * Default projects: Chromium, Firefox (at most two workers) and WebKit at a desktop size;
 * `hasTouchProjects` adds a phone on Chromium and on WebKit that run only `*.touch.spec.ts`. Pass `projects` to replace them; anything else is shallow-merged on top.
 */
import { getKmwcConfig } from '../config.js';
import { DEV_SERVER_HOST } from '../constants.js';
import { getPlaywright } from '../helpers/peer-modules.js';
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
export { checkApplePlatform, pressModChord, getModKeycap } from './keyboard.js';
export { DEV_SERVER_HOST };

/** Specs that need real touch input or the phone presentation: run only in the touch projects. */
export const TOUCH_SPEC_PATTERN = '**/*.touch.spec.ts';

/** Firefox is slow to start several instances at once; more workers make it flaky, not faster. */
const FIREFOX_MAX_WORKERS = 2;

/** Playwright's device descriptors, from the component's install (the config runs in its root). */
export const devices = new Proxy({}, { get: (_, deviceName) => getPlaywright(process.cwd()).devices[deviceName] });

/** The preset's projects: three desktop engines, plus the touch pair when asked for. */
export function getDefaultProjects(playwrightDevices, { hasTouchProjects = false } = {}) {
  const desktopProjects = [
    { name: 'chromium', device: 'Desktop Chrome' },
    { name: 'firefox', device: 'Desktop Firefox', workers: FIREFOX_MAX_WORKERS },
    { name: 'webkit', device: 'Desktop Safari' },
  ].map(({ name, device, workers }) => ({
    name,
    testIgnore: TOUCH_SPEC_PATTERN,
    ...(workers ? { workers } : {}),
    use: { ...playwrightDevices[device], viewport: { ...VIEWPORTS.desktop } },
  }));
  if (!hasTouchProjects) return desktopProjects;
  return [
    ...desktopProjects,
    { name: 'touch-chromium', testMatch: TOUCH_SPEC_PATTERN, use: { ...playwrightDevices['Pixel 7'] } },
    { name: 'touch-webkit', testMatch: TOUCH_SPEC_PATTERN, use: { ...playwrightDevices['iPhone 14'] } },
  ];
}

/** @param {import('./index.js').PlaywrightPresetConfig} [presetConfig] */
export function definePlaywrightConfig(presetConfig = {}) {
  const { root, projects, hasTouchProjects, use, webServer, ...restConfig } = presetConfig;
  const config = getKmwcConfig(root);
  const { defineConfig, devices: playwrightDevices } = getPlaywright(config.root);
  const baseUrl = `http://${DEV_SERVER_HOST}:${config.ports.dev}`;
  const isCi = !!process.env.CI;

  return defineConfig({
    testDir: './e2e',
    timeout: 30_000,
    expect: { timeout: 5_000 },
    fullyParallel: true,
    forbidOnly: isCi,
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
          timeout: 60_000,
          stdout: 'ignore',
          stderr: 'pipe',
          ...webServer,
        },
    ...restConfig,
  });
}
