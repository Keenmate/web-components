/**
 * Provider: a component repo's files — kmwc's business (layers-of-application.md "Provider or
 * helper?"). Whether a checkout is there; reading and writing the files kmwc owns in it.
 * Generic file plumbing stays in helpers/file-system.js.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join, resolve } from 'node:path';
import { getFileTextOrNull, getFilesRecursive, getFirstExistingFile, getJsonFile, getJsonFileOrNull, getNearestAncestorPath, writeJsonFile } from '../helpers/file-system.js';

const PACKAGE_JSON_FILE = 'package.json';

/** `candidateRoot` when a repo is checked out there (it has a package.json), else null — null in, null out. */
export function getCheckoutRoot(candidateRoot) {
  return candidateRoot && existsSync(join(candidateRoot, PACKAGE_JSON_FILE)) ? candidateRoot : null;
}

/** The package.json of the repo at `root`; a repo without one is an error. */
export function getComponentPackageJson(root) {
  const packageJsonPath = join(resolve(root), PACKAGE_JSON_FILE);
  if (!existsSync(packageJsonPath)) throw new Error(`kmwc: no package.json in ${resolve(root)}`);
  return getJsonFile(packageJsonPath);
}

/** Is `relativePath` in the repo at `root`? */
export function hasComponentFile(root, relativePath) {
  return existsSync(join(root, relativePath));
}

/** The first of `fileNames` the repo has (`vite.config.ts` or `.js` …), or null. */
export function getFirstComponentFile(root, fileNames) {
  return getFirstExistingFile(root, fileNames);
}

/** One of the repo's files as text, or null when it has none. */
export function getComponentFileText(root, relativePath) {
  return getFileTextOrNull(join(root, relativePath));
}

/** One of the repo's JSON files, or null when it has none (a malformed one throws). */
export function getComponentJsonFile(root, relativePath) {
  return getJsonFileOrNull(join(root, relativePath));
}

/** Every file under one of the repo's folders, as `<folder>/<path>` (`/`-separated); folders named in `skippedDirectoryNames` aren't entered. */
export function getComponentFiles(root, relativePath, { skippedDirectoryNames = [] } = {}) {
  return getFilesRecursive(join(root, relativePath), { skippedDirectoryNames }).map((filePath) => `${relativePath}/${filePath}`);
}

/** The names in one of the repo's folders, filtered by `isIncluded(name)` — none when the folder doesn't exist. */
export function getComponentFolderNames(root, relativePath, isIncluded = () => true) {
  const folderPath = resolve(root, relativePath);
  return existsSync(folderPath) && statSync(folderPath).isDirectory() ? readdirSync(folderPath).filter(isIncluded) : [];
}

/**
 * The text of a stylesheet source — one file, or every file under a folder whose extension is in
 * `extensions` (paths as resolved by the caller), or null when the source doesn't exist.
 */
export function getSourceTexts(sourcePath, extensions) {
  if (!existsSync(sourcePath)) return null;
  if (!statSync(sourcePath).isDirectory()) return [readFileSync(sourcePath, 'utf8')];
  return getFilesRecursive(sourcePath)
    .filter((filePath) => extensions.has(extname(filePath)))
    .map((filePath) => readFileSync(join(sourcePath, filePath), 'utf8'));
}

/** Where `packageName` is installed for the repo at `root` (walking up for a hoisted install), or null. */
export function getInstalledPackageRoot(root, packageName) {
  const packageJsonPath = getNearestAncestorPath(root, join('node_modules', packageName, PACKAGE_JSON_FILE));
  return packageJsonPath ? dirname(packageJsonPath) : null;
}

/**
 * Which of `relativePaths` the repo's git ignores (each asked as a file and as a folder: a `dist/`
 * rule only matches a folder) → Set, or null outside a git checkout (nothing is known then).
 */
export function getGitIgnoredPaths(root, relativePaths) {
  const askedPaths = relativePaths.flatMap((relativePath) => [relativePath, `${relativePath}/`]);
  const ignoreResult = spawnSync('git', ['check-ignore', '--no-index', ...askedPaths], { cwd: root, encoding: 'utf8' });
  if (ignoreResult.error || ignoreResult.status === 128) return null;
  const ignoredPaths = new Set((ignoreResult.stdout || '').split(/\r?\n/).filter(Boolean));
  return new Set(relativePaths.filter((relativePath) => ignoredPaths.has(relativePath) || ignoredPaths.has(`${relativePath}/`)));
}

/** Write one of the repo's files, making its folder. */
export function writeComponentFile(root, relativePath, text) {
  const filePath = join(root, relativePath);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, text);
}

/** Write the repo's package.json (in the indentation it has). */
export function writeComponentPackageJson(root, packageJson) {
  writeJsonFile(join(root, PACKAGE_JSON_FILE), packageJson);
}
