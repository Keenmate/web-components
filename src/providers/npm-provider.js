/**
 * Provider: npm — the CLI run the same way everywhere (on Windows `npm` is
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
export function fetchNpmViewField(packageSpec, field, { isJson = false } = {}) {
  const result = runNpm(['view', packageSpec, field, ...(isJson ? ['--json'] : [])]);
  if (result.status === 0) return result.stdout.trim() || null;
  if (NOT_FOUND_PATTERN.test(result.stderr ?? '')) return null;
  throw new Error(`\`npm view ${packageSpec} ${field}\` failed (${getNpmFailureReason(result)}) — check the network or the registry, or run with --offline`);
}

/** `npm view <packageName> dist-tags` → { latest, rc, … }, or null when the package isn't on npm. Throws like fetchNpmViewField. */
export function fetchNpmDistTags(packageName) {
  const distTagsText = fetchNpmViewField(packageName, 'dist-tags', { isJson: true });
  return distTagsText ? JSON.parse(distTagsText) : null;
}

/** Why a runNpm call failed, in one line: the spawn error, npm's first stderr line, or the exit code. */
export function getNpmFailureReason(result) {
  return result.error?.message ?? result.stderr?.split('\n').find((line) => line.trim())?.replace(/^npm (?:error|ERR!) /, '') ?? `exit code ${result.status}`;
}

/** The file list `npm publish` would ship (no lifecycle scripts, nothing written) → { packedPaths } or { failureReason }. */
export function fetchPackedPaths(packageRoot) {
  const packResult = runNpm(['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: packageRoot });
  if (packResult.error || packResult.status !== 0) return { failureReason: getNpmFailureReason(packResult) };
  try {
    const packReport = JSON.parse(packResult.stdout.slice(packResult.stdout.indexOf('[')));
    return { packedPaths: packReport[0].files.map((file) => file.path) };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { failureReason: `unreadable output: ${error.message}` };
  }
}
