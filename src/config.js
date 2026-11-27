/**
 * `@keenmate/web-components-devkit` — config resolution.
 *
 * Every component describes itself ONCE, in the `kmwc` section of its
 * package.json. The Vite preset, the Playwright preset and every `kmwc` CLI
 * command read it through `getKmwcConfig()`, so ports, titles, accent colours,
 * analytics ids and image names can't drift between vite.config.ts, the
 * Makefile, the Dockerfile and the example pages.
 *
 * Plain JSON (not a JS config file) on purpose: the CLI, templates and the
 * README generator read it without a TS loader, and the registry generator can
 * read sibling repos without executing their code.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEVKIT_ROOT } from './devkit-root.js';
import { REGISTRY_KINDS, SOCIAL_IMAGE_FILE } from './constants.js';
import { getRegistry, getRegistryEntry, PREVIEW_PORT_OFFSET, IMAGE_PORT_OFFSET } from './registry.js';
import { DEFAULT_RULEBOOK_PATH, getRulebookPath } from './rulebook.js';
import { getJsonFile } from './helpers/file-system.js';
import { mapToTitleCase, mapToPascalCase } from './helpers/text.js';

// This entry's public surface from before the registry, the rulebook lookup and the
// helpers had modules of their own.
export { DEVKIT_ROOT } from './devkit-root.js';
export { NON_PAGE_HTML_FILES, SOCIAL_IMAGE_FILE } from './constants.js';
export {
  getRegistry,
  getRegistryKind,
  getRegistryAccent,
  getPortsForBlock,
  getPortRange,
  getNextPortBlock,
  PORT_BLOCK_SIZE,
  PORT_RANGES,
  PREVIEW_PORT_OFFSET,
  IMAGE_PORT_OFFSET,
} from './registry.js';
export { getRulebookPath, DEFAULT_RULEBOOK_PATH } from './rulebook.js';
export { getJsonFile } from './helpers/file-system.js';
export { getPeerModule, loadPeerModule } from './helpers/peer-modules.js';
export { mapToTitleCase, mapToPascalCase } from './helpers/text.js';

/** Files the devkit now owns — finding one of these in a component is a doctor error. */
export const LEGACY_FILES = [
  'examples-chapter-nav.js',
  'examples-copy-link.js',
  'examples-controls-store.js',
  'examples-shared.css',
  'plausible-snippet.html',
  'scripts/check-variable-manifest.mjs',
];

/**
 * Files that must never reach a consumer's node_modules (`kmwc doctor` checks
 * the `npm pack` file list). AI-assistant guidance (CLAUDE.md / .claude/)
 * slips in whenever a `files` entry is a directory glob like `src/css`, so the
 * scaffold's allowlist excludes it with PACKAGE_FILES_EXCLUSIONS.
 */
