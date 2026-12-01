/**
 * kmwc doctor — check a component repo against the Keenmate standard.
 *
 * Two halves:
 *   1. Devkit checks — drift prevention: every check is something a past
 *      session did locally that the devkit now owns (a forked helper script, a
 *      hand-edited Dockerfile, a port picked at random…).
 *   2. Rulebook checks — runs the BlissFramework `guidelines/web-components/
 *      *.checks.sh` suites and reports their FAILs (cli/checks/rulebook-suites.js).
 *      `--no-rulebook` skips them on purpose.
 *
 * This module is the manager: it reads the repo once into a check context, runs
 * the steps in cli/checks/ in order and prints what they found. Errors fail
 * (exit 1); warnings don't.
 */
import { basename } from 'node:path';
import { getKmwcConfig } from '../../managers/config-manager.js';
import { REGISTRY_KINDS } from '../../constants.js';
import { getRegistry, getRegistryEntry } from '../../providers/registry-provider.js';
import { getFileTextOrNull } from '../../helpers/file-system.js';
import { getExamplePages } from '../../vite/index.js';
import { createFindings, FINDING_LEVELS } from '../checks/findings.js';
import { checkPackageConfig, checkDependencies, checkPresetConfigs, checkLegacyFiles, checkGeneratedFiles, checkRegistryEntry } from '../checks/repo-setup.js';
import { checkPageCss, getPageStylesheets } from '../checks/page-css.js';
import { checkPageCode } from '../checks/page-code.js';
import { checkPorts } from '../checks/ports.js';
import { checkLibraryOutput } from '../checks/library-output.js';
import { checkWorkspacePackages } from '../checks/workspace.js';
import { checkLoaderClasses } from '../checks/core-loader.js';
import { checkVariableManifest } from '../checks/variable-manifest.js';
import { checkAnalytics } from '../checks/analytics.js';
import { checkPackageContents } from '../checks/package-contents.js';
import { checkRulebook } from '../checks/rulebook-suites.js';
import { VALIDATION_NOTES_FILE } from '../checks/validation-notes.js';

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

const LEVEL_ICONS = { [FINDING_LEVELS.pass]: '✓', [FINDING_LEVELS.warning]: '⚠', [FINDING_LEVELS.error]: '✗' };

/**
 * What every step reads, read once: the config, the registry and this repo's entry, the
 * example pages (the ones the examples build builds) and the page stylesheets (examples-local.css and the ones they link).
 */
function createCheckContext(config, { registry, shouldCheckPackage, shouldCheckRegistry, shouldRunRulebook }) {
  const pages = Object.values(getExamplePages(config)).map((pagePath) => ({ file: basename(pagePath), text: getFileTextOrNull(pagePath) ?? '' }));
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

function renderFinding(result) {
  return `${LEVEL_ICONS[result.level]} [${result.checkName}] ${result.message}${result.fixHint ? `\n    → ${result.fixHint}` : ''}`;
}

/** `registry` is for tests (fixture repos); the CLI always uses components.json. */
export async function run(args, { registry } = {}) {
  const config = getKmwcConfig(args.root);
  const results = checkComponent(config, { shouldRunRulebook: !args['no-rulebook'], shouldCheckPackage: !args['no-pack'], shouldCheckRegistry: !args.offline, registry });
  const getCount = (level) => results.filter((result) => result.level === level).length;
  const errorCount = getCount(FINDING_LEVELS.error);
  const warningCount = getCount(FINDING_LEVELS.warning);

  if (args.json) {
    console.log(JSON.stringify({ id: config.id, errorCount, warningCount, results }, null, 2));
    return errorCount ? 1 : 0;
  }

  console.log(`kmwc doctor — ${config.packageName}${config.kind === REGISTRY_KINDS.component ? '' : ` [${config.kind}]`} (${config.root})\n`);
  for (const result of results) {
    if (result.level !== FINDING_LEVELS.pass || args.verbose) console.log(renderFinding(result));
  }
  const acceptedCount = results.filter((result) => result.isAcceptedDeviation).length;
  if (acceptedCount && !args.verbose) console.log(`ℹ ${acceptedCount} rulebook failure(s) accepted in ${VALIDATION_NOTES_FILE} (--verbose lists them)`);
  console.log(`\n${errorCount ? '✗' : '✓'} ${errorCount} error(s), ${warningCount} warning(s)${args.verbose ? '' : ' (--verbose lists passing checks)'}`);
  return errorCount ? 1 : 0;
}
