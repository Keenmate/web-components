/**
 * `@keenmate/web-components-devkit/vite` — the shared Vite preset.
 *
 * A component's whole vite.config.ts becomes:
 *
 *     import { defineComponentConfig } from '@keenmate/web-components-devkit/vite';
 *     export default defineComponentConfig();
 *
 * Everything else comes from package.json#kmwc. Three modes:
 *
 *   vite                          dev server on 127.0.0.1:kmwc.ports.dev (strict — no port hopping)
 *   vite build                    library build → dist/<fileName>.js + .umd.js + style.css (+ .d.ts)
 *   vite build --mode examples    static example site → dist-examples/ (every root *.html is a page)
 *
 * The examples plugin injects the shared kit (styles, chapter nav, copy-link,
 * version badge) into every root-level page, so pages carry only their own
 * content — no per-repo copies of the helper scripts or the shared stylesheet.
 */
import { readdirSync, existsSync, cpSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getKmwcConfig } from '../managers/config-manager.js';
import { getDevkitPackageJson } from '../providers/devkit-provider.js';
import { generateBuildDefines, getLibraryOutputFileName } from '../mappers/config-mappers.js';
import { DEVKIT_ROOT } from '../devkit-root.js';
import { CSS_BUILD_TARGETS, DEV_SERVER_HOST, DEV_SERVER_ROOT_PATH, FIXTURE_PAGE_CONTRACT, NON_PAGE_HTML_FILES } from '../constants.js';
import { loadPeerModule } from '../providers/peer-modules-provider.js';
import { getComponentJsonFile, getComponentPackageJson } from '../providers/component-files-provider.js';
import { isAbsoluteUrl, mapToPathWithoutLeadingSlash, mapToPosixPath, mapToUrlWithoutTrailingSlash } from '../helpers/url.js';
import { PAGE_CONFIG_GLOBAL, PAGE_MODES } from '../examples/constants.js';
import { renderThemeBootstrapScript } from '../examples/theme-switch.js';
import { mapToManifestElements } from '../examples/builder-model.js';
import { renderPage, insertIntoHead, insertBeforeBodyEnd } from './page-composer.js';
import { loadCodeHighlighter } from './code-highlighter.js';
import { generateChapterIndex } from './chapter-index.js';

const AUTO_ENTRY_PATH = join(DEVKIT_ROOT, 'src', 'examples', 'auto.js');
const VIRTUAL_AUTO_ID = 'virtual:kmwc-examples';
// The spotlight's chapter index (chapter-index.js); spotlight.js imports it by this literal id.
const VIRTUAL_CHAPTERS_ID = 'virtual:kmwc-chapters';
const RESOLVED_CHAPTERS_ID = '\0' + VIRTUAL_CHAPTERS_ID;
// The builder's view of the repo's Custom Elements Manifest (package.json#customElements); builder.js imports it.
const VIRTUAL_MANIFEST_ID = 'virtual:kmwc-manifest';
const RESOLVED_MANIFEST_ID = '\0' + VIRTUAL_MANIFEST_ID;
const DEFAULT_MANIFEST_FILE = 'custom-elements.json';
const KIT_STYLESHEET_PATH = mapToPosixPath(join(DEVKIT_ROOT, 'src', 'examples', 'css', 'style.css'));
// Vite's dev-server URL for a file outside the project root.
const KIT_STYLESHEET_DEV_URL = `/@fs/${mapToPathWithoutLeadingSlash(KIT_STYLESHEET_PATH)}`;
const EXAMPLES_MODE = 'examples';
/** Playwright's output folders, however a run names them — the dev server never watches them. */
const TEST_OUTPUT_GLOBS = ['**/test-results*/**', '**/playwright-report*/**', '**/blob-report*/**'];

/** The repo's manifest file, relative to its root (package.json#customElements). */
function getManifestPath(config) {
  return getComponentPackageJson(config.root).customElements || DEFAULT_MANIFEST_FILE;
}

/** Root-level HTML pages to build as the examples site. */
export function getExamplePages(config) {
  const skippedPages = new Set([...NON_PAGE_HTML_FILES, ...config.examples.excludedPages]);
  return Object.fromEntries(
    readdirSync(config.root)
      .filter((fileName) => fileName.endsWith('.html') && !skippedPages.has(fileName))
      .map((fileName) => [fileName.replace(/\.html$/, ''), resolve(config.root, fileName)])
  );
}

