/**
 * Core's default loader class: the CSS must style the class the INSTALLED core
 * draws. Core 6d6b768 renamed `<prefix>-loader` → `<prefix>__loader` with no
 * overlap release; renaming the CSS before (or after) the core bump leaves the
 * default loader unstyled, and no rulebook check sees that (a VALIDATION-NOTES
 * `## C-NC-8` even hides a leftover old class).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CORE_PACKAGE_NAME, REGISTRY_KINDS } from '../../constants.js';
import { mapToCssWithoutComments } from '../../helpers/css.js';
import { getFileTextOrNull, getFilesRecursive, getJsonFile, getNearestAncestorPath } from '../../helpers/file-system.js';
import { mapToRegExpSource } from '../../helpers/text.js';
import { getPackageFilePath } from './workspace.js';
import { CHECK_NAMES } from './findings.js';

const CORE_PACKAGE_PATH = join('node_modules', CORE_PACKAGE_NAME);
const CORE_RENDER_LOADER_FILE = join('dist', 'dom', 'render-loader.js');
const SOURCE_DIRECTORY = 'src';
const SKIPPED_SOURCE_DIRECTORY_NAMES = ['node_modules', 'dist'];

/**
 * The separator in the class core's default loader gets: `'__'` (`<prefix>__loader`),
 * `'-'` (`<prefix>-loader`, before core 6d6b768), or null when the build doesn't say.
 */
export function parseCoreLoaderSeparator(renderLoaderText) {
  const match = renderLoaderText.match(/\$\{\s*[\w$.]+\s*\}(__|-)loader(?![\w-])/) || renderLoaderText.match(/\+\s*["'`](__|-)loader["'`]/);
  return match ? match[1] : null;
}

/** The loader classes a stylesheet styles: [{ className, separator }]. */
export function parseStyledLoaderClasses(cssText, prefix) {
  // A literal dot, and the class ends there: `.cms-loader` isn't prefix `ms`'s, `.ms__loaders` isn't its loader.
  const pattern = new RegExp(String.raw`\.(${mapToRegExpSource(prefix)}(__|-)loader)(?![\w-])`, 'g');
  const classes = new Map([...mapToCssWithoutComments(cssText).matchAll(pattern)].map((match) => [match[1], match[2]]));
  return [...classes].map(([className, separator]) => ({ className, separator }));
}

/** The installed core (walking up for hoisted installs): { version, separator } or null. */
export function getCoreLoader(root) {
  const corePackageJsonPath = getNearestAncestorPath(root, join(CORE_PACKAGE_PATH, 'package.json'));
  if (!corePackageJsonPath) return null;
  const renderLoaderText = getFileTextOrNull(join(dirname(corePackageJsonPath), CORE_RENDER_LOADER_FILE));
  return { version: getJsonFile(corePackageJsonPath).version, separator: renderLoaderText ? parseCoreLoaderSeparator(renderLoaderText) : null };
}

/** Loader classes styled in the component's src CSS: [{ file, className, separator }]. */
export function getStyledLoaderClasses(root, prefix) {
  return getFilesRecursive(join(root, SOURCE_DIRECTORY), { skippedDirectoryNames: SKIPPED_SOURCE_DIRECTORY_NAMES })
    .filter((filePath) => filePath.endsWith('.css'))
    .map((filePath) => `${SOURCE_DIRECTORY}/${filePath}`)
    .flatMap((file) => parseStyledLoaderClasses(readFileSync(join(root, file), 'utf8'), prefix).map((styledClass) => ({ file, ...styledClass })));
}

/**
 * Styled loader classes vs the separator core draws → { isCoreClassStyled, renamedClasses,
 * collidingClasses }. A class with the other separator is a rename done too early / too late —
 * unless core is still on `-` and its class is styled too: then the `__loader` is the
 * component's own element (web-multiselect's loading-state row), which collides once core
 * draws `<prefix>__loader`.
 */
export function getLoaderClassVerdict(coreSeparator, styledLoaderClasses) {
  const isCoreClassStyled = styledLoaderClasses.some(({ separator }) => separator === coreSeparator);
  const otherClasses = styledLoaderClasses.filter(({ separator }) => separator !== coreSeparator);
  const isOwnLoaderElement = coreSeparator === '-' && isCoreClassStyled;
  return {
    isCoreClassStyled,
    renamedClasses: isOwnLoaderElement ? [] : otherClasses,
    collidingClasses: isOwnLoaderElement ? otherClasses : [],
  };
}

/** One component package: its CSS styles the class its installed core draws. */
function checkPackageLoaderClass(config, checkedPackage, { addPass, addWarning, addError }) {
  const coreLoader = getCoreLoader(checkedPackage.root);
  if (!coreLoader?.separator) return;
  const coreClassName = `${config.prefix}${coreLoader.separator}loader`;
  const styledLoaderClasses = getStyledLoaderClasses(checkedPackage.root, config.prefix).map((styledClass) => ({
    ...styledClass,
    file: getPackageFilePath(checkedPackage, styledClass.file),
  }));
  const { isCoreClassStyled, renamedClasses, collidingClasses } = getLoaderClassVerdict(coreLoader.separator, styledLoaderClasses);
  for (const { file, className } of collidingClasses) {
    addWarning(
      CHECK_NAMES.coreLoader,
      `${file} styles .${className} next to core's .${coreClassName} — from core 6d6b768 on, core draws its default loader as <span class="${className}"> and it picks up these rules`,
      `rename the component's own .${className} element (e.g. .${config.prefix}__loading) in the same change as the core bump`
    );
  }
  for (const { file, className } of renamedClasses) {
    addError(
      CHECK_NAMES.coreLoader,
      `${file} styles .${className}, but core ${coreLoader.version} draws the default loader as <span class="${coreClassName}"> — it renders unstyled`,
      coreLoader.separator === '__'
        ? `rename .${className} → .${coreClassName} (CSS, tests, docs; keep the --${config.prefix}-loader-* tokens)`
        : `keep .${coreClassName} until the component builds on a core that draws <prefix>__loader, then rename in the same change`
    );
  }
  if (isCoreClassStyled && !renamedClasses.length) addPass(CHECK_NAMES.coreLoader, `CSS styles .${coreClassName}, the class core ${coreLoader.version} draws`);
}

/** Doctor step: every component package styles the loader class its core draws. */
export function checkLoaderClasses({ config }, findings) {
  if (!config.prefix || config.kind === REGISTRY_KINDS.library) return;
  for (const checkedPackage of config.packages.filter((packageEntry) => packageEntry.kind === REGISTRY_KINDS.component)) {
    checkPackageLoaderClass(config, checkedPackage, findings);
  }
}
