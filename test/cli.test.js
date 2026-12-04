// The CLI commands' pure parts: argument parsing, help, check-vars, check-release, new, check-pages, social-image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { renderSocialCardHtml } from '../src/cli/features/release/social-image-commands.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { checkManifestVariables } from '../src/cli/features/doctor/checks/variable-manifest.js';
import { checkVersionForTag } from '../src/cli/features/release/check-release-commands.js';
import { checkPrefix, generatePrefix, getReservedPrefixes } from '../src/cli/features/components/components-manager.js';
import { getRulebookPrefix } from '../src/providers/rulebook-provider.js';
import { parseArgs } from '../src/cli/args.js';
import { COMMAND_GROUPS, COMMANDS, GLOBAL_FLAGS, getFlagSpec } from '../src/cli/command-definitions.js';
import { getSuggestedCommand, getSuggestedFlag, renderCommandHelp, renderGlobalHelp, renderLlmReference } from '../src/cli/help.js';
import { getDevkitPackageJson } from '../src/providers/devkit-provider.js';
import { parseWidths, getPageProblems, DEFAULT_WIDTHS } from '../src/cli/features/pages/check-pages-commands.js';
import { getPageRules } from '../src/cli/features/pages/pages-manager.js';
import { getSelectorSubject } from '../src/helpers/css.js';
import { createPackageJson, withTemporaryDirectory } from './fixtures.js';

test('check-vars: declared-or-read vs consumed modes, input variables, internals, comments ignored', () => {
  const cssText = `
    /* --ms-ghost: 1px; var(--base-ghost) */
    :host { --ms-gap: 4px; --ms-internal-width: 0; color: var(--base-text-color, red); --_km-menu-bg: var(--ms-menu-bg); }
    .x { padding: var(--ms-pad, 2px); }`;
  const manifest = {
    baseVariables: [{ name: 'base-text-color' }, { name: 'base-dead' }, { name: 'base-dropdown-bg', readBy: '@keenmate/web-components-core' }],
    componentVariables: [{ name: 'ms-gap' }, { name: 'ms-gone' }, { name: 'ms-menu-bg', input: true }],
  };
  // Default: declared OR read. --ms-menu-bg is an input (read, never declared) → alive;
  // --ms-pad is read with a fallback but undocumented; --base-dropdown-bg is read by core, not this CSS.
  const declaredVerdict = checkManifestVariables({ cssText, manifest, prefix: 'ms', internalVariables: ['ms-internal-width'] });
  assert.deepEqual(declaredVerdict.unusedBaseVariables, ['base-dead']);
  assert.deepEqual(declaredVerdict.missingBaseVariables, []);
  assert.deepEqual(declaredVerdict.unusedComponentVariables, ['ms-gone']);
  assert.deepEqual(declaredVerdict.undocumentedComponentVariables, ['ms-pad']);

  const consumedVerdict = checkManifestVariables({ cssText, manifest, prefix: 'ms', checkMode: 'consumed' });
  assert.deepEqual(consumedVerdict.undocumentedComponentVariables, ['ms-pad']);
  assert.deepEqual(consumedVerdict.unusedComponentVariables, ['ms-gap', 'ms-gone']);
});

test('check-release: version must fit the dist-tag', () => {
  assert.equal(checkVersionForTag('1.2.0', 'latest'), null);
  assert.equal(checkVersionForTag('1.2.0-rc03', 'rc'), null);
  assert.match(checkVersionForTag('1.2.0-rc03', 'latest'), /pre-release/);
  assert.match(checkVersionForTag('1.2.0', 'rc'), /not an -rcN/);
  assert.match(checkVersionForTag('1.2.0-beta1', 'rc'), /not an -rcN/);
});

