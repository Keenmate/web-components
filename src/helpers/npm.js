/**
 * Side layer: the npm CLI, run the same way everywhere (on Windows `npm` is
 * `npm.cmd`, which only a shell can start).
 */
import { spawnSync } from 'node:child_process';

/** Run `npm <npmArgs>` → spawnSync's result (`status`, `stdout`, `error`). */
export function runNpm(npmArgs, { cwd } = {}) {
  return spawnSync('npm', npmArgs, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
}

/** `npm view <packageSpec> <field>` → the value, or null when the package / version isn't on npm. */
export function getNpmViewField(packageSpec, field) {
  const result = runNpm(['view', packageSpec, field]);
  return result.status === 0 ? result.stdout.trim() || null : null;
}
