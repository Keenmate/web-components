/**
 * Manager: doctor's checks. Reads the repo once into a check context, runs the steps in checks/
 * in report order and returns what they found. Each step is a check of one area; a finding
 * carries its message and fix hint (a finding is data, like a validation result).
 *
 * Two halves:
 *   1. Devkit checks — drift prevention: every check is something a past session did locally
 *      that the devkit now owns (a forked helper script, a hand-edited Dockerfile, a port picked
 *      at random…).
 *   2. Rulebook checks — the BlissFramework `guidelines/web-components/*.checks.sh` suites and
 *      their FAILs (checks/rulebook-suites.js).
 */
import { basename, dirname } from 'node:path';
import { getComponentFileText } from '../../../providers/component-files-provider.js';
import { getRegistry, getRegistryEntry } from '../../../providers/registry-provider.js';
import { getExamplePages } from '../../../vite/index.js';
import { createFindings } from './checks/findings.js';
import { checkPackageConfig, checkDependencies, checkPresetConfigs, checkLegacyFiles, checkGeneratedFiles, checkRegistryEntry } from './checks/repo-setup.js';
import { checkPageCss, getPageStylesheets } from './checks/page-css.js';
import { checkPageCode } from './checks/page-code.js';
import { checkPorts } from './checks/ports.js';
import { checkLibraryOutput } from './checks/library-output.js';
import { checkWorkspacePackages } from './checks/workspace.js';
import { checkLoaderClasses } from './checks/core-loader.js';
import { checkVariableManifest } from './checks/variable-manifest.js';
import { checkAnalytics } from './checks/analytics.js';
import { checkPackageContents } from './checks/package-contents.js';
import { checkRulebook } from './checks/rulebook-suites.js';

/** The steps in report order; each reads the context and adds findings. */
const DOCTOR_STEPS = [
  checkPackageConfig,
  checkDependencies,
  checkPresetConfigs,
  checkLegacyFiles,
  checkPageCss,
  checkPageCode,
  checkGeneratedFiles,
  checkRegistryEntry,
  checkPorts,
  checkLibraryOutput,
  checkWorkspacePackages,
  checkLoaderClasses,
  checkVariableManifest,
  checkAnalytics,
  checkPackageContents,
  checkRulebook,
];

/**
 * What every step reads, read once: the config, the registry and this repo's entry, the
 * example pages (the ones the examples build builds) and the page stylesheets (examples-local.css and the ones they link).
 */
function createCheckContext(config, { registry, shouldCheckPackage, shouldCheckRegistry, shouldRunRulebook }) {
  const pages = Object.values(getExamplePages(config)).map((pagePath) => ({ file: basename(pagePath), text: getComponentFileText(dirname(pagePath), basename(pagePath)) ?? '' }));
  return {
    config,
    registry,
    registryEntry: getRegistryEntry(config.id, registry),
    pages,
    pageStylesheets: getPageStylesheets(config.root, pages),
    shouldCheckPackage,
    shouldCheckRegistry,
    shouldRunRulebook,
  };
}

/**
 * Run every check; returns [{ level: 'pass'|'warning'|'error', checkName, message, fixHint?, isAcceptedDeviation? }].
 * `doctorConfig.registry` replaces components.json (tests use a registry of fixture repos).
 */
export function checkComponent(config, doctorConfig = {}) {
  const context = createCheckContext(config, {
    registry: doctorConfig.registry || getRegistry(),
    shouldCheckPackage: doctorConfig.shouldCheckPackage !== false,
    shouldCheckRegistry: doctorConfig.shouldCheckRegistry !== false,
    shouldRunRulebook: doctorConfig.shouldRunRulebook !== false,
  });
  const findings = createFindings();
  for (const step of DOCTOR_STEPS) step(context, findings);
  return findings.results;
}
