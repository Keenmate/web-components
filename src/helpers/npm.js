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

const VERSION_PATTERN = /(\d+)\.(\d+)\.(\d+)(?:-([0-9a-z.-]+))?/i;

/** `^1.0.0-rc18` → { numbers: [1, 0, 0], prerelease: 'rc18' } (prerelease '' for a release); null without a full version. */
export function parseVersion(versionText) {
  const match = String(versionText || '').match(VERSION_PATTERN);
  return match ? { numbers: [Number(match[1]), Number(match[2]), Number(match[3])], prerelease: match[4] || '' } : null;
}

/** Sort order of two versions (< 0: `versionA` is older). A prerelease comes before its release, rc9 before rc18. */
export function compareVersions(versionA, versionB) {
  const [parsedA, parsedB] = [parseVersion(versionA), parseVersion(versionB)];
  for (let index = 0; index < 3; index++) {
    if (parsedA.numbers[index] !== parsedB.numbers[index]) return parsedA.numbers[index] - parsedB.numbers[index];
  }
  if (!parsedA.prerelease || !parsedB.prerelease) return Number(!parsedA.prerelease) - Number(!parsedB.prerelease);
  return parsedA.prerelease.localeCompare(parsedB.prerelease, 'en', { numeric: true });
}
