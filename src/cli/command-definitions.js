/**
 * Every kmwc command and flag, in one place: the parser takes each command's flags from here
 * (`getFlagSpec`), and help.js renders the global help, each command's help and the `--llm`
 * reference from it — so a new flag can't be parsed without being documented, or the reverse.
 *
 * Command: { description, group, args: [{ name, isRequired, description }],
 *            flags: [{ flag, value?, description }], examples: [string] }
 * A flag with a `value` (its placeholder, e.g. '<tag>') always takes one; without, it never does.
 */

/** Help groups, in the order the global help lists them. */
export const COMMAND_GROUPS = { create: 'Create', check: 'Check', maintain: 'Maintain', release: 'Release' };

export const COMMANDS = {
  new: {
    description: 'Scaffold a new component repo next to the devkit',
    group: 'create',
    args: [{ name: 'name', isRequired: true, description: 'the repo name, e.g. web-colorpicker (web- is added when missing); npm @keenmate/<name>' }],
    flags: [
      { flag: '--prefix', value: '<prefix>', description: 'CSS prefix, 2–4 lowercase letters (derived when the name allows)' },
      { flag: '--title', value: '<title>', description: 'display title (default: from the name, e.g. Web Colorpicker)' },
      { flag: '--tagline', value: '<text>', description: 'one-line description (package.json description, social card)' },
      { flag: '--tag', value: '<tag>', description: 'custom-element tag (default: the repo name)' },
      { flag: '--directory', value: '<dir>', description: 'where to scaffold (default: ../<name> next to the devkit)' },
      { flag: '--port', value: '<port>', description: 'dev port (default: the next free registry block)' },
      { flag: '--register', description: 'add the entry to the devkit registry (components.json)' },
      { flag: '--minimal', description: 'empty skeleton (no inputs / events) instead of the sample' },
      { flag: '--adopt', description: 'an already registered component: its port and prefix (migration scratch scaffold)' },
      { flag: '--offline', description: "don't ask npm (name check, core and devkit versions)" },
    ],
    examples: ['kmwc new web-colorpicker --prefix cpk --register', 'kmwc new web-grid --adopt --directory ../scratch-grid'],
  },
  doctor: {
    description: "Check this repo against the devkit standard and the rulebook's *.checks.sh suites",
    group: 'check',
    flags: [
      { flag: '--json', description: 'print the findings as JSON' },
      { flag: '--verbose', description: 'list the passing checks too' },
      { flag: '--no-rulebook', description: 'skip the rulebook suites' },
      { flag: '--no-pack', description: 'skip the npm pack file-list check' },
      { flag: '--offline', description: "don't ask npm for the newest devkit / core" },
    ],
    examples: ['kmwc doctor', 'kmwc doctor --root ../web-grid --offline'],
  },
  'check-vars': {
    description: 'Validate component-variables.manifest.json against the CSS',
    group: 'check',
    flags: [{ flag: '--strict', description: 'an undocumented component variable fails too (a warning without)' }],
  },
  'check-pages': {
    description: 'Load every example page in Chromium and report errors, undefined elements and overflow',
    group: 'check',
    flags: [
      { flag: '--url', value: '<url>', description: 'check a running site (e.g. the built one) instead of starting the dev server' },
      { flag: '--widths', value: '<list>', description: 'viewport widths, default 1440,390,320' },
    ],
    examples: ['kmwc check-pages', 'kmwc check-pages --url http://localhost:12101 --widths 1440,320'],
  },
  ports: {
    description: "Check every registry repo checked out next to the devkit keeps to its port block (devkit repo)",
    group: 'check',
  },
  sync: {
    description: 'Regenerate the devkit-owned files (Dockerfile, Makefile, CLAUDE.md block, …) from package.json#kmwc',
    group: 'maintain',
    flags: [{ flag: '--check', description: 'report drift, write nothing (exit 1 on drift)' }],
  },
  readme: {
    description: 'Regenerate the README catalogue from components.json (devkit repo)',
    group: 'maintain',
    flags: [{ flag: '--check', description: 'report drift, write nothing (exit 1 on drift)' }],
  },
  'check-release': {
    description: 'Gate a publish: latest ⇔ a release version, rc ⇔ -rcN, the version not on npm yet',
    group: 'release',
    flags: [
      { flag: '--tag', value: '<tag>', description: 'the dist-tag the publish lands on: latest (default) or rc' },
      { flag: '--offline', description: 'skip the npm lookup' },
    ],
    examples: ['kmwc check-release --tag rc'],
  },
  'social-image': {
    description: "Draw the example site's link-preview card (social.png, 1200×630) — commit it",
    group: 'release',
  },
};

/** Flags every command takes. --help / --version / --llm are answered before a command runs. */
export const GLOBAL_FLAGS = [
  { flag: '--root', value: '<dir>', description: 'act on <dir> instead of the current directory' },
  { flag: '--help', alias: '-h', description: "show the help (after a command: that command's; never runs it)" },
  { flag: '--version', alias: '-V', description: 'print the devkit version' },
  { flag: '--llm', description: 'print the full reference for LLM / AI assistants' },
];

/** The parser's view of one command's flags: `booleans` never take a value, `values` always do (names without `--`). */
export function getFlagSpec(commandName) {
  const flags = COMMANDS[commandName].flags || [];
  const getName = ({ flag }) => flag.slice(2);
  return { booleans: flags.filter((definition) => !definition.value).map(getName), values: flags.filter((definition) => definition.value).map(getName) };
}
