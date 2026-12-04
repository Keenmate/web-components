/**
 * The repo's setup on the devkit: package.json#kmwc, the dependencies, the
 * presets in vite / playwright configs, no local copies of devkit-owned files,
 * generated files in sync and a registry entry that agrees with kmwc. Each
 * check is something a past session did locally that the devkit now owns.
 */
import { join, relative } from 'node:path';
import { getDevkitPackageJson } from '../../../../providers/devkit-provider.js';
import { mapToPosixPath } from '../../../../helpers/url.js';
import { CORE_PACKAGE_NAME, DEFAULT_DEV_PORT, DEVKIT_PACKAGE_NAME, LEGACY_FILES, PLAYWRIGHT_CONFIG_FILES, REGISTRY_KINDS, VITE_CONFIG_FILES } from '../../../../constants.js';
import { getPortsForBlock } from '../../../../providers/registry-provider.js';
import { fetchNpmDistTags } from '../../../../providers/npm-provider.js';
import { compareVersions, isInsideSettledRange, parseVersion } from '../../../../helpers/version-helpers.js';
import { isFragment } from '../../../../vite/page-composer.js';
import { CLAUDE_BLOCK_START, getScriptsPlan, getSyncPlan, SYNC_ITEM_KINDS } from '../../sync/sync-manager.js';
import { parseLegacyGlobalName } from './library-output.js';
import { getWorkspaceRoots } from './workspace.js';
import { CHECK_NAMES } from './findings.js';
import { getComponentFileText, getComponentPackageJson, getFirstComponentFile, hasComponentFile } from '../../../../providers/component-files-provider.js';

/**
 * Test and build tools whose versions the devkit settles (rulebook C-TE-15): a repo that declares
 * one stays inside the devkit's peerDependencies range. vite is required; the others only checked
 * where declared.
 */
const SETTLED_TOOL_PACKAGES = ['vite', 'vitest', 'happy-dom', 'jsdom', '@playwright/test'];
/** Page references to the helper files the kit replaced. */
const LEGACY_PAGE_REFERENCES = LEGACY_FILES.filter((fileName) => /^examples-/.test(fileName));
const VITE_PRESET_PATTERN = /defineComponentConfig|createExamplesPlugin/;
const PLAYWRIGHT_PRESET_PATTERN = /definePlaywrightConfig/;
const BOILERPLATE_HEADER_PATTERN = /class="back-link"/;

/** Every package.json doctor reads tool versions from: the repo root and each workspace package. */
function getVersionedPackages(config) {
  const workspacePackages = getWorkspaceRoots(config).map((workspaceRoot) => ({
    label: `${mapToPosixPath(relative(config.root, workspaceRoot))}: `,
    packageJson: getComponentPackageJson(workspaceRoot),
  }));
  return [{ label: '', packageJson: config.packageJson }, ...workspacePackages];
}

/** Doctor step: the kmwc section, and what link previews of the example site need. */
export function checkPackageConfig({ config }, { addPass, addWarning, addError }) {
  if (!config.hasPackageConfig) {
    addError(CHECK_NAMES.config, 'package.json has no "kmwc" section', 'add { "kmwc": { "title", "prefix", "ports", … } } — see the devkit docs/usage.md');
    return;
  }
  addPass(CHECK_NAMES.config, 'package.json#kmwc present');
  const packageConfig = config.packageJson.kmwc;
  if (!packageConfig.title) addWarning(CHECK_NAMES.config, 'kmwc.title not set (falls back to a title-cased id)', 'set kmwc.title');
  if (!config.prefix && config.kind !== REGISTRY_KINDS.library) addWarning(CHECK_NAMES.config, 'kmwc.prefix not set — rulebook suites run without a CSS prefix', 'set kmwc.prefix to the prefix reserved in base-variables.md');
  if (!packageConfig.ports?.dev) addWarning(CHECK_NAMES.config, `kmwc.ports.dev not set (falls back to ${DEFAULT_DEV_PORT})`, 'take the port from the devkit components.json');

  // Link previews (the layout's Open Graph / Twitter tags): a pasted link shows a card only with
  // an absolute URL and a description.
  const missingPreviewParts = [
    !config.examples.canonicalOrigin && 'URL (kmwc.examples.canonicalOrigin)',
    !config.tagline && 'description (kmwc.tagline or package.json description)',
    !config.examples.socialImage && 'image (run `kmwc social-image`, commit social.png)',
  ].filter(Boolean);
  if (missingPreviewParts.length) addWarning(CHECK_NAMES.config, `link previews of the example site have no ${missingPreviewParts.join(' and no ')}`, 'devkit docs/examples.md "Link previews"');
  else addPass(CHECK_NAMES.config, 'link previews: title, description, URL, image');
}

