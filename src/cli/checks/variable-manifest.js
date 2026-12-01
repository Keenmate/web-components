/**
 * The variable manifest (component-variables.manifest.json) against the CSS.
 * The manifest feeds the IDE-autocomplete outputs (vscode.css-custom-data.json,
 * web-types.json) and theme-designer, but is hand-maintained — so it drifts
 * from the CSS. `kmwc check-vars` makes drift a build failure; doctor reports
 * the same verdict.
 *
 * Contract (prefix = kmwc.prefix or manifest.prefix, e.g. `ms`):
 *   - every `--base-*` read via var() must be in baseVariables, and vice versa —
 *     except an entry with `"readBy"`: a core module rendered inside the component
 *     reads it, not the component's CSS (rulebook base-variables.md "Input variables")
 *   - checkMode "declared" (default): every `--<prefix>-*` DECLARED (`--x:`) or
 *     READ (`var(--x)`) must be in componentVariables, and vice versa. A read
 *     without a declaration is an input variable — a public knob that is unset by
 *     design, e.g. one forwarded to core's menu so a page-wide value still applies
 *   - checkMode "consumed": only `var(--<prefix>-*)` reads count (for components
 *     whose knobs are all read-with-fallback; a declared-but-unread name is dead)
 *   - names in kmwc.cssVariables.internalVariables are runtime internals — exempt
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { MANIFEST_SCHEMA_URL } from '../../constants.js';
import { mapToCssWithoutComments } from '../../helpers/css.js';
import { getFilesRecursive, getJsonFile } from '../../helpers/file-system.js';
import { mapToRegExpSource } from '../../helpers/text.js';
import { CHECK_NAMES } from './findings.js';

const STYLESHEET_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less', '.pcss']);
export const CHECK_MODES = { declared: 'declared', consumed: 'consumed', off: 'off' };
/** The verdict lists that mean the manifest is out of sync with the CSS. */
const VERDICT_DIFFERENCE_KEYS = ['missingBaseVariables', 'unusedBaseVariables', 'unusedComponentVariables', 'undocumentedComponentVariables'];

/**
 * Directories are scanned for stylesheets; a file listed explicitly is read
 * whatever its type — e.g. a built bundle that inlines the compiled CSS, for
 * components whose SCSS generates variable names via interpolation, or a core
 * module whose CSS the component renders (`@keenmate/web-components-core/dist/menu/styles.js`
 * — a package path resolves from node_modules).
 */
function getStylesheetTexts(sourcePath) {
  if (!existsSync(sourcePath)) throw new Error(`cssVariables source not found: ${sourcePath}`);
  if (!statSync(sourcePath).isDirectory()) return [readFileSync(sourcePath, 'utf8')];
  return getFilesRecursive(sourcePath)
    .filter((filePath) => STYLESHEET_EXTENSIONS.has(extname(filePath)))
    .map((filePath) => readFileSync(join(sourcePath, filePath), 'utf8'));
}

/** A source relative to the repo, else a package path (`@scope/pkg/dist/x.js`) under node_modules. */
function getSourcePath(root, sourcePath) {
  const repoPath = resolve(root, sourcePath);
  if (existsSync(repoPath) || sourcePath.startsWith('.')) return repoPath;
  const packagePath = resolve(root, 'node_modules', sourcePath);
  return existsSync(packagePath) ? packagePath : repoPath;
}