export const PACKAGE_LEAK_RULES = [
  { pattern: /(^|\/)CLAUDE\.md$/i, label: 'CLAUDE.md (AI-assistant guidance)' },
  { pattern: /(^|\/)\.claude\//, label: '.claude/ (AI-assistant commands)' },
  { pattern: /^(test|tests|e2e)\//, label: 'test / e2e sources' },
  { pattern: /\.(spec|test)\.[cm]?[jt]sx?$/, label: '*.spec / *.test files' },
  { pattern: /^(examples-[^/]*\.html|index\.html|partials\/)/, label: 'example pages' },
  { pattern: /^(dist-examples|test-results|playwright-report)\//, label: 'build / test output' },
  { pattern: /(^|\/)(\.makefile\.env|Makefile\.local)$/, label: 'local make config' },
];

/** Negated `files` entries the scaffold adds (npm applies them after the globs). */
export const PACKAGE_FILES_EXCLUSIONS = ['!**/CLAUDE.md', '!**/.claude'];

/** The variable manifest's `$schema` (Keenmate/schemas, served by schemas.keenmate.dev). */
export const MANIFEST_SCHEMA_URL = 'https://schemas.keenmate.dev/component-variables/v1.schema.json';

/** Kinds a package inside a repo (`kmwc.packages`) can have. */
const PACKAGE_KINDS = [REGISTRY_KINDS.component, REGISTRY_KINDS.library];
const DEFAULT_DEV_PORT = 5173;

export function getDevkitPackageJson() {
  return getJsonFile(join(DEVKIT_ROOT, 'package.json'));
}

/** Strip the npm scope: `@keenmate/web-multiselect` → `web-multiselect`. */
export function getUnscopedName(packageName) {
  return String(packageName || '').replace(/^@[^/]+\//, '');
}

function getRepositoryUrl(packageJson) {
  const rawUrl = typeof packageJson.repository === 'string' ? packageJson.repository : packageJson.repository?.url;
  if (!rawUrl) return '';
  return rawUrl.replace(/^git\+/, '').replace(/\.git$/, '');
}

/**
 * Read and resolve `package.json#kmwc` for the component rooted at `root`.
 * Every field has a default, so a component only states what's specific to it.
 *
 * @param {string} [root] component root (defaults to `process.cwd()`)
 * @returns {import('./config.js').KmwcConfig}
 */
export function getKmwcConfig(root = process.cwd()) {
  const resolvedRoot = resolve(root);
  const packageJsonPath = join(resolvedRoot, 'package.json');
  if (!existsSync(packageJsonPath)) throw new Error(`kmwc: no package.json in ${resolvedRoot}`);
  return mapKmwcConfig(getJsonFile(packageJsonPath), resolvedRoot);
}

/**
 * `kmwc.packages` → [{ path, root, kind }]; without it, one package at the repo root with the
 * repo's kind (a showcase / docs / test repo checks as a component, as before).
 */
function mapPackages(packageEntries, root, repoKind) {
  if (!packageEntries) return [{ path: '.', root, kind: repoKind === REGISTRY_KINDS.library ? REGISTRY_KINDS.library : REGISTRY_KINDS.component }];
  if (!Array.isArray(packageEntries) || !packageEntries.length) throw new Error('kmwc.packages: expected a non-empty array of { path, kind }');
  return packageEntries.map((packageEntry) => {
    if (!packageEntry?.path || !PACKAGE_KINDS.includes(packageEntry.kind)) {
      throw new Error(`kmwc.packages: ${JSON.stringify(packageEntry)} needs a "path" and a "kind" (${PACKAGE_KINDS.join(' | ')})`);
    }
    return { path: packageEntry.path, root: resolve(root, packageEntry.path), kind: packageEntry.kind };
  });
}

/**
 * Map a parsed package.json to the resolved config. Besides the package.json it reads the
 * registry entry (kind, colours — `registry` replaces components.json), whether `social.png`
 * exists under `root`, and KMWC_RULEBOOK_PATH.
 */
export function mapKmwcConfig(packageJson, root = process.cwd(), { registry = getRegistry() } = {}) {
  const packageConfig = packageJson.kmwc || {};
  const id = packageConfig.id || getUnscopedName(packageJson.name) || REGISTRY_KINDS.component;
  const registryEntry = getRegistryEntry(id, registry);
  // `library: false` — the repo builds its package itself (tsc …) or ships none;
  // Vite serves and builds only the examples site.
  const library = packageConfig.library === false ? { shouldBuild: false } : packageConfig.library || {};
  const examples = packageConfig.examples || {};
  const ports = packageConfig.ports || {};
  const image = packageConfig.image || {};
  const theme = packageConfig.theme || {};
  const analytics = packageConfig.analytics || {};
  // `cssVariables: false` — no variables manifest to check (no check:vars script).
  const cssVariables = packageConfig.cssVariables === false ? { checkMode: 'off' } : packageConfig.cssVariables || {};
  const rulebook = packageConfig.rulebook || {};
  const devPort = ports.dev ?? DEFAULT_DEV_PORT;
  const kind = packageConfig.kind || registryEntry?.kind || REGISTRY_KINDS.component;
  // The registry owns each repo's colours; kmwc.theme only overrides them.
  const [registryAccentColor = '', registryAccentEndColor = ''] = registryEntry?.accent || [];

  return {
    root,
    hasPackageConfig: !!packageJson.kmwc,
    packageJson,
    id,
    packageName: packageJson.name || id,
    kind,
    version: packageJson.version || '0.1.0',
    title: packageConfig.title || mapToTitleCase(id),
    tagline: packageConfig.tagline || packageJson.description || '',
    tag: packageConfig.tag || id,
    prefix: packageConfig.prefix || '',
    repository: getRepositoryUrl(packageJson),
    homepage: packageJson.homepage || '',
    author: typeof packageJson.author === 'string' ? packageJson.author : packageJson.author?.name || 'Keenmate s.r.o.',
    license: packageJson.license || 'MIT',
    library: {
      shouldBuild: library.shouldBuild ?? true,
      entry: library.entry || 'src/index.ts',
      globalName: library.globalName || mapToPascalCase(id),
      fileName: library.fileName || id,
      formats: library.formats || ['es', 'umd'],
      // Vite 6+ names lib CSS after the package; keep the historical `style.css`
      // so consumers importing `dist/style.css` don't break on the Vite 7 move.
      cssFileName: library.cssFileName || 'style',
      shouldEmitTypes: library.shouldEmitTypes ?? true,
      typesPluginConfig: library.typesPluginConfig || {},
      shouldEmitSourcemap: library.shouldEmitSourcemap ?? false,
      external: library.external || [],
    },
    ports: {
      dev: devPort,
      preview: devPort + PREVIEW_PORT_OFFSET,
      image: ports.image ?? devPort + IMAGE_PORT_OFFSET,
    },
    theme: {
      accentColor: theme.accentColor || registryAccentColor,
      accentEndColor: theme.accentEndColor || registryAccentEndColor,
    },
    examples: {
      outDir: examples.outDir || 'dist-examples',
      canonicalOrigin: examples.canonicalOrigin || '',
      socialImage: examples.socialImage || (existsSync(join(root, SOCIAL_IMAGE_FILE)) ? SOCIAL_IMAGE_FILE : ''),
      staticPaths: examples.staticPaths || [],
      excludedPages: examples.excludedPages || [],
      storagePrefix: examples.storagePrefix || id,
      isSpotlightEnabled: examples.isSpotlightEnabled ?? true,
    },
    analytics: {
      plausibleSiteId: analytics.plausibleSiteId || '',
      plausibleHostUrl: analytics.plausibleHostUrl || 'https://stats.keenmate.services',
    },
    image: {
      name: image.name || `registry.keenmate.dev/${id}-examples:prod`,
      container: image.container || `${id}-examples`,
      runner: image.runner || 'podman',
      nodeImage: image.nodeImage || '24-alpine',
      packageJsonPaths: image.packageJsonPaths || ['package.json'],
      installCommand: image.installCommand || 'npm install --no-audit --no-fund',
    },
    cssVariables: {
      manifest: cssVariables.manifest || 'component-variables.manifest.json',
      sources: cssVariables.sources || ['src/css'],
      internalVariables: cssVariables.internalVariables || [],
      checkMode: cssVariables.checkMode || 'declared',
      isEnabled: cssVariables.checkMode !== 'off',
    },
    rulebook: {
      path:
        process.env.KMWC_RULEBOOK_PATH ||
        (rulebook.path ? resolve(root, rulebook.path) : getRulebookPath(root) ?? DEFAULT_RULEBOOK_PATH),
      skippedChecks: rulebook.skippedChecks || [],
    },
    sync: {
      skippedFiles: packageConfig.sync?.skippedFiles || [],
    },
    packages: mapPackages(packageConfig.packages, root, kind),
  };
}

/** The dist/ file name of one library format: `es` → `<fileName>.js`, `umd` → `<fileName>.umd.js`. The build and doctor share it. */
export function getLibraryOutputFileName(library, format) {
  return `${library.fileName}.${format === 'es' ? 'js' : `${format}.js`}`;
}

/** Build-time constants every component's source may reference (`__VERSION__` …). */
export function generateBuildDefines(config) {
  return {
    __VERSION__: JSON.stringify(config.version),
    __PACKAGE_NAME__: JSON.stringify(config.packageName),
    __AUTHOR__: JSON.stringify(config.author),
    __LICENSE__: JSON.stringify(config.license),
    __REPOSITORY__: JSON.stringify(config.repository),
    __HOMEPAGE__: JSON.stringify(config.homepage),
  };
}
