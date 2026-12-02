/**
 * The e2e preset's global setup: makes sure the dev server on the component's port serves THIS
 * checkout. Playwright reuses any server already listening there (`reuseExistingServer`), and a
 * second checkout of the same repo (a git worktree, another clone) uses the same port — its pages
 * and code would be tested in place of this one's, with no sign of it but failures (or passes)
 * that don't belong to the code under test.
 */
import { realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getKmwcConfig } from '../managers/config-manager.js';
import { DEV_SERVER_HOST, DEV_SERVER_ROOT_PATH } from '../constants.js';

/** A path as the file system spells it: no symlink, and on Windows its real letter case. */
function mapToComparablePath(path) {
  const resolvedPath = resolve(path);
  try {
    return realpathSync.native(resolvedPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return resolvedPath; // the other checkout is gone — it isn't this one, which exists
  }
}

/**
 * Throws when the server at `baseUrl` reports another root than `root`. Nothing to check — no
 * server, or one without the devkit's endpoint (an older devkit, a custom server) — passes.
 *
 * @param {{ baseUrl: string, root: string }} config
 */
export async function checkDevServerRoot({ baseUrl, root }) {
  let response;
  try {
    response = await fetch(new URL(DEV_SERVER_ROOT_PATH, baseUrl), { signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'TypeError') return; // fetch failed: no server answers
    throw error;
  }
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) return;
  const { root: servedRoot } = await response.json();
  if (typeof servedRoot !== 'string' || mapToComparablePath(servedRoot) === mapToComparablePath(root)) return;
  throw new Error(
    `kmwc: the dev server on ${baseUrl} serves ${servedRoot}, not this checkout (${resolve(root)}). ` +
      `Playwright reuses a server already on the port, so the tests would run against that code. ` +
      `Stop that server, or move this checkout's kmwc.ports.dev for the run.`
  );
}

/**
 * Playwright global setup (the preset adds it first; it runs once the webServer is up or reused):
 * the component whose playwright.config this is.
 *
 * @param {import('@playwright/test').FullConfig} playwrightConfig
 */
export default async function checkDevServer(playwrightConfig) {
  const config = getKmwcConfig(playwrightConfig.configFile ? dirname(playwrightConfig.configFile) : undefined);
  await checkDevServerRoot({ baseUrl: `http://${DEV_SERVER_HOST}:${config.ports.dev}`, root: config.root });
}
