import { defineConfig } from 'vitest/config';
import { generateBuildDefines, getKmwcConfig } from '@keenmate/web-components-devkit';

// Unit tests (rulebook testing.md "Unit tests"): happy-dom is the default environment; a test file that
// needs jsdom says so in its first line (`// @vitest-environment jsdom — <reason>`). Real-browser
// behaviour (focus, layout, theming) stays in the e2e suite.
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['test/unit/**/*.test.ts'],
  },
  // The build-time constants src/index.ts reads (__VERSION__, …), as vite.config.ts defines them.
  define: generateBuildDefines(getKmwcConfig()),
});
