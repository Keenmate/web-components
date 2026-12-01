/**
 * Side layer: the npm CLI, run the same way everywhere (on Windows `npm` is
 * `npm.cmd`, which only a shell can start).
 */
import { spawnSync } from 'node:child_process';

/** Run `npm <npmArgs>` → spawnSync's result (`status`, `stdout`, `error`). */
export function runNpm(npmArgs, { cwd } = {}) {
  return spawnSync('npm', npmArgs, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
}

/** npm's answer when a package or version isn't on the registry. */
const NOT_FOUND_PATTERN = /\bcode E404\b/;

/**
 * `npm view <packageSpec> <field>` → the value, or null when npm answers "not found" (E404).
 * Any other failure (offline, registry down) throws: "unreachable" must never read as "not on npm".
 */
export function fetchNpmViewField(packageSpec, field) {
  const result = runNpm(['view', packageSpec, field]);
  if (result.status === 0) return result.stdout.trim() || null;
  if (NOT_FOUND_PATTERN.test(result.stderr ?? '')) return null;
  const reason = result.error?.message ?? result.stderr?.split('\n').find((line) => line.trim())?.replace(/^npm error /, '') ?? `exit code ${result.status}`;
  throw new Error(`\`npm view ${packageSpec} ${field}\` failed (${reason}) — check the network or the registry, or run with --offline`);
}
