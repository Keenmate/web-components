/**
 * The rulebook suites: doctor runs the BlissFramework `guidelines/web-components/
 * *.checks.sh` scripts (path: kmwc.rulebook.path / KMWC_RULEBOOK_PATH) and reports
 * their FAILs. The rulebook stays the single source of truth; when it isn't
 * checked out (or bash is missing) the suites are skipped with a warning.
 */
import { existsSync } from 'node:fs';
import { getBashPath, getRulebookSuites, hasSuiteScript, mapToTextWithoutColors, parseSuiteFailures, RULEBOOK_SUITES, runRulebookSuite } from '../../providers/rulebook-provider.js';
import { getAcceptedCheckIds, VALIDATION_NOTES_FILE } from './validation-notes.js';
import { hasWorkspacePackages } from './workspace.js';
import { CHECK_NAMES } from './findings.js';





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
    if (!hasSuiteScript(config.rulebook.path, suite.name)) continue;
    const suiteResult = runRulebookSuite(config.rulebook.path, suite, checkedRoot, config.prefix);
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
