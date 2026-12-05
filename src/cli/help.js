/**
 * kmwc's help, rendered from command-definitions.js: the global help (commands by group), one
 * command's help, the `--llm` reference, and the "did you mean" for a mistyped command or flag.
 * The commands and flags in the `--llm` reference are generated; only CONCEPTS is written by hand.
 */
import { COMMAND_GROUPS, COMMANDS, GLOBAL_FLAGS } from './command-definitions.js';

const TOOL_NAME = 'kmwc';
const COMMAND_COLUMN_WIDTH = 28;
const FLAG_COLUMN_WIDTH = 22;
/** A command or flag this many edits away from a typo is suggested (a third letter off is a different word). */
const MAX_SUGGESTION_DISTANCE = 1;

/** Exit codes every command keeps (pure-admin-cli has no 2: kmwc separates "you typed it wrong" from "it failed"). */
export const EXIT_CODES = { success: 0, failure: 1, usage: 2 };

const renderArgument = ({ name, isRequired }) => (isRequired ? `<${name}>` : `[${name}]`);
const renderFlag = ({ flag, alias, value }) => [alias, flag].filter(Boolean).join(', ') + (value ? ` ${value}` : '');
const renderSignature = (commandName) => [commandName, ...(COMMANDS[commandName].args || []).map(renderArgument)].join(' ');
const renderFlagLines = (flags) => flags.map((definition) => `  ${renderFlag(definition).padEnd(FLAG_COLUMN_WIDTH)} ${definition.description}`);

/** `kmwc` with no command, `kmwc --help`: every command by group, then the global flags. */
export function renderGlobalHelp(version) {
  const lines = [`${TOOL_NAME} v${version} — Keenmate web-components devkit`, 'Use --llm for the full reference (LLM / AI assistants).', '', `Usage: ${TOOL_NAME} <command> [options]`];
  for (const [group, groupTitle] of Object.entries(COMMAND_GROUPS)) {
    lines.push('', `${groupTitle}:`);
    for (const [commandName, command] of Object.entries(COMMANDS).filter(([, command]) => command.group === group)) {
      lines.push(`  ${renderSignature(commandName).padEnd(COMMAND_COLUMN_WIDTH)} ${command.description}`);
    }
  }
  lines.push('', 'Global flags:', ...renderFlagLines(GLOBAL_FLAGS), '', `${TOOL_NAME} <command> --help shows a command's flags.`);
  return lines.join('\n');
}

/** `kmwc <command> --help`: usage, arguments, flags, examples, the global flags. */
export function renderCommandHelp(commandName) {
  const { description, args = [], flags = [], examples = [] } = COMMANDS[commandName];
  const lines = [`Usage: ${TOOL_NAME} ${renderSignature(commandName)}${flags.length ? ' [flags]' : ''}`, '', description];
  if (args.length) lines.push('', 'Arguments:', ...args.map((arg) => `  ${renderArgument(arg).padEnd(FLAG_COLUMN_WIDTH)} ${arg.description}`));
  if (flags.length) lines.push('', 'Flags:', ...renderFlagLines(flags));
  if (examples.length) lines.push('', 'Examples:', ...examples.map((example) => `  ${example}`));
  lines.push('', 'Global flags:', ...renderFlagLines(GLOBAL_FLAGS));
  return lines.join('\n');
}