test('new: prefix intake — derivation, format, reservations', () => {
  assert.equal(generatePrefix('web-date-range-picker'), 'drp');
  assert.equal(generatePrefix('web-grid'), 'wg');
  assert.equal(generatePrefix('web-colorpicker'), null, 'ambiguous word count needs --prefix');

  const reservedPrefixes = getReservedPrefixes();
  for (const reservedPrefix of ['ms', 'drp', 'wtv', 'wg', 'cp', 'dz', 'kmwc']) assert.ok(reservedPrefixes.has(reservedPrefix), `${reservedPrefix} not reserved`);
  assert.match(checkPrefix('ms', reservedPrefixes), /already reserved/);
  assert.match(checkPrefix('x', reservedPrefixes), /2–4 lowercase/);
  assert.match(checkPrefix('Ab', reservedPrefixes), /2–4 lowercase/);
  assert.equal(checkPrefix('cpk', reservedPrefixes), null);

  // A prefix the rulebook reserved for a planned package is that package's own.
  withTemporaryDirectory('kmwc-prefixes-', (temporaryPath) => {
    writeFileSync(join(temporaryPath, 'base-variables.md'), '| Component | Prefix | Example |\n|---|---|---|\n| `@keenmate/web-player` | `wp` | `--wp-control-bg` |\n| `@keenmate/web-grid` | `wg` | `--wg-x` |\n');
    const registry = { components: [] };
    assert.equal(getRulebookPrefix('@keenmate/web-player', temporaryPath), 'wp');
    assert.equal(getRulebookPrefix('@keenmate/web-colorpicker', temporaryPath), null);
    assert.ok(getReservedPrefixes(registry, temporaryPath).has('wp'), 'taken for every other package');
    const ownPrefixes = getReservedPrefixes(registry, temporaryPath, { packageName: '@keenmate/web-player' });
    assert.ok(!ownPrefixes.has('wp') && ownPrefixes.has('wg'));
  });
});

test('new --minimal: the overlay only replaces scaffold files, never adds new ones', () => {
  const getRelativeFiles = (root, directory = root) =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? getRelativeFiles(root, join(directory, entry.name)) : [join(directory, entry.name).slice(root.length + 1)]
    );
  const scaffoldFiles = new Set(getRelativeFiles(join(DEVKIT_ROOT, 'templates', 'new')));
  for (const overlayFile of getRelativeFiles(join(DEVKIT_ROOT, 'templates', 'new-minimal'))) {
    assert.ok(scaffoldFiles.has(overlayFile), `templates/new-minimal/${overlayFile} has no counterpart in templates/new`);
  }
});

test('cli: argument parser', () => {
  const newFlags = { booleans: ['register'], values: ['title', 'port'] };
  assert.deepEqual(parseArgs(['web-x', '--title', 'X Y', '--register', '--port=13300'], newFlags), {
    _: ['web-x'],
    title: 'X Y',
    register: true,
    port: '13300',
  });
  // A boolean never swallows the next word; --root is global.
  assert.deepEqual(parseArgs(['--register', 'web-x', '--root', '../y'], newFlags), { _: ['web-x'], register: true, root: '../y' });
  assert.throws(() => parseArgs(['--chek'], newFlags), /unknown option "--chek"/);
  assert.throws(() => parseArgs(['-x'], newFlags), /unknown option "-x"/);
  assert.throws(() => parseArgs(['--title'], newFlags), /--title needs a value/);
  assert.throws(() => parseArgs(['--register=yes'], newFlags), /takes no value/);
});

