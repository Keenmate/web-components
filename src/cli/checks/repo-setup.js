/**
 * The repo's setup on the devkit: package.json#kmwc, the dependencies, the
 * presets in vite / playwright configs, no local copies of devkit-owned files,
 * generated files in sync and a registry entry that agrees with kmwc. Each
 * check is something a past session did locally that the devkit now owns.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVKIT_PACKAGE_NAME, LEGACY_FILES, PLAYWRIGHT_CONFIG_FILES, REGISTRY_KINDS, VITE_CONFIG_FILES } from '../../constants.js';
import { getPortsForBlock } from '../../registry.js';
import { getFirstExistingFile } from '../../helpers/file-system.js';
import { isFragment } from '../../vite/page-composer.js';
import { CLAUDE_BLOCK_START, getScriptsPlan, getSyncPlan } from '../sync-plan.js';
import { parseLegacyGlobalName } from './library-output.js';

const REQUIRED_VITE_MAJOR_VERSION = 7;
/** Page references to the helper files the kit replaced. */
const LEGACY_PAGE_REFERENCES = LEGACY_FILES.filter((fileName) => /^examples-/.test(fileName));
const VITE_PRESET_PATTERN = /defineComponentConfig|createExamplesPlugin/;
const PLAYWRIGHT_PRESET_PATTERN = /definePlaywrightConfig/;
const BOILERPLATE_HEADER_PATTERN = /class="back-link"/;