/** The manifest against the CSS → the names on each side of every difference, and the manifest's counts. */
export function checkManifestVariables({ cssText, manifest, prefix, internalVariables = [], checkMode = CHECK_MODES.declared }) {
  const plainCssText = mapToCssWithoutComments(cssText);
  const prefixSource = mapToRegExpSource(prefix);
  // A declaration is followed by a colon; a var() read by `)` or `,`.
  const declaredVariables = new Set([...plainCssText.matchAll(new RegExp(`--(${prefixSource}-[a-z0-9-]+)\\s*:`, 'gi'))].map((match) => match[1]));
  const consumedVariables = new Set([...plainCssText.matchAll(new RegExp(`var\\(\\s*--(${prefixSource}-[a-z0-9-]+)`, 'gi'))].map((match) => match[1]));
  const consumedBaseVariables = new Set([...plainCssText.matchAll(/var\(\s*--(base-[a-z0-9-]+)/gi)].map((match) => match[1]));

  const componentVariablesInCss = checkMode === CHECK_MODES.consumed ? consumedVariables : new Set([...declaredVariables, ...consumedVariables]);
  const internalVariableNames = new Set(internalVariables);
  const manifestComponentVariables = new Set((manifest.componentVariables || []).map((entry) => entry.name));
  const manifestBaseVariables = new Set((manifest.baseVariables || []).map((entry) => entry.name));
  const readElsewhereBaseVariables = new Set((manifest.baseVariables || []).filter((entry) => entry.readBy).map((entry) => entry.name));
  const getDifference = (left, right) => [...left].filter((name) => !right.has(name)).sort();

  return {
    missingBaseVariables: getDifference(consumedBaseVariables, manifestBaseVariables),
    unusedBaseVariables: getDifference(manifestBaseVariables, consumedBaseVariables).filter((name) => !readElsewhereBaseVariables.has(name)),
    unusedComponentVariables: getDifference(manifestComponentVariables, componentVariablesInCss),
    undocumentedComponentVariables: getDifference(componentVariablesInCss, manifestComponentVariables).filter((name) => !internalVariableNames.has(name)),
    counts: { base: manifestBaseVariables.size, component: manifestComponentVariables.size },
  };
}

/** Is the verdict free of differences? */
function isManifestInSync(verdict) {
  return !VERDICT_DIFFERENCE_KEYS.some((key) => verdict[key].length);
}

/**
 * The repo's manifest checked against its CSS sources → { verdict, prefix, schemaUrl }, or
 * { skippedReason } when there's nothing to check. Shared by `kmwc check-vars` and doctor.
 */
export function getManifestVerdict(config) {
  if (!config.cssVariables.isEnabled) return { skippedReason: 'off (kmwc.cssVariables is false)' };
  const manifestPath = resolve(config.root, config.cssVariables.manifest);
  if (!existsSync(manifestPath)) return { skippedReason: `no ${config.cssVariables.manifest}` };
  const manifest = getJsonFile(manifestPath);
  const prefix = config.prefix || manifest.prefix;
  if (!prefix) throw new Error('no variable prefix — set kmwc.prefix or "prefix" in the manifest');

  const cssText = config.cssVariables.sources.flatMap((sourcePath) => getStylesheetTexts(getSourcePath(config.root, sourcePath))).join('\n');
  const verdict = checkManifestVariables({
    cssText,
    manifest,
    prefix,
    internalVariables: config.cssVariables.internalVariables,
    checkMode: config.cssVariables.checkMode,
  });
  return { verdict, prefix, schemaUrl: manifest.$schema };
}

/** Doctor step: the manifest matches the CSS — the verdict `kmwc check-vars` gives (undocumented = warning). */
export function checkVariableManifest({ config }, { addPass, addWarning, addError }) {
  if (!config.hasPackageConfig) return;
  let manifestVerdict;
  try {
    manifestVerdict = getManifestVerdict(config);
  } catch (error) {
    addError(CHECK_NAMES.variables, `kmwc check-vars can't run: ${error.message}`, 'fix kmwc.cssVariables (sources / manifest / prefix)');
    return;
  }
  const { verdict, prefix, schemaUrl, skippedReason } = manifestVerdict;
  if (skippedReason) return;
  if (schemaUrl !== MANIFEST_SCHEMA_URL) {
    addWarning(
      CHECK_NAMES.variables,
      schemaUrl ? `the manifest's $schema is ${schemaUrl}, not the published schema` : "the manifest has no $schema — editors can't validate or autocomplete it",
      `set "$schema": "${MANIFEST_SCHEMA_URL}"`
    );
  }
  const fixHint = 'edit the manifest to match the CSS (npm run check:vars lists every name)';
  const renderNames = (names) => names.map((name) => `--${name}`).join(', ');
  if (verdict.missingBaseVariables.length) addError(CHECK_NAMES.variables, `--base-* read in CSS but missing from the manifest: ${renderNames(verdict.missingBaseVariables)}`, fixHint);
  if (verdict.unusedBaseVariables.length) addError(CHECK_NAMES.variables, `--base-* in the manifest but not read in CSS: ${renderNames(verdict.unusedBaseVariables)}`, fixHint);
  if (verdict.unusedComponentVariables.length) addError(CHECK_NAMES.variables, `--${prefix}-* in the manifest but not in CSS: ${renderNames(verdict.unusedComponentVariables)}`, fixHint);
  if (verdict.undocumentedComponentVariables.length) {
    addWarning(CHECK_NAMES.variables, `--${prefix}-* in CSS but missing from the manifest: ${renderNames(verdict.undocumentedComponentVariables)}`, `${fixHint}; runtime internals go in kmwc.cssVariables.internalVariables`);
  }
  if (isManifestInSync(verdict)) addPass(CHECK_NAMES.variables, `variable manifest in sync — ${verdict.counts.base} base, ${verdict.counts.component} component vars`);
}