/**
 * Doctor step: the devkit as a dependency (the newest published one, unless offline), and the test / build tools and Node inside the ranges
 * the devkit settles in its own package.json (rulebook C-TE-15).
 */
export function checkDependencies({ config, shouldCheckRegistry }, findings) {
  const { addPass, addError } = findings;
  const dependencies = { ...config.packageJson.dependencies, ...config.packageJson.devDependencies };
  const devkitRange = dependencies[DEVKIT_PACKAGE_NAME];
  if (!devkitRange) addError(CHECK_NAMES.dependencies, `${DEVKIT_PACKAGE_NAME} is not a devDependency`, `npm i -D ${DEVKIT_PACKAGE_NAME}`);
  else if (shouldCheckRegistry) checkIsNewestPublished(DEVKIT_PACKAGE_NAME, devkitRange, `npm i -D ${DEVKIT_PACKAGE_NAME}@<version>, then npx kmwc sync`, findings);
  else addPass(CHECK_NAMES.dependencies, `${DEVKIT_PACKAGE_NAME} ${devkitRange}`);

  // The range consumers install against: peerDependencies when core is a peer, else dependencies.
  const { peerDependencies, dependencies: runtimeDependencies, devDependencies } = config.packageJson;
  const coreRange = peerDependencies?.[CORE_PACKAGE_NAME] ?? runtimeDependencies?.[CORE_PACKAGE_NAME] ?? devDependencies?.[CORE_PACKAGE_NAME];
  if (coreRange && shouldCheckRegistry) checkIsNewestPublished(CORE_PACKAGE_NAME, coreRange, `raise the ${CORE_PACKAGE_NAME} range to ^<version> in package.json, then npm install`, findings);
  else if (coreRange) addPass(CHECK_NAMES.dependencies, `${CORE_PACKAGE_NAME} ${coreRange}`);

  const devkitPackageJson = getDevkitPackageJson();
  const settledRanges = devkitPackageJson.peerDependencies || {};
  const versionedPackages = getVersionedPackages(config);
  const hasVite = versionedPackages.some(({ packageJson }) => ({ ...packageJson.dependencies, ...packageJson.devDependencies }).vite);
  if (!hasVite) addError(CHECK_NAMES.dependencies, 'vite is not a dependency', `npm i -D vite@${settledRanges.vite}`);

  for (const { label, packageJson } of versionedPackages) {
    const declaredRanges = { ...packageJson.dependencies, ...packageJson.devDependencies };
    for (const toolName of SETTLED_TOOL_PACKAGES) {
      const declaredRange = declaredRanges[toolName];
      if (!declaredRange || !settledRanges[toolName]) continue;
      if (isInsideSettledRange(declaredRange, settledRanges[toolName])) addPass(CHECK_NAMES.dependencies, `${label}${toolName} ${declaredRange}`);
      else addError(CHECK_NAMES.dependencies, `${label}${toolName} ${declaredRange} — the devkit settles ${settledRanges[toolName]} (rulebook C-TE-15)`, `npm i -D ${toolName}@${settledRanges[toolName]}`);
    }
  }

  const settledNodeRange = devkitPackageJson.engines?.node;
  const nodeRange = config.packageJson.engines?.node;
  if (!settledNodeRange) return;
  if (nodeRange === settledNodeRange) addPass(CHECK_NAMES.dependencies, `engines.node ${nodeRange}`);
  else addError(CHECK_NAMES.dependencies, `engines.node is ${nodeRange ? `"${nodeRange}"` : 'not set'} — the devkit's is "${settledNodeRange}" (rulebook C-TE-15)`, `set "engines": { "node": "${settledNodeRange}" }`);
}

/**
 * The newest devkit on npm across its dist-tags — only the stable ones for a repo on a stable
 * devkit → null when the package isn't there. A repo behind it misses the fixes and the
 * CLAUDE.md / Makefile its next `kmwc sync` would write.
 */
export function getNewestPublishedVersion(distTags, { isPrereleaseAllowed }) {
  const versions = Object.values(distTags || {}).filter((version) => isPrereleaseAllowed || !parseVersion(version)?.prerelease);
  return versions.sort(compareVersions).at(-1) ?? null;
}