function getBuildTimestamp() {
  return new Date().toISOString().slice(0, 16) + 'Z';
}

const mapToScriptSafeJson = (json) => json.replace(/</g, '\\u003c');

/** Plausible snippet for the given site id (build only). */
function renderPlausibleSnippet(config) {
  const scriptUrl = `${mapToUrlWithoutTrailingSlash(config.analytics.plausibleHostUrl)}/js/${config.analytics.plausibleSiteId}.js`;
  return (
    `<!-- Privacy-friendly analytics by Plausible (injected by kmwc at build time) -->\n` +
    `<script async src="${scriptUrl}"></script>\n` +
    `<script>window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init()</script>\n`
  );
}

/**
 * The examples plugin. Usually wired by `defineComponentConfig()`; exported for
 * repos (monorepos, showcases) that assemble their own Vite config.
 *
 * @param {import('./index.js').ExamplesPluginConfig} [pluginConfig]
 */
export function createExamplesPlugin(pluginConfig = {}) {
  const config = getKmwcConfig(pluginConfig.root);
  let command = 'serve';
  let mode = 'development';
  let outDir = config.examples.outDir;
  const buildTimestamp = process.env.BUILD_TIME || getBuildTimestamp();
  const devkitPackageJson = getDevkitPackageJson();

  return {
    name: 'kmwc-examples',

    configResolved(resolvedConfig) {
      command = resolvedConfig.command;
      mode = resolvedConfig.mode;
      outDir = resolvedConfig.build.outDir;
    },

    // Which checkout this server serves — the e2e preset checks it before reusing a running server.
    configureServer(server) {
      server.middlewares.use(DEV_SERVER_ROOT_PATH, (request, response) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ root: config.root }));
      });
    },

    resolveId(moduleId) {
      if (moduleId === VIRTUAL_AUTO_ID) return AUTO_ENTRY_PATH;
      if (moduleId === VIRTUAL_CHAPTERS_ID) return RESOLVED_CHAPTERS_ID;
      if (moduleId === VIRTUAL_MANIFEST_ID) return RESOLVED_MANIFEST_ID;
      return null;
    },

    load(moduleId) {
      if (moduleId === RESOLVED_MANIFEST_ID) {
        // No manifest (not analyzed yet): no elements — the builder says so when a page uses it.
        const manifestPath = getManifestPath(config);
        this.addWatchFile?.(resolve(config.root, manifestPath));
        return `export default ${JSON.stringify(mapToManifestElements(getComponentJsonFile(config.root, manifestPath)))};`;
      }
      if (moduleId !== RESOLVED_CHAPTERS_ID) return null;
      if (!config.examples.isSpotlightEnabled) return 'export default [];';
      const { chapters, failedPages } = generateChapterIndex(config, getExamplePages(config));
      for (const { pageHref, message } of failedPages) this.warn(`kmwc: ${pageHref} left out of the chapter search — it doesn't compose: ${message}`);
      return `export default ${JSON.stringify(chapters)};`;
    },

    // A partial isn't a module, so Vite doesn't know which pages use it —
    // reload the page on any non-root HTML change (partials/…).
    handleHotUpdate({ file, server }) {
      const relativePath = mapToPosixPath(file).replace(mapToPosixPath(config.root) + '/', '');
      // A new manifest (npm run analyze): the builder pages read it again.
      if (relativePath === mapToPosixPath(getManifestPath(config))) {
        const manifestModule = server.moduleGraph.getModuleById(RESOLVED_MANIFEST_ID);
        if (manifestModule) server.moduleGraph.invalidateModule(manifestModule);
        server.ws.send({ type: 'full-reload' });
        return [];
      }
      // Any page or partial may change a heading — rebuild the chapter index on its next import.
      if (relativePath.endsWith('.html')) {
        const chaptersModule = server.moduleGraph.getModuleById(RESOLVED_CHAPTERS_ID);
        if (chaptersModule) server.moduleGraph.invalidateModule(chaptersModule);
      }
      if (relativePath.endsWith('.html') && relativePath.includes('/') && !relativePath.startsWith(mapToPathWithoutLeadingSlash(FIXTURE_PAGE_CONTRACT.pagesPath))) {
        server.ws.send({ type: 'full-reload' });
        return [];
      }
      return undefined;
    },

    transformIndexHtml: {
      // `pre`: run before Vite processes the HTML, so the injected module script
      // is bundled exactly like an authored one (dev and build alike).
      order: 'pre',
      async handler(html, context) {
        // Only root-level pages are example pages — test fixtures under test/
        // (Playwright) stay bare. A page can opt out with <html data-kmwc="off">.
        if (context.path.split('/').filter(Boolean).length > 1) return html;
        if (/<html[^>]*\sdata-kmwc=["']?off/i.test(html)) return html;

        // Includes, demos, highlighted code and — for fragment pages — the shared
        // layout (page-composer.js). Full documents keep their own head and body.
        const highlightCode = await loadCodeHighlighter();
        html = renderPage(html, { config, pagePath: context.path, highlightCode });

        const isBuild = command === 'build';
        const pageConfig = {
          id: config.id,
          title: config.title,
          tagline: config.tagline,
          version: config.version,
          packageName: config.packageName,
          buildTimestamp: isBuild ? buildTimestamp : null,
          mode: isBuild ? PAGE_MODES.build : PAGE_MODES.dev,
          canonicalOrigin: config.examples.canonicalOrigin,
          storagePrefix: config.examples.storagePrefix,
          isSpotlightEnabled: config.examples.isSpotlightEnabled,
          repository: config.repository,
          homepage: config.homepage,
          devkitVersion: devkitPackageJson.version,
          devkitHomepage: devkitPackageJson.homepage,
        };

        let headHtml =
          `<script>${renderThemeBootstrapScript()}</script>\n` +
          `<script>window.${PAGE_CONFIG_GLOBAL}=${mapToScriptSafeJson(JSON.stringify(pageConfig))};</script>\n`;
        const accentDeclarations = [
          config.theme.accentColor && `--kmwc-accent-color:${config.theme.accentColor}`,
          config.theme.accentEndColor && `--kmwc-accent-end-color:${config.theme.accentEndColor}`,
        ].filter(Boolean);
        if (accentDeclarations.length) headHtml += `<style>:root{${accentDeclarations.join(';')}}</style>\n`;

        const shouldInjectAnalytics = pluginConfig.shouldInjectAnalytics ?? isBuild;
        if (shouldInjectAnalytics && config.analytics.plausibleSiteId) headHtml = renderPlausibleSnippet(config) + headHtml;

        // The kit stylesheet must block first paint, or every reload flashes an
        // unstyled page (FOUC). Dev: a real <link> in <head> — a CSS import in a
        // module script only applies once the script has run. Build: a CSS
        // import, which Vite extracts into a hashed <link> in <head>.
        if (!isBuild) headHtml += `<link rel="stylesheet" href="${KIT_STYLESHEET_DEV_URL}">\n`;
        const kitImports = isBuild ? `import '${KIT_STYLESHEET_PATH}'; import '${VIRTUAL_AUTO_ID}';` : `import '${VIRTUAL_AUTO_ID}';`;
        const bodyHtml = `<script type="module">${kitImports}</script>\n`;

        return insertBeforeBodyEnd(insertIntoHead(html, headHtml), bodyHtml);
      },
    },

    // Runtime-fetched assets (demo JSON, docs) and the link-preview image aren't in
    // the module graph — copy them verbatim next to the built pages.
    closeBundle() {
      if (command !== 'build' || mode !== EXAMPLES_MODE) return;
      const socialImagePath = config.examples.socialImage && !isAbsoluteUrl(config.examples.socialImage) ? mapToPathWithoutLeadingSlash(config.examples.socialImage) : '';
      const staticPaths = [...config.examples.staticPaths, ...(socialImagePath && !config.examples.staticPaths.includes(socialImagePath) ? [socialImagePath] : [])];
      for (const staticPath of staticPaths) {
        const sourcePath = resolve(config.root, staticPath);
        if (!existsSync(sourcePath)) {
          this.warn?.(`kmwc: examples.staticPaths entry "${staticPath}" does not exist — skipped`);
          continue;
        }
        cpSync(sourcePath, resolve(config.root, outDir, staticPath), { recursive: true });
      }
    },
  };
}

