/**
 * Provider: a component repo's files — kmwc's business (layers-of-application.md "Provider or
 * helper?"). Whether a checkout is there; reading and writing the files kmwc owns in it.
 * Generic file plumbing stays in helpers/file-system.js.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getJsonFile } from '../helpers/file-system.js';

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
