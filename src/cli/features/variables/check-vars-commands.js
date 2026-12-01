/**
 * kmwc check-vars — validate component-variables.manifest.json against the CSS
 * (the contract: features/doctor/checks/variable-manifest.js). Replaces the three diverged
 * per-repo copies of scripts/check-variable-manifest.mjs.
 *
 * Undocumented component variables are a warning unless --strict; everything else errors.
 */
import { getKmwcConfig } from '../../../managers/config-manager.js';
import { CHECK_MODES, getManifestVerdict } from '../doctor/checks/variable-manifest.js';

/** A titled list of variable names. */
function renderSection(title, names) {
  return `${title} (${names.length}):\n` + names.map((name) => `  --${name}`).join('\n');
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  const isStrict = !!args.strict;
  const { verdict, prefix, skippedReason } = getManifestVerdict(config);
  if (skippedReason) {
    console.log(`kmwc check-vars: ${skippedReason} — nothing to check.`);
    return 0;
  }

  const presenceWord = config.cssVariables.checkMode === CHECK_MODES.consumed ? 'consumed via var()' : 'declared or read';
  const errors = [];
  const warnings = [];
  if (verdict.missingBaseVariables.length) errors.push(renderSection('--base-* consumed in CSS but MISSING from manifest.baseVariables', verdict.missingBaseVariables));
  if (verdict.unusedBaseVariables.length) errors.push(renderSection('--base-* in manifest.baseVariables but NOT consumed in CSS (dead)', verdict.unusedBaseVariables));
  if (verdict.unusedComponentVariables.length) {
    errors.push(renderSection(`--${prefix}-* in manifest.componentVariables but NOT ${presenceWord} in CSS (dead)`, verdict.unusedComponentVariables));
  }
  if (verdict.undocumentedComponentVariables.length) {
    const section = renderSection(`--${prefix}-* ${presenceWord} in CSS but MISSING from manifest.componentVariables`, verdict.undocumentedComponentVariables);
    if (isStrict) errors.push(section);
    else warnings.push(section + '\n  (warning — --strict enforces; list true internals in kmwc.cssVariables.internalVariables)');
  }

  if (warnings.length) console.warn('\n⚠ variable-manifest warnings:\n\n' + warnings.join('\n\n') + '\n');
  if (errors.length) {
    console.error('\n✗ variable manifest out of sync with CSS:\n\n' + errors.join('\n\n'));
    console.error(`\nEdit ${config.cssVariables.manifest} (source of truth for IDE autocomplete + theme-designer), then rebuild.\n`);
    return 1;
  }
  console.log(
    `✓ variable manifest in sync — ${verdict.counts.base} base, ${verdict.counts.component} component vars` +
      (warnings.length ? ` (${verdict.undocumentedComponentVariables.length} undocumented --${prefix}-* — see warning)` : '') +
      '.'
  );
  return 0;
}
