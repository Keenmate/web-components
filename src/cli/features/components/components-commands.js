/**
 * kmwc new <name> — scaffold a component repo in the rulebook shape.
 *
 *   kmwc new web-colorpicker --prefix cpk [--title "Web Color Picker"] [--tag web-colorpicker]
 *        [--directory ../web-colorpicker] [--port 13200] [--minimal] [--register] [--offline]
 *   kmwc new web-editor --adopt --directory /tmp/web-editor [--prefix …]
 *
 * Default: a small working sample (a toggle with `label` / `active` inputs and
 * a `change` event) to rename or replace. `--minimal`: an empty skeleton — no
 * inputs, no events, a slotted root, stub feature CSS — with the same
 * structure and the same passing rulebook checks.
 *
 * Produces Element / Logic / Side-layer sources, the canonical CSS set, a Custom Elements
 * Manifest config, README + docs/, CHANGELOG, LICENSE, `.claude/commands/publish.md`,
 * examples, fixtures + e2e specs, then the `kmwc sync` files. The port block (dev = block,
 * image = +10) is the next free one in the component range (PORT_RANGES in constants.js;
 * `--port` overrides). The intake rules are the components manager's.
 */
import { relative } from 'node:path';
import { createComponent, REGISTRATION_OUTCOMES } from './components-manager.js';
import { renderSyncResult } from '../sync/sync-commands.js';

const USAGE = 'usage: kmwc new <name> --prefix <2-4 letters> [--title "…"] [--tag …] [--directory …] [--port …] [--register] [--offline] [--adopt]';

/** What to do after the scaffold, numbered. */
function renderNextSteps(result) {
  const nextSteps = [
    // A prefix the rulebook already reserves for this package needs no reservation.
    result.isRulebookPrefix ? null : `Reserve the prefix "${result.prefix}" in BlissFramework guidelines/web-components/base-variables.md (and component-intake.md).`,
    `cd ${relative(process.cwd(), result.targetPath) || '.'} && npm install && npm approve-scripts esbuild   # Vite's bundler needs its install script (allowScripts, like every repo)`,
    'npm run build        # check:vars + CEM analyze + typecheck + vite — commit the generated custom-elements.json & co.',
    `npm run dev          # http://localhost:${result.devPort}`,
    'Give it colours: an `accent` pair in the devkit components.json (one per repo), then npx kmwc social-image — commit social.png',
    'npx kmwc doctor',
  ].filter(Boolean);
  return `\nNext:\n${nextSteps.map((step, index) => `  ${index + 1}. ${step}`).join('\n')}`;
}

export async function run(args) {
  if (!args._[0]) throw new Error(USAGE);
  const result = createComponent({
    name: args._[0],
    title: args.title,
    tagline: args.tagline,
    tag: args.tag,
    prefix: args.prefix,
    directory: args.directory,
    port: args.port,
    isMinimal: !!args.minimal,
    isAdopting: !!args.adopt,
    shouldRegister: !!args.register,
    isOffline: !!args.offline,
  });

  console.log(`✓ scaffolded ${result.componentId}${result.isMinimal ? ' (minimal)' : ''} in ${result.targetPath} (prefix ${result.prefix}, dev port ${result.devPort})`);
  if (result.devkitRange.startsWith('file:')) {
    console.log(`ℹ the devkit is linked (${result.devkitRange}): ${result.devkitVersion} isn't on npm yet — switch to "^<version>" once it is`);
  }
  for (const line of renderSyncResult(result.syncResult)) console.log(line);

  if (result.registrationOutcome === REGISTRATION_OUTCOMES.registered) {
    console.log('✓ registered in components.json — run `npm run readme` in the devkit to refresh the catalogue');
  } else if (result.registrationOutcome === REGISTRATION_OUTCOMES.adopted) {
    if (!result.hasAdoptedEntryPrefix) console.log(`\nThe registry entry has no prefix — add "prefix": "${result.prefix}" to its components.json entry.`);
  } else {
    console.log(`\nAdd it to the devkit registry (components.json), or re-run with --register:\n${JSON.stringify(result.registryEntry, null, 2)}`);
  }
  console.log(renderNextSteps(result));
  return 0;
}
