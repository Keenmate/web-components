/**
 * Monorepos: a repo with npm workspaces lists its packages in kmwc.packages,
 * so doctor checks each one for its kind (a private workspace root is never
 * published).
 */
import { join, relative, resolve } from 'node:path';
import { mapToPosixPath } from '../../../../helpers/url.js';
import { CHECK_NAMES } from './findings.js';
import { getComponentFolderNames, hasComponentFile } from '../../../../providers/component-files-provider.js';

const ROOT_PACKAGE_PATH = '.';

/** Does the config list packages below the repo root (a monorepo)? */
export function hasWorkspacePackages(config) {
  return config.packages.some((checkedPackage) => checkedPackage.path !== ROOT_PACKAGE_PATH);
}

/** `src/x.css` in a workspace package → `packages/web-x/src/x.css`; unchanged at the repo root. */
export function getPackageFilePath(checkedPackage, filePath) {
  return checkedPackage.path === ROOT_PACKAGE_PATH ? filePath : `${mapToPosixPath(checkedPackage.path).replace(/\/$/, '')}/${filePath}`;
}

/** The label a package's findings start with: '' at the repo root, `packages/web-x: ` in a monorepo. */
export function getPackageLabel(checkedPackage) {
  return checkedPackage.path === ROOT_PACKAGE_PATH ? '' : `${checkedPackage.path}: `;
}

/** The workspace directories package.json declares (`packages/*` → each subdirectory with a package.json). */
export function getWorkspaceRoots(config) {
  const workspaces = config.packageJson.workspaces;
  const workspacePatterns = Array.isArray(workspaces) ? workspaces : workspaces?.packages || [];
  return workspacePatterns.flatMap((pattern) => {
    if (!pattern.endsWith('/*')) return [resolve(config.root, pattern)];
    const parentPath = resolve(config.root, pattern.slice(0, -2));
    return getComponentFolderNames(parentPath, '.')
      .map((entryName) => join(parentPath, entryName))
      .filter((entryPath) => hasComponentFile(entryPath, 'package.json'));
  });
}

/**
 * Doctor step: a monorepo lists its packages in kmwc.packages, or doctor checks only the root
 * (which a private workspace root never publishes). Every workspace package is listed; every
 * listed one exists.
 */
export function checkWorkspacePackages({ config }, { addPass, addWarning, addError }) {
  for (const checkedPackage of config.packages) {
    if (!hasComponentFile(checkedPackage.root, 'package.json')) addError(CHECK_NAMES.workspace, `kmwc.packages lists ${checkedPackage.path}, which has no package.json`, 'fix the path');
  }
  const workspaceRoots = getWorkspaceRoots(config);
  if (!workspaceRoots.length) return;
  const getRepoPath = (absolutePath) => mapToPosixPath(relative(config.root, absolutePath));
  if (!config.packageJson.kmwc?.packages) {
    addWarning(
      CHECK_NAMES.workspace,
      `npm workspaces (${workspaceRoots.map(getRepoPath).join(', ')}) but no kmwc.packages — doctor checks the root as the package`,
      `list them: "packages": [${workspaceRoots.map((workspaceRoot) => `{ "path": "${getRepoPath(workspaceRoot)}", "kind": "component" | "library" }`).join(', ')}]`
    );
    return;
  }
  const listedRoots = new Set(config.packages.map((checkedPackage) => checkedPackage.root));
  const unlistedRoots = workspaceRoots.filter((workspaceRoot) => !listedRoots.has(workspaceRoot));
  for (const workspaceRoot of unlistedRoots) {
    addWarning(CHECK_NAMES.workspace, `workspace package ${getRepoPath(workspaceRoot)} is not in kmwc.packages — doctor doesn't check it`, `add { "path": "${getRepoPath(workspaceRoot)}", "kind": … }`);
  }
  if (!unlistedRoots.length) addPass(CHECK_NAMES.workspace, `kmwc.packages lists every workspace package (${config.packages.map((checkedPackage) => `${checkedPackage.path} ${checkedPackage.kind}`).join(', ')})`);
}
