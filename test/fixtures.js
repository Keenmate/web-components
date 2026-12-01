/** Fixtures the unit tests share (not a test file: the runner picks up *.test.js only). */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';

export const PLAYGROUND_ROOT = join(DEVKIT_ROOT, 'playground');
export const createPackageJson = (packageConfig = {}) => ({ name: '@keenmate/web-sample', version: '1.2.3', description: 'A sample', kmwc: packageConfig });
export const getPlaygroundConfig = () => getKmwcConfig(PLAYGROUND_ROOT, { packageJson: JSON.parse(readFileSync(join(PLAYGROUND_ROOT, 'package.json'), 'utf8')) });

/** Run `callback`, then `cleanup` — after the promise settles when `callback` is async. */
function runThenCleanUp(callback, cleanup) {
  let result;
  try {
    result = callback();
  } catch (error) {
    cleanup();
    throw error;
  }
  if (result instanceof Promise) return result.finally(cleanup);
  cleanup();
  return result;
}

/** Run `callback(directory)` in a fresh temporary directory, removed afterwards. */
export function withTemporaryDirectory(prefix, callback) {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  return runThenCleanUp(() => callback(directory), () => rmSync(directory, { recursive: true, force: true }));
}

/** Write files under `root` (`'a/b.json': object` is written as JSON), making the folders. */
export function writeFiles(root, files) {
  for (const [filePath, content] of Object.entries(files)) {
    const fullPath = join(root, filePath);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, typeof content === 'string' ? content : JSON.stringify(content));
  }
}

/** Run `callback` with environment variables set (`undefined` removes one), then restore them. */
export function withEnvironment(variables, callback) {
  const previousValues = Object.fromEntries(Object.keys(variables).map((name) => [name, process.env[name]]));
  const setVariables = (values) => {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
  setVariables(variables);
  return runThenCleanUp(callback, () => setVariables(previousValues));
}

/** Run `callback` in `directory` (process.cwd), then go back. */
export function withWorkingDirectory(directory, callback) {
  const previousDirectory = process.cwd();
  process.chdir(directory);
  return runThenCleanUp(callback, () => process.chdir(previousDirectory));
}

/** Run a command with console.log / warn / error captured → `{ exitCode, output }`. */
export async function runQuietly(command) {
  const lines = [];
  const { log, warn, error } = console;
  console.log = console.warn = console.error = (...parts) => lines.push(parts.join(' '));
  try {
    return { exitCode: await command(), output: lines.join('\n') };
  } finally {
    Object.assign(console, { log, warn, error });
  }
}

/** Doctor findings of one level as `[check] message` lines. */
export const getFindingLines = (results, level) => results.filter((result) => result.level === level).map((result) => `[${result.checkName}] ${result.message}`);
