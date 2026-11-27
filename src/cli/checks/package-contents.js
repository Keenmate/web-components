/**
 * Package contents: what `npm publish` would ship holds no dev-only files
 * (AI-assistant guidance, tests, example pages, local make config).
 */
import { join } from 'node:path';
import { PACKAGE_FILES_EXCLUSIONS, PACKAGE_LEAK_RULES } from '../../constants.js';
import { getJsonFile } from '../../helpers/file-system.js';
import { runNpm } from '../../helpers/npm.js';
import { mapToPosixPath } from '../../helpers/url.js';
import { getPackageFilePath, getPackageLabel } from './workspace.js';

/** Packed paths that break PACKAGE_LEAK_RULES → [{ path, label }]. */
export function getPackageLeaks(packedPaths) {
  return packedPaths
    .map((packedPath) => mapToPosixPath(packedPath).replace(/^package\//, ''))
    .flatMap((packedPath) => {
      const leakRule = PACKAGE_LEAK_RULES.find((rule) => rule.pattern.test(packedPath));
      return leakRule ? [{ path: packedPath, label: leakRule.label }] : [];
    });
}

/** The file list `npm publish` would ship (no lifecycle scripts, nothing written), or null when npm fails. */
function getPackedPaths(packageRoot) {
  try {
    const packResult = runNpm(['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: packageRoot });
    if (packResult.error || packResult.status !== 0) return null;
    const packReport = JSON.parse(packResult.stdout.slice(packResult.stdout.indexOf('[')));
    return packReport[0].files.map((file) => file.path);
  } catch {
    return null;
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
    addPass('package', `${packageLabel}private workspace root — never published, contents not checked`);
    return;
  }
  const packedPaths = getPackedPaths(checkedPackage.root);
  if (!packedPaths) {
    addWarning('package', `${packageLabel}npm pack --dry-run failed — package contents not checked`);
    return;
  }
  const packageLeaks = getPackageLeaks(packedPaths);
  for (const packageLeak of packageLeaks) {
    addError(
      'package',
      `${getPackageFilePath(checkedPackage, packageLeak.path)} would be published (${packageLeak.label})`,
      `exclude it in ${packageLabel ? `${checkedPackage.path}/` : ''}package.json "files" (e.g. ${PACKAGE_FILES_EXCLUSIONS.map((exclusion) => `"${exclusion}"`).join(', ')}) or narrow the glob`
    );
  }
  if (!packageLeaks.length) addPass('package', `${packageLabel}${packedPaths.length} packed file(s), no dev-only files`);
}

/** Doctor step: every package's `npm pack` list ships no dev-only files. */
export function checkPackageContents({ config, shouldCheckPackage }, findings) {
  if (!shouldCheckPackage) return;
  for (const checkedPackage of config.packages) checkPackedFiles(checkedPackage, findings);
}
