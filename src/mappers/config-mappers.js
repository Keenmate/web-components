/**
 * Mappers: `package.json#kmwc` (+ what the providers found: the registry entry, the rulebook,
 * the repo's files) → the resolved config every preset and command reads. Pure — the config
 * manager (managers/config-manager.js) gathers the inputs.
 *
 * Every component describes itself ONCE, in the `kmwc` section of its package.json, so ports,
 * titles, accent colours, analytics ids and image names can't drift between vite.config.ts, the
 * Makefile, the Dockerfile and the example pages. Plain JSON (not a JS config file) on purpose:
 * the CLI, templates and the README generator read it without a TS loader, and the registry
 * generator can read sibling repos without executing their code.
 */
import { resolve } from 'node:path';
import { DEFAULT_DEV_PORT, DEFAULT_LICENSE, IMAGE_PORT_OFFSET, KEENMATE_AUTHOR, PREVIEW_PORT_OFFSET, REGISTRY_KINDS, SOCIAL_IMAGE_FILE } from '../constants.js';
import { mapToTitleCase, mapToPascalCase } from '../helpers/text.js';

/** Kinds a package inside a repo (`kmwc.packages`) can have. */
const PACKAGE_KINDS = [REGISTRY_KINDS.component, REGISTRY_KINDS.library];
const DEFAULT_PLAUSIBLE_HOST_URL = 'https://stats.keenmate.services';

/** Strip the npm scope: `@keenmate/web-multiselect` → `web-multiselect`. */
export function getUnscopedName(packageName) {
  return String(packageName || '').replace(/^@[^/]+\//, '');
}

/** The component's id: `kmwc.id`, else its unscoped package name (its registry id). */
export function getComponentId(packageJson) {
  return packageJson.kmwc?.id || getUnscopedName(packageJson.name) || REGISTRY_KINDS.component;
}

function mapToRepositoryUrl(packageJson) {
  const rawUrl = typeof packageJson.repository === 'string' ? packageJson.repository : packageJson.repository?.url;
  if (!rawUrl) return '';
  return rawUrl.replace(/^git\+/, '').replace(/\.git$/, '');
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
 * A parsed package.json → the resolved config. Every field has a default, so a component only
 * states what's specific to it.
 *
 * @param {Record<string, any>} packageJson
 * @param {{ root: string, registryEntry?: Record<string, any> | null, rulebookPath: string, rulebookPathOverride?: string, hasSocialImage?: boolean }} sources
 *   what the providers found: the repo root, its registry entry (kind, colours), the rulebook found
 *   above the repo (used when kmwc.rulebook.path names none), KMWC_RULEBOOK_PATH (wins over both)
 *   and whether social.png is in the repo
 */
export function mapKmwcConfig(packageJson, { root, registryEntry = null, rulebookPath, rulebookPathOverride = '', hasSocialImage = false }) {
  const packageConfig = packageJson.kmwc || {};
  const id = getComponentId(packageJson);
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
    repository: mapToRepositoryUrl(packageJson),
    homepage: packageJson.homepage || '',
    author: typeof packageJson.author === 'string' ? packageJson.author : packageJson.author?.name || KEENMATE_AUTHOR,
    license: packageJson.license || DEFAULT_LICENSE,
    library: {
      shouldBuild: library.shouldBuild ?? true,
      entry: library.entry || 'src/index.ts',
      globalName: library.globalName || mapToPascalCase(id),
      fileName: library.fileName || id,
      formats: library.formats || ['es', 'umd'],
      // Vite 6+ names lib CSS after the package; keep the historical `style.css`
      // so consumers importing `dist/style.css` don't break on the Vite 6+ default.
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
      socialImage: examples.socialImage || (hasSocialImage ? SOCIAL_IMAGE_FILE : ''),
      staticPaths: examples.staticPaths || [],
      excludedPages: examples.excludedPages || [],
      storagePrefix: examples.storagePrefix || id,
      isSpotlightEnabled: examples.isSpotlightEnabled ?? true,
    },
    analytics: {
      plausibleSiteId: analytics.plausibleSiteId || '',
      plausibleHostUrl: analytics.plausibleHostUrl || DEFAULT_PLAUSIBLE_HOST_URL,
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
      path: rulebookPathOverride || (rulebook.path ? resolve(root, rulebook.path) : rulebookPath),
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
