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

/** The component's own @playwright/test; a missing install says how to add it. */
export function getPlaywright(root) {
  try {
    return getPeerModule(root, PLAYWRIGHT_MODULE_ID);
  } catch {
    throw new Error(`${PLAYWRIGHT_MODULE_ID} is not installed in this repo — npm i -D ${PLAYWRIGHT_MODULE_ID} && npx playwright install chromium`);
  }
}
