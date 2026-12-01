/**
 * Side layer: file-system helpers for the Node side (CLI, Vite preset, checks).
 * Synchronous on purpose: the CLI reads a handful of small files per run.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const DEFAULT_JSON_INDENTATION = '  ';

/** A file's text, or null when it doesn't exist. */
export function getFileTextOrNull(filePath) {
  return existsSync(filePath) ? readFileSync(filePath, 'utf8') : null;
}

export function getJsonFile(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

/** A JSON file's value, or null when the file doesn't exist. */
export function getJsonFileOrNull(filePath) {
  const text = getFileTextOrNull(filePath);
  return text == null ? null : JSON.parse(text);
}

/**
 * Write `value` as JSON with a trailing newline, in the indentation the file already
 * uses (a tab-indented package.json stays tab-indented); two spaces for a new file.
 */
export function writeJsonFile(filePath, value) {
  const indentation = getFileTextOrNull(filePath)?.match(/^[ \t]+(?=")/m)?.[0] || DEFAULT_JSON_INDENTATION;
  writeFileSync(filePath, JSON.stringify(value, null, indentation) + '\n');
}

/**
 * `<ancestor>/<relativePath>` for the nearest ancestor of `startPath` (itself included) that has it,
 * or null: a hoisted node_modules package, a checkout next to a parent folder.
 */
export function getNearestAncestorPath(startPath, relativePath) {
  for (let directory = resolve(startPath); ; directory = dirname(directory)) {
    const candidatePath = join(directory, relativePath);
    if (existsSync(candidatePath)) return candidatePath;
    if (dirname(directory) === directory) return null;
  }
}

/** The first of `fileNames` that exists under `root`, or null. */
export function getFirstExistingFile(root, fileNames) {
  return fileNames.find((fileName) => existsSync(join(root, fileName))) || null;
}

/**
 * Every file under `directoryPath`, recursively → paths relative to it (`/`-separated).
 * Directories named in `skippedDirectoryNames` are not entered.
 */
export function getFilesRecursive(directoryPath, { skippedDirectoryNames = [] } = {}) {
  if (!existsSync(directoryPath)) return [];
  return readdirSync(directoryPath).flatMap((entryName) => {
    const entryPath = join(directoryPath, entryName);
    if (!statSync(entryPath).isDirectory()) return [entryName];
    if (skippedDirectoryNames.includes(entryName)) return [];
    return getFilesRecursive(entryPath, { skippedDirectoryNames }).map((relativePath) => `${entryName}/${relativePath}`);
  });
}
