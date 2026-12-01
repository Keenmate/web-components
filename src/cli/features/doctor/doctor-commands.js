/**
 * kmwc doctor — check a component repo against the Keenmate standard.
 *
 * The checks — devkit and rulebook — are the doctor manager's; `--no-rulebook` skips the rulebook
 * suites, `--no-pack` the package contents, `--offline` the npm lookup.
 *
 * This module is the I/O: it asks the doctor manager for the findings and prints them
 * (or `--json`). Errors fail (exit 1); warnings don't.
 */
import { getKmwcConfig } from '../../../managers/config-manager.js';
import { REGISTRY_KINDS } from '../../../constants.js';
import { FINDING_LEVELS } from './checks/findings.js';
import { checkComponent } from './doctor-manager.js';
import { VALIDATION_NOTES_FILE } from './checks/validation-notes.js';

const LEVEL_ICONS = { [FINDING_LEVELS.pass]: '✓', [FINDING_LEVELS.warning]: '⚠', [FINDING_LEVELS.error]: '✗' };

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
