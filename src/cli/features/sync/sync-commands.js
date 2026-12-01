/**
 * kmwc sync — bring devkit-owned files in line with package.json#kmwc.
 * Generated files are overwritten wholesale; CLAUDE.md only inside its managed
 * block; .gitignore and package.json scripts only gain what's missing (an
 * existing script is never rewritten — doctor reports the differences).
 */
import { getKmwcConfig } from '../../../managers/config-manager.js';
import { syncComponentFiles } from './sync-manager.js';

/** The sync result as lines — what `kmwc sync` and `kmwc new` print. */
export function renderSyncResult({ changedItems, missingScripts, differingScripts }, { isCheckOnly = false } = {}) {
  const missingScriptNames = Object.keys(missingScripts);
  const lines = changedItems.map((planItem) => `${isCheckOnly ? '✗ would' : '✓'} ${planItem.currentText == null ? 'create' : 'update'} ${planItem.path}`);
  if (missingScriptNames.length) lines.push(`${isCheckOnly ? '✗ would add' : '✓ added'} scripts: ${missingScriptNames.join(', ')}`);
  for (const [scriptName, difference] of Object.entries(differingScripts)) {
    lines.push(`⚠ script "${scriptName}" is "${difference.currentCommand}" — standard is "${difference.standardCommand}"${difference.reason ? `: ${difference.reason}` : ''} (left as is)`);
  }
  if (!changedItems.length && !missingScriptNames.length) lines.push('✓ everything in sync');
  return lines;
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  const isCheckOnly = !!args.check;
  if (!config.hasPackageConfig) {
    console.error('kmwc sync: package.json has no "kmwc" section — add one first (see the devkit docs/usage.md).');
    return 1;
  }
  const syncResult = syncComponentFiles(config, { isCheckOnly });
  for (const line of renderSyncResult(syncResult, { isCheckOnly })) console.log(line);
  const isOutOfSync = syncResult.changedItems.length > 0 || Object.keys(syncResult.missingScripts).length > 0;
  return isCheckOnly && isOutOfSync ? 1 : 0;
}
