/**
 * Package contents: what `npm publish` would ship holds no dev-only files
 * (AI-assistant guidance, tests, example pages, local make config), and every
 * path package.json "files" names exists.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_FILES_EXCLUSIONS, PACKAGE_LEAK_RULES } from '../../constants.js';
import { getJsonFile } from '../../helpers/file-system.js';
import { getNpmFailureReason, runNpm } from '../../providers/npm-provider.js';
import { mapToPosixPath } from '../../helpers/url.js';
import { getPackageFilePath, getPackageLabel } from './workspace.js';
import { CHECK_NAMES } from './findings.js';

/** Packed paths that break PACKAGE_LEAK_RULES → [{ path, label }]. */
export function getPackageLeaks(packedPaths) {
  return packedPaths
    .map((packedPath) => mapToPosixPath(packedPath).replace(/^package\//, ''))
    .flatMap((packedPath) => {
      const leakRule = PACKAGE_LEAK_RULES.find((rule) => rule.pattern.test(packedPath));
      return leakRule ? [{ path: packedPath, label: leakRule.label }] : [];
    });
}

const GLOB_CHARACTER_PATTERN = /[*?[\]{}!]/;

/**
 * `files` entries naming one path (no glob, no `!` exclusion) that is neither on disk nor
 * gitignored → [entry]. npm skips a missing entry without a word; a gitignored one is a build
 * output (`dist`, the manifest) that only exists after a build.
 */
export function getMissingFilesEntries(packageRoot, filesEntries = []) {
  const missingEntries = filesEntries.filter((entry) => !GLOB_CHARACTER_PATTERN.test(entry) && !existsSync(join(packageRoot, entry)));
  if (!missingEntries.length) return [];
  // `git check-ignore` prints the ignored ones; outside a git checkout (exit 128, a fresh scaffold) nothing tells
  // a build output from a missing file, so nothing is reported.
  // Each entry is asked as a file and as a folder: a `dist/` rule only matches a path that is one.
  const askedPaths = missingEntries.flatMap((entry) => [entry, `${entry}/`]);
  const ignoreResult = spawnSync('git', ['check-ignore', '--no-index', ...askedPaths], { cwd: packageRoot, encoding: 'utf8' });
  if (ignoreResult.error || ignoreResult.status === 128) return [];
  const ignoredPaths = new Set((ignoreResult.stdout || '').split(/\r?\n/).filter(Boolean));
  return missingEntries.filter((entry) => !ignoredPaths.has(entry) && !ignoredPaths.has(`${entry}/`));
}

/** The file list `npm publish` would ship (no lifecycle scripts, nothing written) → { packedPaths } or { failureReason }. */
function getPackedPaths(packageRoot) {
  const packResult = runNpm(['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: packageRoot });
  if (packResult.error || packResult.status !== 0) return { failureReason: getNpmFailureReason(packResult) };
  try {
    const packReport = JSON.parse(packResult.stdout.slice(packResult.stdout.indexOf('[')));
    return { packedPaths: packReport[0].files.map((file) => file.path) };
  } catch (error) {
    return { failureReason: `unreadable output: ${error.message}` };
  }
}

/**
 * One package's `npm pack` list. A private workspace root is skipped: npm never publishes it and,
 * having no `files`, it would "leak" everything (list the packages in kmwc.packages). A private
 * single package (the devkit playground) is still checked — it stands in for a real one.
 */
function checkPackedFiles(checkedPackage, { addPass, addWarning, addError }) {
  const packageLabel = getPackageLabel(checkedPackage);
  const packageJson = getJsonFile(join(checkedPackage.root, 'package.json'));
  if (packageJson.private && packageJson.workspaces) {
    addPass(CHECK_NAMES.packageContents, `${packageLabel}private workspace root — never published, contents not checked`);
    return;
  }
  for (const missingEntry of getMissingFilesEntries(checkedPackage.root, packageJson.files)) {
    addWarning(
      CHECK_NAMES.packageContents,
      `${packageLabel}package.json "files" lists ${missingEntry}, which doesn't exist — npm skips it without a word`,
      "create it (a release's notes are written before publishing) or drop the entry"
    );
  }
  const { packedPaths, failureReason } = getPackedPaths(checkedPackage.root);
  if (!packedPaths) {
    addWarning(CHECK_NAMES.packageContents, `${packageLabel}npm pack --dry-run failed (${failureReason}) — package contents not checked`);
    return;
  }
  const packageLeaks = getPackageLeaks(packedPaths);
  for (const packageLeak of packageLeaks) {
    addError(
      CHECK_NAMES.packageContents,
      `${getPackageFilePath(checkedPackage, packageLeak.path)} would be published (${packageLeak.label})`,
      `exclude it in ${packageLabel ? `${checkedPackage.path}/` : ''}package.json "files" (e.g. ${PACKAGE_FILES_EXCLUSIONS.map((exclusion) => `"${exclusion}"`).join(', ')}) or narrow the glob`
    );
  }
  if (!packageLeaks.length) addPass(CHECK_NAMES.packageContents, `${packageLabel}${packedPaths.length} packed file(s), no dev-only files`);
}

/** Doctor step: every package's `npm pack` list ships no dev-only files. */
export function checkPackageContents({ config, shouldCheckPackage }, findings) {
  if (!shouldCheckPackage) return;
  for (const checkedPackage of config.packages) checkPackedFiles(checkedPackage, findings);
}
