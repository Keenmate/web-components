/**
 * Provider: the BlissFramework rulebook (`guidelines/web-components`) — where it is checked out,
 * its suites (`*.checks.sh`: which apply, running one, reading its FAILs) and its prefix table.
 * The devkit runs the rulebook's checks; it never copies a rule.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { DEVKIT_ROOT } from '../devkit-root.js';
import { REGISTRY_KINDS } from '../constants.js';
import { getFileTextOrNull, getNearestAncestorPath } from '../helpers/file-system.js';
import { mapToPosixPath } from '../helpers/url.js';

const RULEBOOK_RELATIVE_PATH = join('BlissFramework', 'guidelines', 'web-components');

/**
 * The nearest BlissFramework rulebook checkout: `<ancestor>/BlissFramework/
 * guidelines/web-components` for the first ancestor of `startPath` that has one
 * (e.g. C:\Git\KM\web-editor → C:\Git\BlissFramework\…), or null. Searching
 * from the component (not a fixed path from the devkit) is what keeps it
 * working when the devkit is installed into node_modules from npm.
 */
export function getRulebookPath(startPath) {
  return getNearestAncestorPath(startPath, RULEBOOK_RELATIVE_PATH);
}

/** Fallback rulebook location: the nearest checkout above the devkit, else next to the KM folder. */
export const DEFAULT_RULEBOOK_PATH = getRulebookPath(DEVKIT_ROOT) ?? resolve(DEVKIT_ROOT, '..', '..', RULEBOOK_RELATIVE_PATH);

const SUITE_SCRIPT_SUFFIX = '.checks.sh';
const SUITE_FAILURE_PATTERN = /FAIL\s+(\S+)\s+[—-]+\s+(.*)$/;
const ANSI_COLOR_PATTERN = /\x1b\[[0-9;]*m/g;
const GIT_BASH_RELATIVE_PATH = join('bin', 'bash.exe');
// PATH entries Git for Windows adds — each sits one or two levels under the install root.
const GIT_PATH_ENTRY_PATTERN = /^(.*[\\/]Git)[\\/](?:cmd|bin|usr[\\/]bin|mingw64[\\/]bin)[\\/]?$/i;

/**
 * Rulebook suites in the rulebook's canonical reading order; the prefix is
 * passed where the script takes one. `isComponentOnly` suites check what a
 * custom element ships (its CSS, manifest, overlay) — a `library` (registry
 * kind, or kmwc.kind) skips them.
 */
export const RULEBOOK_SUITES = [
  { name: 'component-structure', isPrefixed: false, isComponentOnly: true },
  { name: 'naming-conventions', isPrefixed: true, isComponentOnly: false },
  { name: 'css-structure', isPrefixed: true, isComponentOnly: true },
  { name: 'theme-container', isPrefixed: true, isComponentOnly: true },
  { name: 'base-variables', isPrefixed: true, isComponentOnly: true },
  { name: 'color-scheme', isPrefixed: true, isComponentOnly: true },
  { name: 'readme-structure', isPrefixed: false, isComponentOnly: false },
  { name: 'release-notes', isPrefixed: false, isComponentOnly: false },
  { name: 'custom-elements-manifest', isPrefixed: false, isComponentOnly: true },
  { name: 'responsive-overlay', isPrefixed: true, isComponentOnly: true },
  { name: 'core-adoption', isPrefixed: false, isComponentOnly: true },
  // Repo-wide: one /publish command, one example site and one e2e suite per repo, checked at its root.
  { name: 'publish-command', isPrefixed: false, isComponentOnly: false, isRepoWide: true },
  { name: 'example-pages', isPrefixed: false, isComponentOnly: false, isRepoWide: true },
  { name: 'testing', isPrefixed: false, isComponentOnly: false, isRepoWide: true },
];

/** The suites that apply to a repo of `kind`. */
export function getRulebookSuites(kind) {
  return RULEBOOK_SUITES.filter((suite) => kind !== REGISTRY_KINDS.library || !suite.isComponentOnly);
}

/** The rulebook's prefix table (base-variables.md "Existing prefixes") → Map packageName → prefix. */
export function getRulebookPrefixes(rulebookPath = DEFAULT_RULEBOOK_PATH) {
  const baseVariablesText = getFileTextOrNull(join(rulebookPath, 'base-variables.md'));
  if (!baseVariablesText) return new Map();
  const tableRows = baseVariablesText.matchAll(/^\|\s*`(@keenmate\/[^`]+)`\s*\|\s*`([a-z]+)`\s*\|/gm);
  return new Map([...tableRows].map((match) => [match[1], match[2]]));
}

/** The prefix the rulebook reserved for `packageName` (a component planned before its repo exists), or null. */
export function getRulebookPrefix(packageName, rulebookPath = DEFAULT_RULEBOOK_PATH) {
  return getRulebookPrefixes(rulebookPath).get(packageName) ?? null;
}

/** The text without ANSI colour codes (the suites colour output when they think they're on a TTY). */
export const mapToTextWithoutColors = (text) => text.replace(ANSI_COLOR_PATTERN, '');

/** A suite's output → its failures: lines shaped `❌ FAIL <id> — <reason>` → [{ checkId, reason }]. */
export function parseSuiteFailures(suiteOutput) {
  return mapToTextWithoutColors(suiteOutput)
    .split(/\r?\n/)
    .map((line) => line.match(SUITE_FAILURE_PATTERN))
    .filter(Boolean)
    .map((match) => ({ checkId: match[1], reason: match[2].trim() }));
}

/**
 * The bash that runs the rulebook scripts. On Windows a bare `bash` can resolve to WSL's
 * (`System32\bash.exe`, `WindowsApps\bash.exe`), which can't read `C:/…` paths: every suite
 * exits 127 and the rulebook never runs. So: KMWC_BASH when set, else Git for Windows'
 * bash (found from PATH or the usual install roots), else `bash`.
 */
export function getBashPath({ platform = process.platform, env = process.env, isExistingFile = existsSync } = {}) {
  if (env.KMWC_BASH) return env.KMWC_BASH;
  if (platform !== 'win32') return 'bash';
  const pathEntries = (env.PATH || env.Path || '').split(';').filter(Boolean);
  const gitRoots = [
    ...pathEntries.map((entry) => entry.match(GIT_PATH_ENTRY_PATTERN)?.[1]).filter(Boolean),
    ...[env.ProgramFiles, env.ProgramW6432, env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs')].filter(Boolean).map((directory) => join(directory, 'Git')),
  ];
  return gitRoots.map((gitRoot) => join(gitRoot, GIT_BASH_RELATIVE_PATH)).find((bashPath) => isExistingFile(bashPath)) || 'bash';
}

/** Is the suite's script in the rulebook at `rulebookPath`? */
export function hasSuiteScript(rulebookPath, suiteName) {
  return existsSync(join(rulebookPath, `${suiteName}${SUITE_SCRIPT_SUFFIX}`));
}

/** Run one suite on `checkedRoot` → spawnSync's result (`status`, `stdout`, `stderr`, `error`). The prefix goes to a prefixed suite. */
export function runRulebookSuite(rulebookPath, suite, checkedRoot, prefix) {
  const scriptArgs = [mapToPosixPath(join(rulebookPath, `${suite.name}${SUITE_SCRIPT_SUFFIX}`)), mapToPosixPath(checkedRoot)];
  if (suite.isPrefixed && prefix) scriptArgs.push(prefix);
  return spawnSync(getBashPath(), scriptArgs, { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
}

/** Is the rulebook checked out at `rulebookPath`? */
export function hasRulebook(rulebookPath) {
  return existsSync(rulebookPath);
}
