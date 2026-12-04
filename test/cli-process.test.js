/**
 * The kmwc binary as a process: routing, the per-command flags and the exit code that reaches the
 * shell — what `make publish` and the `check:*` scripts gate on. The npm lookups go to a stand-in
 * `npm` first on PATH, so "already published", "not on npm" (E404) and "registry unreachable" are
 * each provoked without the network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, delimiter, dirname, join, relative, resolve } from 'node:path';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { MANIFEST_SCHEMA_URL } from '../src/constants.js';
import { getDevkitPackageJson } from '../src/providers/devkit-provider.js';
import { createPackageJson, withTemporaryDirectory, writeFiles } from './fixtures.js';

const KMWC_PATH = join(DEVKIT_ROOT, 'src/cli/kmwc.js');
const PACKAGE_NAME = createPackageJson().name;
const DEVKIT_PACKAGE_JSON = getDevkitPackageJson();

// `npm view <spec> <field>`: the specs in FAKE_NPM_PUBLISHED answer their version (a
// `name@tag=version` entry answers that version for the dist-tag), anything else is E404; FAKE_NPM_UNREACHABLE=1 fails every call the way a dropped network does.
const FAKE_NPM_SCRIPT = `
const [command, packageSpec, field] = process.argv.slice(2);
if (process.env.FAKE_NPM_UNREACHABLE) {
  console.error('npm error code ENOTFOUND\\nnpm error network request to https://registry.npmjs.org failed');
  process.exit(1);
}
const publishedSpecs = (process.env.FAKE_NPM_PUBLISHED || '').split(',');
const taggedSpec = publishedSpecs.find((spec) => spec.startsWith(packageSpec + '='));
if (command === 'view' && taggedSpec) {
  console.log(taggedSpec.slice(packageSpec.length + 1));
  process.exit(0);
}
if (command === 'view' && publishedSpecs.includes(packageSpec)) {
  // A name answers its name; name@version its version.
  console.log(field === 'name' ? packageSpec : packageSpec.slice(packageSpec.lastIndexOf('@') + 1));
  process.exit(0);
}
console.error('npm error code E404\\nnpm error 404 Not Found - GET https://registry.npmjs.org/' + packageSpec);
process.exit(1);
`;

/** A bin folder whose `npm` (and `npm.cmd`, for Windows' shell) runs the stand-in. */
function writeFakeNpm(binPath) {
  writeFiles(binPath, { 'fake-npm.cjs': FAKE_NPM_SCRIPT, 'npm.cmd': '@node "%~dp0fake-npm.cjs" %*\r\n', npm: '#!/bin/sh\nexec node "$(dirname "$0")/fake-npm.cjs" "$@"\n' });
  chmodSync(join(binPath, 'npm'), 0o755);
}

/** Run kmwc on `root` with the stand-in npm first on PATH → spawnSync's result. */
function runKmwc(root, cliArgs, fakeNpmEnvironment = {}) {
  const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  const environment = { ...process.env, [pathKey]: `${join(root, '.bin')}${delimiter}${process.env[pathKey]}`, ...fakeNpmEnvironment };
  return spawnSync(process.execPath, [KMWC_PATH, ...cliArgs, '--root', root], { encoding: 'utf8', env: environment });
}

/** A repo at `version` (CHANGELOG on the same version) with the stand-in npm, in a fresh directory. */
function withRepo({ version = '1.2.0', files = {}, kmwc = {} }, callback) {
  return withTemporaryDirectory('kmwc-process-', (root) => {
    writeFiles(root, { 'package.json': { ...createPackageJson({ ports: { dev: 14000 }, ...kmwc }), version }, 'CHANGELOG.md': `# Changelog\n\n## [${version}] - 2026-12-01\n`, ...files });
    writeFakeNpm(join(root, '.bin'));
    return callback(root);
  });
}

test('kmwc: an unknown command exits 2 with the usage; no command prints it and exits 0', () => {
  withRepo({}, (root) => {
    const unknownResult = runKmwc(root, ['nope']);
    assert.equal(unknownResult.status, 2);
    assert.match(unknownResult.stderr, /kmwc: unknown command "nope"/);
    assert.match(unknownResult.stdout, /Usage: kmwc <command> \[options\]/);
    assert.equal(runKmwc(root, ['--help']).status, 0);
  });
});