/** `^7.3.0` → 7; null without a version. */
function getMajorVersion(versionRange) {
  const match = String(versionRange || '').match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

/** Doctor step: the kmwc section, and what link previews of the example site need. */
export function checkPackageConfig({ config }, { addPass, addWarning, addError }) {
  if (!config.hasPackageConfig) {
    addError('config', 'package.json has no "kmwc" section', 'add { "kmwc": { "title", "prefix", "ports", … } } — see the devkit docs/usage.md');
    return;
  }
  addPass('config', 'package.json#kmwc present');
  const packageConfig = config.packageJson.kmwc;
  if (!packageConfig.title) addWarning('config', 'kmwc.title not set (falls back to a title-cased id)', 'set kmwc.title');
  if (!config.prefix && config.kind !== REGISTRY_KINDS.library) addWarning('config', 'kmwc.prefix not set — rulebook suites run without a CSS prefix', 'set kmwc.prefix to the prefix reserved in base-variables.md');
  if (!packageConfig.ports?.dev) addWarning('config', 'kmwc.ports.dev not set (falls back to 5173)', 'take the port from the devkit components.json');

  // Link previews (the layout's Open Graph / Twitter tags): a pasted link shows a card only with
  // an absolute URL and a description.
  const missingPreviewParts = [
    !config.examples.canonicalOrigin && 'URL (kmwc.examples.canonicalOrigin)',
    !config.tagline && 'description (kmwc.tagline or package.json description)',
    !config.examples.socialImage && 'image (run `kmwc social-image`, commit social.png)',
  ].filter(Boolean);
  if (missingPreviewParts.length) addWarning('config', `link previews of the example site have no ${missingPreviewParts.join(' and no ')}`, 'devkit docs/examples.md "Link previews"');
  else addPass('config', 'link previews: title, description, URL, image');
}

/** Doctor step: the devkit and Vite 7 as dependencies. */
export function checkDependencies({ config }, { addPass, addError }) {
  const dependencies = { ...config.packageJson.dependencies, ...config.packageJson.devDependencies };
  if (!dependencies[DEVKIT_PACKAGE_NAME]) addError('deps', `${DEVKIT_PACKAGE_NAME} is not a devDependency`, `npm i -D ${DEVKIT_PACKAGE_NAME}`);
  else addPass('deps', `${DEVKIT_PACKAGE_NAME} ${dependencies[DEVKIT_PACKAGE_NAME]}`);
  const viteMajorVersion = getMajorVersion(dependencies.vite);
  const viteFixHint = `npm i -D vite@^${REQUIRED_VITE_MAJOR_VERSION}`;
  if (viteMajorVersion == null) addError('deps', 'vite is not a dependency', viteFixHint);
  else if (viteMajorVersion < REQUIRED_VITE_MAJOR_VERSION) addError('deps', `vite ${dependencies.vite} — the standard is ^${REQUIRED_VITE_MAJOR_VERSION}`, viteFixHint);
  else addPass('deps', `vite ${dependencies.vite}`);
}

/** Doctor step: vite.config and playwright.config use the presets (ports, global name and pages can't drift). */
export function checkPresetConfigs({ config }, { addPass, addWarning, addError }) {
  const viteConfigFile = getFirstExistingFile(config.root, VITE_CONFIG_FILES);
  if (!viteConfigFile) {
    addError('vite', 'no vite.config.*', 'create one: export default defineComponentConfig()');
  } else {
    const viteConfigText = readFileSync(join(config.root, viteConfigFile), 'utf8');
    if (VITE_PRESET_PATTERN.test(viteConfigText)) {
      addPass('vite', `${viteConfigFile} uses the devkit preset`);
    } else {
      addError('vite', `${viteConfigFile} doesn't use the devkit preset`, "import { defineComponentConfig } from '@keenmate/web-components-devkit/vite'");
      // Before the switch: the preset derives the UMD global from kmwc — a silent rename breaks script-tag users.
      const legacyGlobalName = parseLegacyGlobalName(viteConfigText);
      if (legacyGlobalName && config.library.shouldBuild && legacyGlobalName !== config.library.globalName) {
        addError('vite', `the UMD global is "${legacyGlobalName}" today; the preset would make it "${config.library.globalName}"`, `set kmwc.library.globalName to "${legacyGlobalName}"`);
      }
    }
  }

  const playwrightConfigFile = getFirstExistingFile(config.root, PLAYWRIGHT_CONFIG_FILES);
  if (playwrightConfigFile && !PLAYWRIGHT_PRESET_PATTERN.test(readFileSync(join(config.root, playwrightConfigFile), 'utf8'))) {
    addWarning(
      'playwright',
      `${playwrightConfigFile} doesn't use the devkit preset (port may drift from kmwc.ports.dev)`,
      "import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright'"
    );
  }
}

/** Doctor step: no local copies of devkit-owned files, no page still loading them, no page repeating the layout. */
export function checkLegacyFiles({ config, pages }, { addPass, addWarning, addError }) {
  const legacyFiles = LEGACY_FILES.filter((fileName) => existsSync(join(config.root, fileName)));
  for (const legacyFile of legacyFiles) addError('legacy', `${legacyFile} is a local copy of a devkit-owned file`, 'delete it — the devkit provides it');
  if (!legacyFiles.length) addPass('legacy', 'no local copies of devkit-owned files');

  let legacyPageCount = 0;
  for (const { file, text } of pages) {
    const legacyReferences = LEGACY_PAGE_REFERENCES.filter((reference) => text.includes(reference));
    if (!legacyReferences.length) continue;
    legacyPageCount++;
    addError(
      'pages',
      `${file} still references ${legacyReferences.join(', ')}`,
      'remove the <link>/<script> tags (the plugin injects the kit); controls → attachControlsPersistence from the devkit'
    );
  }
  if (pages.length && !legacyPageCount) addPass('pages', `${pages.length} page(s), none reference legacy helpers`);

  // Pages still carrying their own <head> + header chrome — the copy-paste that fragment pages (shared layout) remove.
  const boilerplatePageFiles = pages.filter(({ text }) => !isFragment(text) && BOILERPLATE_HEADER_PATTERN.test(text)).map(({ file }) => file);
  if (boilerplatePageFiles.length) {
    addWarning(
      'pages',
      `${boilerplatePageFiles.length} page(s) repeat the head/header boilerplate: ${boilerplatePageFiles.join(', ')}`,
      'make them fragment pages — <meta name="kmwc:title">, no <html>/<head>/<header> (devkit docs/examples.md "Fragment pages")'
    );
  }
}

/** Doctor step: the files `kmwc sync` writes match what it would write now; the standard scripts exist. */
export function checkGeneratedFiles({ config }, { addPass, addWarning, addError }) {
  if (!config.hasPackageConfig) return;
  for (const planItem of getSyncPlan(config)) {
    if (!planItem.isChanged) {
      addPass('sync', `${planItem.path} in sync`);
      continue;
    }
    const state = planItem.currentText == null ? 'missing' : 'out of sync (edited locally or template changed)';
    if (planItem.kind === 'generated') addError('sync', `${planItem.path} ${state}`, 'npx kmwc sync (repo-specific make targets → Makefile.local)');
    else if (planItem.kind === 'claude') {
      // A CLAUDE.md that has the block only drifted; one without it misses the devkit's rules.
      (planItem.currentText?.includes(CLAUDE_BLOCK_START) ? addWarning : addError)('sync', `CLAUDE.md devkit block ${state}`, 'npx kmwc sync');
    } else addWarning('sync', `${planItem.path} ${state}`, 'npx kmwc sync');
  }
  const { missingScripts, differingScripts } = getScriptsPlan(config);
  if (Object.keys(missingScripts).length) addWarning('scripts', `missing standard scripts: ${Object.keys(missingScripts).join(', ')}`, 'npx kmwc sync');
  for (const [scriptName, difference] of Object.entries(differingScripts)) {
    addWarning('scripts', `"${scriptName}" is "${difference.currentCommand}", standard is "${difference.standardCommand}"`);
  }
}

/** Doctor step: the registry entry exists and agrees with kmwc — port block, colours, prefix. */
export function checkRegistryEntry({ config, registryEntry }, { addPass, addWarning, addError }) {
  if (!registryEntry) {
    addWarning('registry', `"${config.id}" is not in the devkit components.json`, 'add an entry (README catalogue + port allocation)');
    return;
  }
  if (registryEntry.port) {
    const registryPorts = getPortsForBlock(registryEntry.port);
    const mismatchedPortNames = ['dev', 'image'].filter((portName) => registryPorts[portName] !== config.ports[portName]);
    if (mismatchedPortNames.length) {
      addError(
        'registry',
        mismatchedPortNames.map((portName) => `ports.${portName} ${config.ports[portName]} ≠ registry ${registryPorts[portName]}`).join('; '),
        `set package.json#kmwc.ports to { "dev": ${registryPorts.dev}, "image": ${registryPorts.image} } (components.json port block ${registryEntry.port})`
      );
    } else addPass('registry', `ports match the registry (dev ${config.ports.dev}, image ${config.ports.image})`);
  }
  // The registry owns each repo's colours (example-site accent + preview card).
  const themeOverride = config.packageJson.kmwc?.theme;
  if (registryEntry.accent && themeOverride && (themeOverride.accentColor || themeOverride.accentEndColor)) {
    addWarning('registry', `kmwc.theme overrides the registry colours ${registryEntry.accent.join(' → ')}`, 'remove kmwc.theme from package.json (components.json `accent` owns them), then run `kmwc social-image`');
  } else if (!registryEntry.accent && registryEntry.kind === REGISTRY_KINDS.component) {
    addWarning('registry', `"${config.id}" has no colours in the devkit components.json`, 'add an `accent` pair to its entry (one per repo, never shared)');
  }
  if (registryEntry.prefix && config.prefix && registryEntry.prefix !== config.prefix) {
    addError('registry', `kmwc.prefix "${config.prefix}" ≠ registry prefix "${registryEntry.prefix}"`, 'use the reserved prefix');
  }
}
