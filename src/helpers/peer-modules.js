/**
 * Side layer: peer dependencies (vite, @playwright/test) loaded from the
 * COMPONENT's node_modules, not the devkit's. When the devkit is a `file:` /
 * `npm link` symlink, Node resolves a bare import from the devkit's real path,
 * which would load a second copy (or none) — Playwright in particular breaks
 * when the config and the specs see different instances.
 */
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT_MODULE_ID = '@playwright/test';
/** A `node_modules` path segment, with either separator (`process.argv[1]` uses `\` on Windows). */
export const NODE_MODULES_SEGMENT_PATTERN = /[\\/]node_modules[\\/]/;

function getRequireFromRoot(root) {
  return createRequire(join(resolve(root), 'package.json'));
}

/** A CommonJS-loadable peer, required from the component at `root`. */
export function getPeerModule(root, moduleId) {
  return getRequireFromRoot(root)(moduleId);
}

/** An ESM peer, imported from the component at `root`. */
export async function loadPeerModule(root, moduleId) {
  return import(pathToFileURL(getRequireFromRoot(root).resolve(moduleId)).href);
}

/** The component's own @playwright/test; a missing install says how to add it, any other failure keeps its own message. */
export function getPlaywright(root) {
  try {
    return getPeerModule(root, PLAYWRIGHT_MODULE_ID);
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || !error.message.includes(`'${PLAYWRIGHT_MODULE_ID}'`)) throw error;
    throw new Error(`${PLAYWRIGHT_MODULE_ID} is not installed in this repo — npm i -D ${PLAYWRIGHT_MODULE_ID} && npx playwright install chromium`, { cause: error });
  }
}

/**
 * The @playwright/test instance running the current tests. A spec must extend the very
 * instance the runner loaded (a second copy throws "Requiring @playwright/test second
 * time"), so it is resolved from the runner's own script (`process.argv[1]`, inside the
 * component's node_modules in the runner and in its workers), then from the working directory.
 */
export function getRunningPlaywright() {
  const runnerScript = process.argv[1];
  if (runnerScript && NODE_MODULES_SEGMENT_PATTERN.test(runnerScript)) {
    try {
      return createRequire(resolve(runnerScript))(PLAYWRIGHT_MODULE_ID);
    } catch (error) {
      // Not resolvable from the runner (an unusual install) — fall back to the working directory.
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  return getPlaywright(process.cwd());
}