test('kmwc check-release: each gate exits 1 through the process, a publishable version 0', () => {
  withRepo({ version: '1.2.0-rc1' }, (root) => {
    const result = runKmwc(root, ['check-release', '--tag', 'latest', '--offline']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /✗ 1\.2\.0-rc1 is a pre-release — publish it with `make publish-rc`/);
    assert.equal(runKmwc(root, ['check-release', '--tag', 'rc', '--offline']).status, 0);
  });
  withRepo({ version: '1.2.0' }, (root) => {
    const publishedResult = runKmwc(root, ['check-release', '--tag', 'latest'], { FAKE_NPM_PUBLISHED: `${PACKAGE_NAME}@1.2.0` });
    assert.equal(publishedResult.status, 1);
    assert.match(publishedResult.stderr, /✗ @keenmate\/web-sample@1\.2\.0 is already published — bump the version first/);

    // Only another version is on npm: npm says E404 for this one, which reads as "not published".
    const freshResult = runKmwc(root, ['check-release', '--tag', 'latest'], { FAKE_NPM_PUBLISHED: `${PACKAGE_NAME}@1.1.0` });
    assert.equal(freshResult.status, 0, freshResult.stderr);
    assert.match(freshResult.stdout, /✓ @keenmate\/web-sample@1\.2\.0 can be published under "latest"/);
    assert.doesNotMatch(freshResult.stderr, /CHANGELOG/);

    // An unreachable registry must never read as "not on npm": it fails, naming --offline.
    const unreachableResult = runKmwc(root, ['check-release', '--tag', 'latest'], { FAKE_NPM_UNREACHABLE: '1' });
    assert.equal(unreachableResult.status, 1);
    assert.match(unreachableResult.stderr, /^kmwc: `npm view @keenmate\/web-sample@1\.2\.0 version` failed \(code ENOTFOUND\).*--offline/m);
    assert.doesNotMatch(unreachableResult.stdout, /can be published/);
    assert.equal(runKmwc(root, ['check-release', '--tag', 'latest', '--offline'], { FAKE_NPM_UNREACHABLE: '1' }).status, 0);
  });
  withRepo({ version: '1.2.0', files: { 'CHANGELOG.md': '## [1.1.0] - 2026-11-01\n' } }, (root) => {
    const result = runKmwc(root, ['check-release', '--tag', 'latest', '--offline']);
    assert.equal(result.status, 0, 'a stale CHANGELOG only warns');
    assert.match(result.stderr, /⚠ CHANGELOG\.md's top entry is 1\.1\.0, not 1\.2\.0/);
  });
});

// ── kmwc new: npm decides the name check and the devkit range; --register writes a registry copy ──

const DEVKIT_SPEC = `${DEVKIT_PACKAGE_JSON.name}@${DEVKIT_PACKAGE_JSON.version}`;

/** A workspace with the stand-in npm and a copy of components.json (KMWC_REGISTRY_PATH) → callback({ root, outPath, registryPath, runNew }). */
function withNewWorkspace(callback) {
  return withRepo({}, (root) => {
    const registryPath = join(root, 'components.json');
    copyFileSync(join(DEVKIT_ROOT, 'components.json'), registryPath);
    const outPath = join(root, 'out');
    const runNew = (cliArgs, fakeNpmEnvironment = {}) => runKmwc(root, ['new', 'web-zz-fixture', '--prefix', 'zqx', '--directory', outPath, ...cliArgs], { KMWC_REGISTRY_PATH: registryPath, ...fakeNpmEnvironment });
    return callback({ root, outPath, registryPath, runNew });
  });
}

test('kmwc new --register: the flags reach package.json, the entry goes after the last component, a published devkit is ^version', { timeout: 120_000 }, () => {
  withNewWorkspace(({ outPath, registryPath, runNew }) => {
    const registryBefore = JSON.parse(readFileSync(registryPath, 'utf8'));
    const result = runNew(['--register', '--title', 'Zz Fixture', '--tagline', 'A fixture for kmwc new.', '--tag', 'web-zzq'], { FAKE_NPM_PUBLISHED: DEVKIT_SPEC });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /✓ registered in components\.json/);
    assert.doesNotMatch(result.stdout, /the devkit is linked/);

    const packageJson = JSON.parse(readFileSync(join(outPath, 'package.json'), 'utf8'));
    assert.equal(packageJson.devDependencies[DEVKIT_PACKAGE_JSON.name], `^${DEVKIT_PACKAGE_JSON.version}`);
    assert.deepEqual([packageJson.kmwc.title, packageJson.kmwc.tagline, packageJson.kmwc.tag, packageJson.description], ['Zz Fixture', 'A fixture for kmwc new.', 'web-zzq', 'A fixture for kmwc new.']);
    assert.match(readFileSync(join(outPath, 'src/web-component.ts'), 'utf8'), /customElements\.define\('web-zzq'/);
    assert.match(readFileSync(join(outPath, 'src/types.ts'), 'utf8'), /DEFAULT_LABELS/, 'the full sample has UI strings');

    // Inserted after the last component, before the first entry of the next kind; nothing else moved.
    const { components } = JSON.parse(readFileSync(registryPath, 'utf8'));
    const newIndex = components.findIndex((entry) => entry.id === 'web-zz-fixture');
    const lastComponentIndex = registryBefore.components.map((entry) => entry.kind).lastIndexOf('component');
    assert.equal(newIndex, lastComponentIndex + 1);
    assert.deepEqual(components[newIndex], { id: 'web-zz-fixture', kind: 'component', prefix: 'zqx', path: relative(DEVKIT_ROOT, outPath).replace(/\\/g, '/'), npm: '@keenmate/web-zz-fixture', repo: 'https://github.com/keenmate/web-zz-fixture', port: packageJson.kmwc.ports.dev });
    assert.equal(packageJson.kmwc.ports.dev, registryBefore.components[lastComponentIndex].port + 100, 'the next free block');
    assert.deepEqual(components.filter((entry) => entry.id !== 'web-zz-fixture'), registryBefore.components);
  });
});

test('kmwc new: a devkit not on npm is a file: link; without --register the registry is untouched; --minimal has no sample', { timeout: 120_000 }, () => {
  withNewWorkspace(({ outPath, registryPath, runNew }) => {
    const registryText = readFileSync(registryPath, 'utf8');
    const result = runNew(['--minimal']);
    assert.equal(result.status, 0, result.stderr);
    const devkitRange = JSON.parse(readFileSync(join(outPath, 'package.json'), 'utf8')).devDependencies[DEVKIT_PACKAGE_JSON.name];
    assert.match(devkitRange, /^file:/);
    assert.equal(resolve(outPath, devkitRange.slice('file:'.length)), DEVKIT_ROOT);
    assert.match(result.stdout, /ℹ the devkit is linked \(file:/);
    assert.equal(readFileSync(registryPath, 'utf8'), registryText);
    assert.match(result.stdout, /Add it to the devkit registry \(components\.json\), or re-run with --register/);
    assert.doesNotMatch(readFileSync(join(outPath, 'src/types.ts'), 'utf8'), /DEFAULT_LABELS/, '--minimal: no UI strings');
  });
});

test('kmwc new without a core checkout: core is npm `latest`, offline the fallback final — never an rc', { timeout: 120_000 }, () => {
  withNewWorkspace(({ outPath, registryPath, runNew }) => {
    const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
    registry.components.find((entry) => entry.id === 'web-components-core').path = '../no-such-core-checkout';
    writeFiles(dirname(registryPath), { [basename(registryPath)]: registry });
    const readCoreRange = () => JSON.parse(readFileSync(join(outPath, 'package.json'), 'utf8')).dependencies['@keenmate/web-components-core'];

    const onlineResult = runNew([], { FAKE_NPM_PUBLISHED: '@keenmate/web-components-core@latest=1.4.2,@keenmate/web-components-core@rc=1.5.0-rc03' });
    assert.equal(onlineResult.status, 0, onlineResult.stderr);
    assert.equal(readCoreRange(), '^1.4.2', 'the dist-tag every consumer installs, not a pre-release');

    rmSync(outPath, { recursive: true });
    const offlineResult = runNew(['--offline']);
    assert.equal(offlineResult.status, 0, offlineResult.stderr);
    assert.equal(readCoreRange(), '^1.0.0');
  });
});

test('kmwc new: a name taken on npm, an unreachable registry and --help each write nothing', () => {
  withNewWorkspace(({ outPath, registryPath, runNew }) => {
    const registryText = readFileSync(registryPath, 'utf8');
    const takenResult = runNew(['--register'], { FAKE_NPM_PUBLISHED: '@keenmate/web-zz-fixture' });
    assert.equal(takenResult.status, 1);
    assert.match(takenResult.stderr, /@keenmate\/web-zz-fixture already exists on npm/);

    const unreachableResult = runNew(['--register'], { FAKE_NPM_UNREACHABLE: '1' });
    assert.equal(unreachableResult.status, 1);
    assert.match(unreachableResult.stderr, /`npm view @keenmate\/web-zz-fixture name` failed/);

    const helpResult = runNew(['--register', '--help']);
    assert.equal(helpResult.status, 0);
    assert.match(helpResult.stdout, /Usage: kmwc new <name>/);

    assert.equal(existsSync(outPath), false, 'nothing scaffolded');
    assert.equal(readFileSync(registryPath, 'utf8'), registryText, 'nothing registered');
  });
});

test('kmwc check-vars: an undocumented variable warns (exit 0), --strict fails it (exit 1)', () => {
  const files = {
    'src/css/sample.css': '.smp { --smp-gap: 4px; --smp-hidden: 0; gap: var(--smp-gap); color: var(--base-text-color); }\n',
    'component-variables.manifest.json': { $schema: MANIFEST_SCHEMA_URL, prefix: 'smp', baseVariables: [{ name: 'base-text-color' }], componentVariables: [{ name: 'smp-gap' }] },
  };
  withRepo({ files, kmwc: { prefix: 'smp' } }, (root) => {
    const lenientResult = runKmwc(root, ['check-vars']);
    assert.equal(lenientResult.status, 0, lenientResult.stderr);
    assert.match(lenientResult.stderr, /⚠ variable-manifest warnings:[\s\S]*--smp-hidden/);
    assert.match(lenientResult.stdout, /✓ variable manifest in sync — 1 base, 1 component vars \(1 undocumented --smp-\* — see warning\)/);

    const strictResult = runKmwc(root, ['check-vars', '--strict']);
    assert.equal(strictResult.status, 1);
    assert.match(strictResult.stderr, /✗ variable manifest out of sync with CSS:[\s\S]*MISSING from manifest\.componentVariables \(1\):\n {2}--smp-hidden/);
  });
});

test('kmwc readme --check: 0 when the catalogue matches the registry, 1 when it is stale — and writes nothing', () => {
  const readmePath = join(DEVKIT_ROOT, 'README.md');
  const readmeBefore = readFileSync(readmePath, 'utf8');
  const runReadmeCheck = (environment = {}) => spawnSync(process.execPath, [KMWC_PATH, 'readme', '--check'], { cwd: DEVKIT_ROOT, encoding: 'utf8', env: { ...process.env, ...environment } });
  assert.equal(runReadmeCheck().status, 0, 'the committed README is current (npm run readme)');
  withTemporaryDirectory('kmwc-readme-', (temporaryRoot) => {
    const registry = JSON.parse(readFileSync(join(DEVKIT_ROOT, 'components.json'), 'utf8'));
    const entries = Array.isArray(registry) ? registry : registry.components;
    entries[0].docs = 'https://changed-docs.test/'; // the catalogue links it
    const registryPath = join(temporaryRoot, 'components.json');
    writeFiles(temporaryRoot, { 'components.json': registry });
    const staleResult = runReadmeCheck({ KMWC_REGISTRY_PATH: registryPath });
    assert.equal(staleResult.status, 1, staleResult.stdout + staleResult.stderr);
  });
  assert.equal(readFileSync(readmePath, 'utf8'), readmeBefore, '--check wrote the README');
});

test('npm pack ships every exports target and the bin (the published package resolves)', () => {
  const packResult = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: DEVKIT_ROOT, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(packResult.status, 0, packResult.stderr);
  const packedPaths = new Set(JSON.parse(packResult.stdout)[0].files.map((file) => file.path));
  const packageJson = getDevkitPackageJson();
  const targets = [...Object.values(packageJson.exports).flatMap((target) => (typeof target === 'string' ? [target] : Object.values(target))), ...Object.values(packageJson.bin)];
  const missingTargets = targets.map((target) => target.replace(/^\.\//, '')).filter((target) => !packedPaths.has(target));
  assert.deepEqual(missingTargets, []);
  assert.ok(packedPaths.has('src/playwright/dev-server-check.js'), 'the preset loads it by path');
});