/**
 * The published version a declared range starts below → that version, or null when the range is
 * current (or not a version: a `file:` link). A range on a stable version is only compared with
 * stable ones; on an rc, with every dist-tag — so `^1.0.0-rc26` is sent to `1.0.0` once it's out.
 */
export function getNewerPublishedVersion(declaredRange, distTags) {
  const declaredVersion = parseVersion(declaredRange);
  if (!declaredVersion) return null;
  const newestVersion = getNewestPublishedVersion(distTags, { isPrereleaseAllowed: Boolean(declaredVersion.prerelease) });
  return newestVersion && compareVersions(declaredRange, newestVersion) < 0 ? newestVersion : null;
}

/**
 * The declared range of `packageName` (the devkit, core) starts at its newest published version
 * (a `file:` link is a local checkout — always current). `fixHint` names the version as `<version>`.
 */
function checkIsNewestPublished(packageName, declaredRange, fixHint, { addPass, addWarning }) {
  if (!parseVersion(declaredRange)) {
    addPass(CHECK_NAMES.dependencies, `${packageName} ${declaredRange} (a local checkout)`);
    return;
  }
  let distTags;
  try {
    distTags = fetchNpmDistTags(packageName);
  } catch (error) {
    addWarning(CHECK_NAMES.dependencies, `${packageName} ${declaredRange} — the newest published version not checked: ${error.message}`);
    return;
  }
  const newerVersion = getNewerPublishedVersion(declaredRange, distTags);
  if (newerVersion) addWarning(CHECK_NAMES.dependencies, `${packageName} ${declaredRange} — ${newerVersion} is published`, fixHint.replace('<version>', newerVersion));
  else addPass(CHECK_NAMES.dependencies, `${packageName} ${declaredRange} (the newest published)`);
}

/** Doctor step: vite.config and playwright.config use the presets (ports, global name and pages can't drift). */
export function checkPresetConfigs({ config }, { addPass, addWarning, addError }) {
  const viteConfigFile = getFirstComponentFile(config.root, VITE_CONFIG_FILES);
  if (!viteConfigFile) {
    addError(CHECK_NAMES.vite, 'no vite.config.*', 'create one: export default defineComponentConfig()');
  } else {
    const viteConfigText = getComponentFileText(config.root, viteConfigFile);
    if (VITE_PRESET_PATTERN.test(viteConfigText)) {
      addPass(CHECK_NAMES.vite, `${viteConfigFile} uses the devkit preset`);
    } else {
      addError(CHECK_NAMES.vite, `${viteConfigFile} doesn't use the devkit preset`, "import { defineComponentConfig } from '@keenmate/web-components-devkit/vite'");
      // Before the switch: the preset derives the UMD global from kmwc — a silent rename breaks script-tag users.
      const legacyGlobalName = parseLegacyGlobalName(viteConfigText);
      if (legacyGlobalName && config.library.shouldBuild && legacyGlobalName !== config.library.globalName) {
        addError(CHECK_NAMES.vite, `the UMD global is "${legacyGlobalName}" today; the preset would make it "${config.library.globalName}"`, `set kmwc.library.globalName to "${legacyGlobalName}"`);
      }
    }
  }

  const playwrightConfigFile = getFirstComponentFile(config.root, PLAYWRIGHT_CONFIG_FILES);
  if (playwrightConfigFile && !PLAYWRIGHT_PRESET_PATTERN.test(getComponentFileText(config.root, playwrightConfigFile))) {
    addWarning(
      CHECK_NAMES.playwright,
      `${playwrightConfigFile} doesn't use the devkit preset (port may drift from kmwc.ports.dev)`,
      "import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright'"
    );
  }
}