test('cli: the definitions are what the commands read — every args.<flag> a command module reads is defined, and parsed', () => {
  // kmwc.js's routing table: command → its module.
  const kmwcText = readFileSync(join(DEVKIT_ROOT, 'src/cli/kmwc.js'), 'utf8');
  const modulePaths = Object.fromEntries([...kmwcText.matchAll(/^ {2}'?([a-z-]+)'?: \(\) => import\('\.\/(features\/[^']+)'\)/gm)].map((match) => [match[1], match[2]]));
  assert.deepEqual(Object.keys(modulePaths).sort(), Object.keys(COMMANDS).sort(), 'every defined command has a module, every module a definition');
  let readCount = 0;
  for (const [commandName, modulePath] of Object.entries(modulePaths)) {
    const moduleText = readFileSync(join(DEVKIT_ROOT, 'src/cli', modulePath), 'utf8');
    const parsedFlagNames = new Set(['_', ...GLOBAL_FLAGS.map(({ flag }) => flag.slice(2)), ...Object.values(getFlagSpec(commandName)).flat()]);
    const readFlagNames = [...moduleText.matchAll(/\bargs(?:\.([a-zA-Z_]+)|\['([^']+)'\])/g)].map((match) => match[1] ?? match[2]);
    readCount += readFlagNames.length;
    assert.deepEqual(readFlagNames.filter((flagName) => !parsedFlagNames.has(flagName)), [], `${commandName} reads flags it never parses — always undefined`);
  }
  assert.ok(readCount > 20, 'the pattern still finds the reads');

  assert.deepEqual(getFlagSpec('check-release'), { booleans: ['offline'], values: ['tag'] });
  assert.deepEqual(parseArgs(['--tag', 'rc', '--offline'], getFlagSpec('check-release')), { _: [], tag: 'rc', offline: true });
});

test("cli: help — every command in its group, every flag in its command, --llm names them all and the environment the code reads", () => {
  const { version } = getDevkitPackageJson();
  const globalHelp = renderGlobalHelp(version);
  assert.ok(globalHelp.startsWith(`kmwc v${version} — `));
  assert.match(globalHelp, /^Usage: kmwc <command> \[options\]$/m);
  const llmReference = renderLlmReference(version);
  for (const [commandName, command] of Object.entries(COMMANDS)) {
    assert.ok(Object.hasOwn(COMMAND_GROUPS, command.group), `${commandName}: unknown group ${command.group}`);
    const groupSection = globalHelp.split(`\n${COMMAND_GROUPS[command.group]}:\n`)[1].split('\n\n')[0];
    assert.match(groupSection, new RegExp(`^ {2}${commandName}\\b`, 'm'), `${commandName} under ${command.group}`);
    assert.match(llmReference, new RegExp(`^kmwc ${commandName}\\b`, 'm'), `--llm: ${commandName}`);
    const commandHelp = renderCommandHelp(commandName);
    for (const { flag } of [...(command.flags || []), ...GLOBAL_FLAGS]) {
      assert.ok(commandHelp.includes(flag), `${commandName} --help: ${flag}`);
      assert.ok(llmReference.includes(flag), `--llm: ${commandName} ${flag}`);
    }
  }
  const sourceText = readdirSync(join(DEVKIT_ROOT, 'src'), { recursive: true }).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(DEVKIT_ROOT, 'src', file), 'utf8')).join('\n');
  const environmentNames = new Set([...sourceText.matchAll(/\benv\.(KMWC_[A-Z_]+)/g)].map((match) => match[1]));
  assert.ok(environmentNames.size >= 4, [...environmentNames].join(' '));
  for (const environmentName of environmentNames) assert.ok(llmReference.includes(environmentName), `--llm: ${environmentName}`);
});

test('cli: did you mean — one edit away and unambiguous is named, anything else is not', () => {
  assert.equal(getSuggestedCommand('docter'), 'doctor');
  assert.equal(getSuggestedCommand('port'), 'ports');
  assert.equal(getSuggestedCommand('snyc'), null, 'a transposition is two edits');
  assert.equal(getSuggestedCommand('sink'), null);
  assert.equal(getSuggestedFlag('doctor', '--ofline'), '--offline');
  assert.equal(getSuggestedFlag('doctor', '--rot'), '--root', 'the global flags too');
  assert.equal(getSuggestedFlag('sync', '--offline'), null, "another command's flag is not suggested");
});

test('cli: <command> --help prints the usage and never runs the command', () => {
  withTemporaryDirectory('kmwc-help-', (temporaryRoot) => {
    writeFileSync(join(temporaryRoot, 'package.json'), JSON.stringify(createPackageJson({ ports: { dev: 14000 } })));
    const runCli = (...cliArgs) => spawnSync(process.execPath, [join(DEVKIT_ROOT, 'src/cli/kmwc.js'), ...cliArgs, '--root', temporaryRoot], { encoding: 'utf8' });
    for (const helpFlag of ['--help', '-h']) {
      const result = runCli('sync', helpFlag);
      assert.equal(result.status, 0);
      assert.match(result.stdout, /Usage: kmwc sync/);
    }
    assert.equal(existsSync(join(temporaryRoot, 'Makefile')), false, 'sync --help wrote files');
    const typoResult = runCli('sync', '--chek');
    assert.equal(typoResult.status, 2);
    assert.match(typoResult.stderr, /unknown option "--chek" — did you mean --check\?/);
    const versionResult = runCli('--version');
    assert.deepEqual([versionResult.status, versionResult.stdout.trim()], [0, `kmwc v${getDevkitPackageJson().version}`]);
    assert.match(runCli('--llm').stdout, /^COMMANDS$/m);
    assert.equal(existsSync(join(temporaryRoot, 'Makefile')), false, 'sync with an unknown option wrote files');
  });
});

test('cli: every command — an unknown option exits 2 with its usage and writes nothing; --help exits 0', () => {
  withTemporaryDirectory('kmwc-options-', (temporaryRoot) => {
    writeFileSync(join(temporaryRoot, 'package.json'), JSON.stringify(createPackageJson({ ports: { dev: 14000 } })));
    const runCli = (...cliArgs) => spawnSync(process.execPath, [join(DEVKIT_ROOT, 'src/cli/kmwc.js'), ...cliArgs, '--root', temporaryRoot], { encoding: 'utf8' });
    // Every defined command, so a new one is covered without touching this test.
    const commandNames = Object.keys(COMMANDS);
    assert.ok(commandNames.length >= 9 && commandNames.includes('new') && commandNames.includes('doctor'), commandNames.join(' '));
    for (const commandName of commandNames) {
      const typoResult = runCli(commandName, '--no-such-flag');
      assert.equal(typoResult.status, 2, commandName);
      assert.match(typoResult.stderr, new RegExp(`^kmwc ${commandName}: unknown option "--no-such-flag"`), commandName);
      assert.match(typoResult.stdout, new RegExp(`^Usage: kmwc ${commandName}\\b`), commandName);
      const helpResult = runCli(commandName, '--help');
      assert.equal(helpResult.status, 0, commandName);
      assert.match(helpResult.stdout, new RegExp(`^Usage: kmwc ${commandName}\\b`), commandName);
    }
    assert.deepEqual(readdirSync(temporaryRoot), ['package.json'], 'an unknown option or --help wrote files');
  });
});

test('check-pages: widths parse; a report turns into problems', () => {
  assert.deepEqual(parseWidths(undefined), DEFAULT_WIDTHS);
  assert.deepEqual(parseWidths('390, 320'), [390, 320]);
  assert.throws(() => parseWidths('wide'), /pixel widths/);
  const cleanReport = { width: 390, errors: [], undefinedElements: [], scrollWidth: 390, clientWidth: 390, offenders: [] };
  assert.deepEqual(getPageProblems(cleanReport), []);
  assert.deepEqual(
    getPageProblems({ ...cleanReport, errors: ['page error: boom'], undefinedElements: ['web-sample'], scrollWidth: 460, offenders: ['div#phone.ios-phone'] }),
    ['page error: boom', 'never defined: <web-sample> (left undefined on purpose? add data-kmwc-undefined)', 'page is 460px wide in a 390px viewport — widest: div#phone.ios-phone']
  );
});

test('check-pages: page rules and the element each one styles (for the shadow-root check)', () => {
  assert.equal(getSelectorSubject('.tree .badge:hover::after'), '.badge');
  assert.equal(getSelectorSubject('.wtv-node > .my-badge'), '.my-badge');
  assert.equal(getSelectorSubject('li:not(.x) .tag[data-a="b c"]'), '.tag[data-a="b c"]');
  assert.equal(getSelectorSubject('#x.y'), '#x.y');
  assert.equal(getSelectorSubject(':root'), null);
  assert.equal(getSelectorSubject('div'), null);
  assert.equal(getSelectorSubject('from'), null);
  const cleanReport = { width: 1440, errors: [], undefinedElements: [], scrollWidth: 1440, clientWidth: 1440, offenders: [] };
  assert.match(getPageProblems({ ...cleanReport, shadowOnlyRules: [{ selector: '.node-badge', host: 'web-treeview' }] })[0], /"\.node-badge" only matches inside <web-treeview>'s shadow root/);
  withTemporaryDirectory('kmwc-page-rules-', (workspaceRoot) => {
    writeFileSync(join(workspaceRoot, 'examples-a.html'), '<style>.row .badge { color: red; } :root { --x: 1; } @media (width < 600px) { .badge { gap: 0; } }</style><p>x</p>');
    writeFileSync(join(workspaceRoot, 'examples-local.css'), '.shared:hover { color: red; }');
    assert.deepEqual(getPageRules(workspaceRoot, join(workspaceRoot, 'examples-a.html')), [
      { selector: '.row .badge', subject: '.badge' },
      { selector: '.badge', subject: '.badge' },
      { selector: '.shared:hover', subject: '.shared' },
    ]);
  });
});

test('social card: a component shows its <tag>, a library its package name (it has no element)', () => {
  const renderCard = (packageJson) => renderSocialCardHtml(getKmwcConfig('/x', { packageJson: packageJson }), { logoSvg: '<svg></svg>' });
  const componentCard = renderCard({ name: '@keenmate/web-multiselect', kmwc: { title: 'Web MultiSelect', tag: 'web-multiselect' } });
  assert.match(componentCard, /&lt;web-multiselect&gt;/);
  assert.match(componentCard, /linear-gradient\([^)]*#667eea/, 'the registry accent paints the card');
  const libraryCard = renderCard({ name: '@keenmate/web-components-core', kmwc: { title: 'Web Components Core' } });
  assert.match(libraryCard, />@keenmate\/web-components-core</);
  assert.doesNotMatch(libraryCard, /&lt;web-components-core&gt;/);
});
