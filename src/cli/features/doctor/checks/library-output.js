/**
 * Library output names: the files package.json points consumers at must be
 * the files the preset's library build emits — a renamed UMD/ES file or CSS
 * breaks consumers silently.
 */
import { getLibraryOutputFileName } from '../../../../mappers/config-mappers.js';
import { CHECK_NAMES } from './findings.js';

const PACKAGE_TARGET_FIELDS = ['main', 'module', 'types', 'typings', 'style', 'browser', 'unpkg', 'jsdelivr'];

/** The dist/ files the library build emits for a resolved `config.library`. */
export function getLibraryOutputPaths(library) {
  const outputPaths = library.formats.map((format) => `dist/${getLibraryOutputFileName(library, format)}`);
  outputPaths.push(`dist/${library.cssFileName}.css`);
  if (library.shouldEmitTypes) outputPaths.push('dist/index.d.ts');
  return outputPaths;
}

/** Every `./dist/…` target package.json points at, as [{ field, target }] (globs skipped). */
function getPackageDistTargets(packageJson) {
  const targets = [];
  const addTarget = (field, target) => {
    if (typeof target !== 'string') return;
    const normalizedTarget = target.replace(/^\.\//, '');
    if (normalizedTarget.startsWith('dist/') && !normalizedTarget.includes('*') && !normalizedTarget.endsWith('/')) targets.push({ field, target: normalizedTarget });
  };
  for (const field of PACKAGE_TARGET_FIELDS) addTarget(field, packageJson[field]);
  const visitExports = (value, path) => {
    if (typeof value === 'string') addTarget(path, value);
    else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) visitExports(child, `${path}[${JSON.stringify(key)}]`);
  };
  visitExports(packageJson.exports, 'exports');
  return targets;
}

/**
 * package.json targets the library build won't produce (Vite 6+ names the CSS after the
 * package unless kmwc.library.cssFileName says otherwise).
 */
export function getLibraryOutputMismatches(packageJson, library) {
  const outputPaths = new Set(getLibraryOutputPaths(library));
  // Types emitted by the repo's own step (`tsc`) aren't the preset's to know.
  const isOwnTypes = (target) => !library.shouldEmitTypes && target.endsWith('.d.ts');
  return getPackageDistTargets(packageJson).filter(({ target }) => !outputPaths.has(target) && !target.endsWith('.map') && !isOwnTypes(target));
}

/**
 * A hand-written vite.config's `lib.name` (the UMD global) — migration check: the
 * preset derives the global from kmwc.library.globalName. null when not found.
 */
export function parseLegacyGlobalName(viteConfigText) {
  const libraryBlock = viteConfigText.match(/\blib\s*:\s*\{([\s\S]*?)\}/);
  return libraryBlock?.[1].match(/\bname\s*:\s*['"]([A-Za-z_$][\w$]*)['"]/)?.[1] || null;
}

/** Doctor step: package.json targets match the library build's outputs. */
export function checkLibraryOutput({ config }, { addPass, addError }) {
  if (!config.hasPackageConfig || !config.library.shouldBuild) return;
  const outputMismatches = getLibraryOutputMismatches(config.packageJson, config.library);
  for (const { field, target } of outputMismatches) {
    addError(
      CHECK_NAMES.library,
      `package.json#${field} → ${target}, but the library build emits ${getLibraryOutputPaths(config.library).join(', ')}`,
      'set kmwc.library.fileName / cssFileName to the published names (or fix the package.json target)'
    );
  }
  if (!outputMismatches.length) addPass(CHECK_NAMES.library, 'package.json targets match the library build outputs');
}