/** Doctor step: no local copies of devkit-owned files, no page still loading them, no page repeating the layout. */
export function checkLegacyFiles({ config, pages }, { addPass, addWarning, addError }) {
  const legacyFiles = LEGACY_FILES.filter((fileName) => hasComponentFile(config.root, fileName));
  for (const legacyFile of legacyFiles) addError(CHECK_NAMES.legacy, `${legacyFile} is a local copy of a devkit-owned file`, 'delete it — the devkit provides it');
  if (!legacyFiles.length) addPass(CHECK_NAMES.legacy, 'no local copies of devkit-owned files');

  let legacyPageCount = 0;
  for (const { file, text } of pages) {
    const legacyReferences = LEGACY_PAGE_REFERENCES.filter((reference) => text.includes(reference));
    if (!legacyReferences.length) continue;
    legacyPageCount++;
    addError(
      CHECK_NAMES.pages,
      `${file} still references ${legacyReferences.join(', ')}`,
      'remove the <link>/<script> tags (the plugin injects the kit); controls → attachControlsPersistence from the devkit'
    );
  }
  if (pages.length && !legacyPageCount) addPass(CHECK_NAMES.pages, `${pages.length} page(s), none reference legacy helpers`);

  // Pages still carrying their own <head> + header chrome — the copy-paste that fragment pages (shared layout) remove.
  const boilerplatePageFiles = pages.filter(({ text }) => !isFragment(text) && BOILERPLATE_HEADER_PATTERN.test(text)).map(({ file }) => file);
  if (boilerplatePageFiles.length) {
    addWarning(
      CHECK_NAMES.pages,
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
      addPass(CHECK_NAMES.sync, `${planItem.path} in sync`);
      continue;
    }
    const state = planItem.currentText == null ? 'missing' : 'out of sync (edited locally or template changed)';
    if (planItem.kind === SYNC_ITEM_KINDS.generated) addError(CHECK_NAMES.sync, `${planItem.path} ${state}`, 'npx kmwc sync (repo-specific make targets → Makefile.local)');
    else if (planItem.kind === SYNC_ITEM_KINDS.claude) {
      // A CLAUDE.md that has the block only drifted; one without it misses the devkit's rules.
      (planItem.currentText?.includes(CLAUDE_BLOCK_START) ? addWarning : addError)(CHECK_NAMES.sync, `CLAUDE.md devkit block ${state}`, 'npx kmwc sync');
    } else addWarning(CHECK_NAMES.sync, `${planItem.path} ${state}`, 'npx kmwc sync');
  }
  const { missingScripts, differingScripts } = getScriptsPlan(config);
  if (Object.keys(missingScripts).length) addWarning(CHECK_NAMES.scripts, `missing standard scripts: ${Object.keys(missingScripts).join(', ')}`, 'npx kmwc sync');
  for (const [scriptName, difference] of Object.entries(differingScripts)) {
    addWarning(
      CHECK_NAMES.scripts,
      `"${scriptName}" is "${difference.currentCommand}", standard is "${difference.standardCommand}"${difference.reason ? ` (${difference.reason})` : ''}`,
      'set it in package.json — kmwc sync never rewrites an existing script'
    );
  }
}

/** Doctor step: the registry entry exists and agrees with kmwc — port block, colours, prefix. */
export function checkRegistryEntry({ config, registryEntry }, { addPass, addWarning, addError }) {
  if (!registryEntry) {
    addWarning(CHECK_NAMES.registry, `"${config.id}" is not in the devkit components.json`, 'add an entry (README catalogue + port allocation)');
    return;
  }
  if (registryEntry.port) {
    const registryPorts = getPortsForBlock(registryEntry.port);
    const mismatchedPortNames = ['dev', 'image'].filter((portName) => registryPorts[portName] !== config.ports[portName]);
    if (mismatchedPortNames.length) {
      addError(
        CHECK_NAMES.registry,
        mismatchedPortNames.map((portName) => `ports.${portName} ${config.ports[portName]} ≠ registry ${registryPorts[portName]}`).join('; '),
        `set package.json#kmwc.ports to { "dev": ${registryPorts.dev}, "image": ${registryPorts.image} } (components.json port block ${registryEntry.port})`
      );
    } else addPass(CHECK_NAMES.registry, `ports match the registry (dev ${config.ports.dev}, image ${config.ports.image})`);
  }
  // The registry owns each repo's colours (example-site accent + preview card).
  const themeOverride = config.packageJson.kmwc?.theme;
  if (registryEntry.accent && themeOverride && (themeOverride.accentColor || themeOverride.accentEndColor)) {
    addWarning(CHECK_NAMES.registry, `kmwc.theme overrides the registry colours ${registryEntry.accent.join(' → ')}`, 'remove kmwc.theme from package.json (components.json `accent` owns them), then run `kmwc social-image`');
  } else if (!registryEntry.accent && registryEntry.kind === REGISTRY_KINDS.component) {
    addWarning(CHECK_NAMES.registry, `"${config.id}" has no colours in the devkit components.json`, 'add an `accent` pair to its entry (one per repo, never shared)');
  }
  if (registryEntry.prefix && config.prefix && registryEntry.prefix !== config.prefix) {
    addError(CHECK_NAMES.registry, `kmwc.prefix "${config.prefix}" ≠ registry prefix "${registryEntry.prefix}"`, 'use the reserved prefix');
  }
}
