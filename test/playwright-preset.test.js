// definePlaywrightConfig()'s defaults — what every component gets. The playground overrides
// projects and webServer, so its e2e run never exercises these branches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYGROUND_ROOT, getPlaygroundConfig, withEnvironment, withWorkingDirectory } from './fixtures.js';

// /playwright builds its base test on the component's @playwright/test: load it from the
// playground, as a component's config does.
const { definePlaywrightConfig, TOUCH_SPEC_PATTERN } = await withWorkingDirectory(PLAYGROUND_ROOT, () => import('../src/playwright/index.js'));

const withCi = (isCi, callback) => withEnvironment({ CI: isCi ? '1' : undefined }, callback);

const baseUrl = `http://127.0.0.1:${getPlaygroundConfig().ports.dev}`;

test('preset: 127.0.0.1 on the kmwc dev port, the npm run dev server, no retries and no recording locally', () => {
  const config = withCi(false, () => definePlaywrightConfig({ root: PLAYGROUND_ROOT }));
  assert.equal(config.use.baseURL, baseUrl);
  assert.equal(config.testDir, './e2e');
  assert.equal(config.retries, 0);
  assert.equal(config.forbidOnly, false);
  assert.deepEqual(
    { trace: config.use.trace, video: config.use.video, screenshot: config.use.screenshot },
    { trace: 'on-first-retry', video: 'on-first-retry', screenshot: 'only-on-failure' }
  );
  assert.equal(config.webServer.command, 'npm run dev');
  assert.equal(config.webServer.url, baseUrl);
  assert.equal(config.webServer.reuseExistingServer, true);
});

test('preset: on CI it retries twice, forbids .only and starts its own server', () => {
  const config = withCi(true, () => definePlaywrightConfig({ root: PLAYGROUND_ROOT }));
  assert.equal(config.retries, 2);
  assert.equal(config.forbidOnly, true);
  assert.equal(config.webServer.reuseExistingServer, false);
  assert.equal(config.workers, undefined, 'no 1-worker cap on CI');
});

test('preset: three desktop engines at 1440×1024 skip touch specs; Firefox runs at most two workers', () => {
  const { projects } = definePlaywrightConfig({ root: PLAYGROUND_ROOT });
  assert.deepEqual(projects.map((project) => project.name), ['chromium', 'firefox', 'webkit']);
  // Each project runs its own engine — a wrong device name would run Chromium under every name.
  assert.deepEqual(projects.map((project) => project.use.defaultBrowserType), ['chromium', 'firefox', 'webkit']);
  for (const project of projects) {
    assert.equal(project.testIgnore, TOUCH_SPEC_PATTERN);
    assert.deepEqual(project.use.viewport, { width: 1440, height: 1024 });
  }
  assert.equal(projects.find((project) => project.name === 'firefox').workers, 2);
});

test('preset: hasTouchProjects adds a phone on Chromium and on WebKit that run only touch specs', () => {
  const { projects } = definePlaywrightConfig({ root: PLAYGROUND_ROOT, hasTouchProjects: true });
  const touchProjects = projects.filter((project) => project.name.startsWith('touch-'));
  assert.deepEqual(touchProjects.map((project) => project.name), ['touch-chromium', 'touch-webkit']);
  assert.deepEqual(touchProjects.map((project) => project.use.defaultBrowserType), ['chromium', 'webkit']);
  for (const project of touchProjects) {
    assert.equal(project.testMatch, TOUCH_SPEC_PATTERN);
    assert.equal(project.use.hasTouch, true);
  }
});

test('preset: projects replace the defaults, a webServer array is taken as is, use is merged on top', () => {
  const webServers = [{ command: 'a', url: 'http://127.0.0.1:1' }, { command: 'b', url: 'http://127.0.0.1:2' }];
  const config = definePlaywrightConfig({ root: PLAYGROUND_ROOT, projects: [{ name: 'only' }], webServer: webServers, use: { video: 'on' } });
  assert.deepEqual(config.projects.map((project) => project.name), ['only']);
  assert.deepEqual(config.webServer, webServers);
  assert.equal(config.use.video, 'on');
  assert.equal(config.use.baseURL, baseUrl);
});