/** `kmwc --llm`: the whole CLI in one plain-text document — concepts, then every command and flag. */
export function renderLlmReference(version) {
  const commandSections = Object.entries(COMMANDS).map(([commandName, { description, args = [], flags = [], examples = [] }]) =>
    [
      `${TOOL_NAME} ${renderSignature(commandName)}`,
      `  ${description}`,
      ...args.map((arg) => `  ${renderArgument(arg)} — ${arg.description}`),
      ...flags.map((definition) => `  ${renderFlag(definition)} — ${definition.description}`),
      ...examples.map((example) => `  e.g. ${example}`),
    ].join('\n')
  );
  const globalFlagLines = GLOBAL_FLAGS.map((definition) => `  ${renderFlag(definition)} — ${definition.description}`);
  return `${TOOL_NAME} v${version} — CLI of @keenmate/web-components-devkit
https://github.com/keenmate/web-components | npm: @keenmate/web-components-devkit

The devkit is the shared dev / example-site / build tooling of the Keenmate web components: the Vite
and Playwright presets, the example-page kit, generated files and the standard check. kmwc acts on
one component repo (the current directory, or --root <dir>); nothing it does ships in a component.

CONCEPTS

package.json#kmwc:
  Every per-component setting lives here, all optional (defaults come from the package): title,
  tagline, tag, prefix (the reserved CSS prefix), kind, library (the library build; false = none),
  ports { dev, image }, examples { canonicalOrigin, socialImage, staticPaths, excludedPages, outDir },
  analytics { plausibleSiteId }, image { name, runner }, cssVariables (the variables manifest check;
  false = none), rulebook { path, skippedChecks }, sync { skippedFiles }, packages (npm workspaces).

The registry (components.json in the devkit):
  Every repo's id, kind (component / library / showcase / docs / test), CSS prefix, accent colours
  and port block. A block is 100 ports: dev = the block, preview = +1, image = +10. Components take
  12100–14900, libraries 15000–, showcases / docs 16000–, tests 17000–, in registry order.

The rulebook:
  BlissFramework's guidelines/web-components: topic triads (.md / .decisions.md / .checks.md) and
  runnable *.checks.sh suites. Found at kmwc.rulebook.path, else the nearest BlissFramework checkout
  above the repo. A failure that is a real architectural decision goes into VALIDATION-NOTES.md
  under a "## C-XX-N — …" heading; doctor then reports it as accepted.

Generated files:
  Dockerfile, nginx.conf, Makefile, .dockerignore, .github/workflows/release.yml (a repo that
  publishes: a pushed vX.Y.Z tag → a GitHub Release from release-notes/<version>.md), the CLAUDE.md
  devkit block and .gitignore entries start with a "GENERATED by kmwc sync" header: change
  package.json#kmwc and run sync, or fix the template in the devkit. Repo-specific make targets go
  in Makefile.local.

What doctor checks:
  package.json#kmwc and the dependencies (the devkit and core ranges against npm, the tool versions
  the devkit settles), the presets in vite / playwright configs, no local copies of devkit-owned
  files, the example pages' CSS and code, generated files in sync, the registry entry and ports, the
  library output and workspace packages, the loader class core draws, the variables manifest,
  analytics, the npm pack file list, and every rulebook suite that applies to the repo's kind.

Environment:
  KMWC_RULEBOOK_PATH — the rulebook folder (wins over kmwc.rulebook.path)
  KMWC_BASH — the bash that runs the rulebook suites (Git for Windows' bash.exe on Windows)
  KMWC_REGISTRY_PATH — another components.json (tests, a registry being drafted)
  KMWC_DEBUG — print the stack of an error

COMMANDS

${commandSections.join('\n\n')}

Global flags:
${globalFlagLines.join('\n')}

Exit codes: ${EXIT_CODES.success} success; ${EXIT_CODES.failure} a check failed or the command failed (the error is printed once to
stderr); ${EXIT_CODES.usage} usage error — an unknown command or option, a missing value. An unknown option is never ignored.`;
}

/** Levenshtein distance — for short names only. */
function getEditDistance(source, target) {
  let previousRow = Array.from({ length: target.length + 1 }, (_, index) => index);
  for (let sourceIndex = 1; sourceIndex <= source.length; sourceIndex++) {
    const row = [sourceIndex];
    for (let targetIndex = 1; targetIndex <= target.length; targetIndex++) {
      const substitutionCost = source[sourceIndex - 1] === target[targetIndex - 1] ? 0 : 1;
      row.push(Math.min(previousRow[targetIndex] + 1, row[targetIndex - 1] + 1, previousRow[targetIndex - 1] + substitutionCost));
    }
    previousRow = row;
  }
  return previousRow[target.length];
}

/** The one known name a typo is close to → that name, or null (none, or several equally close). */
function getSuggestedName(typedName, knownNames) {
  const closeNames = knownNames.filter((name) => getEditDistance(typedName, name) <= MAX_SUGGESTION_DISTANCE);
  return closeNames.length === 1 ? closeNames[0] : null;
}

/** The command a mistyped one means (`docter` → `doctor`), or null. Never run, only named. */
export function getSuggestedCommand(typedName) {
  return getSuggestedName(typedName, Object.keys(COMMANDS));
}

/** The flag of `commandName` a mistyped one means (`--ofline` → `--offline`), or null. */
export function getSuggestedFlag(commandName, typedFlag) {
  const knownFlags = [...(COMMANDS[commandName].flags || []), ...GLOBAL_FLAGS].map(({ flag }) => flag);
  return getSuggestedName(typedFlag, knownFlags);
}
