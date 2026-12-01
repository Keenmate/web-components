/**
 * The rulebook suites: doctor runs the BlissFramework `guidelines/web-components/
 * *.checks.sh` scripts (path: kmwc.rulebook.path / KMWC_RULEBOOK_PATH) and reports
 * their FAILs. The rulebook stays the single source of truth; when it isn't
 * checked out (or bash is missing) the suites are skipped with a warning.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { REGISTRY_KINDS } from '../../constants.js';
import { mapToPosixPath } from '../../helpers/url.js';
import { getAcceptedCheckIds, VALIDATION_NOTES_FILE } from './validation-notes.js';
import { hasWorkspacePackages } from './workspace.js';
import { CHECK_NAMES } from './findings.js';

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

const SUITE_SCRIPT_SUFFIX = '.checks.sh';
const SUITE_FAILURE_PATTERN = /FAIL\s+(\S+)\s+[—-]+\s+(.*)$/;
const ANSI_COLOR_PATTERN = /\x1b\[[0-9;]*m/g;
const GIT_BASH_RELATIVE_PATH = join('bin', 'bash.exe');
// PATH entries Git for Windows adds — each sits one or two levels under the install root.
const GIT_PATH_ENTRY_PATTERN = /^(.*[\\/]Git)[\\/](?:cmd|bin|usr[\\/]bin|mingw64[\\/]bin)[\\/]?$/i;

/** The suites that apply to a repo of `kind`. */
export function getRulebookSuites(kind) {
  return RULEBOOK_SUITES.filter((suite) => kind !== REGISTRY_KINDS.library || !suite.isComponentOnly);
}

/** The text without ANSI colour codes (the suites colour output when they think they're on a TTY). */
const mapToTextWithoutColors = (text) => text.replace(ANSI_COLOR_PATTERN, '');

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

function runRulebookSuite(config, suite, checkedRoot) {
  const scriptArgs = [mapToPosixPath(join(config.rulebook.path, `${suite.name}${SUITE_SCRIPT_SUFFIX}`)), mapToPosixPath(checkedRoot)];
  if (suite.isPrefixed && config.prefix) scriptArgs.push(config.prefix);
  return spawnSync(getBashPath(), scriptArgs, { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
}

/**
 * The suite runs: a package's suites run in the package (for its kind), the repo-wide ones once
 * at the root. A single-package repo runs all at the root → { suiteRuns: [{ suite, checkedRoot, checkName,
 * acceptedCheckIds }], skippedKinds: [{ checkName, kind }] } — a package whose kind skips the component-only suites.
 */
function getSuiteRuns(config) {
  const isMonorepo = hasWorkspacePackages(config);
  const isRunInPackage = (suite) => !isMonorepo || !suite.isRepoWide;
  const suiteRuns = [];
  const skippedKinds = [];
  for (const checkedPackage of config.packages) {
    const suites = getRulebookSuites(checkedPackage.kind).filter(isRunInPackage);
    const packageSuffix = isMonorepo ? `@${checkedPackage.path}` : '';
    if (suites.length < RULEBOOK_SUITES.filter(isRunInPackage).length) skippedKinds.push({ checkName: `${CHECK_NAMES.rulebook}${packageSuffix}`, kind: checkedPackage.kind });
    const acceptedCheckIds = new Set([...getAcceptedCheckIds(config.root), ...getAcceptedCheckIds(checkedPackage.root)]);
    for (const suite of suites) suiteRuns.push({ suite, checkedRoot: checkedPackage.root, checkName: `${CHECK_NAMES.rulebook}:${suite.name}${packageSuffix}`, acceptedCheckIds });
  }
  if (isMonorepo) {
    const acceptedCheckIds = getAcceptedCheckIds(config.root);
    for (const suite of RULEBOOK_SUITES.filter((repoSuite) => repoSuite.isRepoWide)) suiteRuns.push({ suite, checkedRoot: config.root, checkName: `${CHECK_NAMES.rulebook}:${suite.name}`, acceptedCheckIds });
  }
  return { suiteRuns, skippedKinds };
}

/** Doctor step: every applicable suite runs; its FAILs are errors unless VALIDATION-NOTES.md accepts them. */
export function checkRulebook({ config, shouldRunRulebook }, findings) {
  if (!shouldRunRulebook) return;
  const { addPass, addWarning, addError } = findings;
  if (!existsSync(config.rulebook.path)) {
    addWarning(CHECK_NAMES.rulebook, `rulebook not found at ${config.rulebook.path} — rulebook checks skipped`, 'check out BlissFramework or set KMWC_RULEBOOK_PATH / kmwc.rulebook.path');
    return;
  }
  const skippedSuiteNames = new Set(config.rulebook.skippedChecks);
  const { suiteRuns, skippedKinds } = getSuiteRuns(config);
  const componentOnlySuiteNames = RULEBOOK_SUITES.filter((suite) => suite.isComponentOnly).map((suite) => suite.name);
  for (const { checkName, kind } of skippedKinds) addPass(checkName, `${kind}: component-only suites not run (${componentOnlySuiteNames.join(', ')})`);
  for (const { suite, checkedRoot, checkName, acceptedCheckIds } of suiteRuns) {
    if (skippedSuiteNames.has(suite.name)) continue;
    if (!existsSync(join(config.rulebook.path, `${suite.name}${SUITE_SCRIPT_SUFFIX}`))) continue;
    const suiteResult = runRulebookSuite(config, suite, checkedRoot);
    if (suiteResult.error) {
      addWarning(CHECK_NAMES.rulebook, `cannot run bash (${suiteResult.error.code}) — rulebook checks skipped`, 'install Git Bash / run from a POSIX shell');
      return;
    }
    const failures = parseSuiteFailures(suiteResult.stdout);
    // A suite passes with exit 0 and fails with exit 1 + FAIL lines. Anything else (2 = usage,
    // 127 = the script wasn't found — WSL's bash on a C:/ path) means it never ran: say so,
    // never count it as a pass.
    const hasRun = suiteResult.status === 0 || (suiteResult.status === 1 && failures.length > 0);
    if (!hasRun) {
      const reason = mapToTextWithoutColors(suiteResult.stderr || suiteResult.stdout).trim().split(/\r?\n/)[0] || 'no output';
      addWarning(checkName, `suite could not run (exit ${suiteResult.status}): ${reason}`, `bash used: ${getBashPath()} — set KMWC_BASH to Git for Windows' bash.exe if this is WSL's`);
      continue;
    }
    for (const failure of failures) {
      // An architectural decision recorded in VALIDATION-NOTES.md (the rulebook's accepted-deviation file).
      if (acceptedCheckIds.has(failure.checkId)) addPass(checkName, `${failure.checkId} accepted deviation (${VALIDATION_NOTES_FILE}): ${failure.reason}`, { isAcceptedDeviation: true });
      else addError(checkName, `${failure.checkId} ${failure.reason}`, `see ${suite.name}.checks.md → ${failure.checkId}`);
    }
    if (!failures.length) addPass(checkName, 'all auto checks pass');
  }
}
