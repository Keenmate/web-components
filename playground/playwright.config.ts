import { readFileSync } from 'node:fs';
import { DEV_SERVER_HOST, definePlaywrightConfig, devices, getDefaultProjects } from '@keenmate/web-components-devkit/playwright';

// The devkit's own e2e suite: the preset's chromium / firefox / webkit projects run against the
// dev server, and "built" (Chromium) runs the kit specs again against the built examples site
// (vite preview on the block's preview port), so the plugin's dev and build paths are both
// covered. `npm run test:e2e` = chromium + built; `test:e2e:all` adds firefox and webkit.
// Ports come from package.json#kmwc.ports — never hardcode them.
const { dev: devPort } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).kmwc.ports;
const DEV_URL = `http://${DEV_SERVER_HOST}:${devPort}`;
const BUILT_URL = `http://${DEV_SERVER_HOST}:${devPort + 1}`;

export default definePlaywrightConfig({
  projects: [
    ...getDefaultProjects(devices),
    { name: 'built', testIgnore: ['**/smoke.spec.ts', '**/dark-mode.spec.ts', '**/fixture-kit.spec.ts', '**/kit-fixtures.spec.ts'], use: { ...devices['Desktop Chrome'], baseURL: BUILT_URL } },
  ],
  webServer: [
    { command: 'npm run dev', url: DEV_URL, reuseExistingServer: !process.env.CI, stdout: 'ignore', stderr: 'pipe' },
    {
      command: 'npm run build:examples && npm run preview:examples',
      url: BUILT_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