/**
 * The full preset. `presetConfig.overrides` is deep-merged last; for values
 * that depend on the Vite env, use `getOverridesCallback(env, config)`. A repo
 * keeps its genuinely-specific bits — extra plugins, aliases, optimizeDeps —
 * without forking the base.
 *
 * @param {import('./index.js').VitePresetConfig} [presetConfig]
 */
export function defineComponentConfig(presetConfig = {}) {
  return async (env) => {
    const config = getKmwcConfig(presetConfig.root);
    // The component's own vite — the one running this config (see loadPeerModule).
    const { mergeConfig, searchForWorkspaceRoot } = await loadPeerModule(config.root, 'vite');
    const library = { ...config.library, ...(presetConfig.library === false ? { shouldBuild: false } : presetConfig.library || {}) };
    const isExamplesMode = env.mode === EXAMPLES_MODE;
    const isLibraryBuild = env.command === 'build' && !isExamplesMode;
    if (isLibraryBuild && !library.shouldBuild) {
      // The library build empties dist/ — it would wipe a package the repo builds itself.
      throw new Error(
        `${config.id}: kmwc.library is false — plain \`vite build\` has nothing to build. ` +
          'Build the package with its own script (npm run build), the examples site with `vite build --mode examples`.'
      );
    }

    const plugins = [createExamplesPlugin({ root: config.root }), ...(presetConfig.plugins || [])];

    if (isLibraryBuild && library.shouldEmitTypes) {
      // The devkit's own dependency, not a peer: a bare import is right here (its `typescript`
      // peer resolves from the component, like vite).
      const { default: createTypesPlugin } = await import('vite-plugin-dts');
      plugins.push(createTypesPlugin({ rollupTypes: true, ...library.typesPluginConfig }));
    }

    const baseConfig = {
      root: config.root,
      appType: 'mpa',
      // Relative asset URLs in the examples build, so the site works from any
      // sub-path (or a plain file preview), not just a domain root.
      ...(isExamplesMode && env.command === 'build' ? { base: './' } : {}),
      define: generateBuildDefines(config),
      plugins,
      server: {
        host: DEV_SERVER_HOST,
        port: config.ports.dev,
        strictPort: true,
        // Playwright output under any name (a run's --output, the HTML / blob report) and the build
        // outputs (the e2e run builds the examples site while this server runs): a file another
        // process holds (a video.webm, a social.png being copied) makes the watcher throw EBUSY on
        // Windows and the server exit.
        watch: { ignored: [...TEST_OUTPUT_GLOBS, `**/${config.examples.outDir}/**`, '**/dist/**'] },
        fs: {
          // The devkit may be a sibling checkout (file: link) — let the dev
          // server read its example-kit files.
          allow: [searchForWorkspaceRoot(config.root), DEVKIT_ROOT],
        },
      },
      preview: {
        host: DEV_SERVER_HOST,
        port: config.ports.preview,
        strictPort: true,
      },
      build: isExamplesMode
        ? {
            outDir: config.examples.outDir,
            emptyOutDir: true,
            cssTarget: CSS_BUILD_TARGETS,
            rollupOptions: { input: getExamplePages(config) },
          }
        : {
            cssTarget: CSS_BUILD_TARGETS,
            sourcemap: library.shouldEmitSourcemap,
            lib: {
              entry: resolve(config.root, library.entry),
              name: library.globalName,
              formats: library.formats,
              cssFileName: library.cssFileName,
              fileName: (format) => getLibraryOutputFileName(library, format),
            },
            rollupOptions: {
              external: library.external,
            },
          },
    };

    let mergedConfig = presetConfig.overrides ? mergeConfig(baseConfig, presetConfig.overrides) : baseConfig;
    if (presetConfig.getOverridesCallback) {
      mergedConfig = mergeConfig(mergedConfig, await presetConfig.getOverridesCallback(env, config));
    }
    return mergedConfig;
  };
}
