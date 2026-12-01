// package.json#kmwc → config, the registry (ids, prefixes, port blocks, colours), the README catalogue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { getRegistryAccent, getRegistry, renderRegistryJson, getNextPortBlock, getPortRange, getPortsForBlock } from '../src/providers/registry-provider.js';
import { PORT_BLOCK_SIZE } from '../src/constants.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { getRulebookPath } from '../src/providers/rulebook-provider.js';
import { getStandardScripts } from '../src/cli/features/sync/sync-manager.js';
import { renderCatalogue } from '../src/cli/features/catalogue/readme-commands.js';
import { createPackageJson, withEnvironment, withTemporaryDirectory } from './fixtures.js';

test('config: defaults derive from the package', () => {
  const config = getKmwcConfig('/x', { packageJson: createPackageJson({ ports: { dev: 14000 } }) });
  assert.equal(config.id, 'web-sample');
  assert.equal(config.title, 'Web Sample');
  assert.equal(config.tagline, 'A sample');
  assert.equal(config.library.globalName, 'WebSample');
  assert.equal(config.library.fileName, 'web-sample');
  assert.equal(config.library.cssFileName, 'style');
  assert.equal(config.library.shouldEmitTypes, true);
  assert.equal(config.ports.image, 14010);
  assert.equal(config.examples.storagePrefix, 'web-sample');
  assert.equal(config.image.name, 'registry.keenmate.dev/web-sample-examples:prod');
  assert.equal(config.cssVariables.checkMode, 'declared');
});

test('config: build defines carry the package values (root entry); author and licence default to Keenmate / MIT', async () => {
  // The root entry, as a component's vitest config imports it.
  const { getKmwcConfig: getRootEntryConfig, generateBuildDefines } = await import('../src/index.js');
  const packageJson = {
    ...createPackageJson({ ports: { dev: 14000 } }),
    author: { name: 'Jane Doe' },
    license: 'Apache-2.0',
    repository: { type: 'git', url: 'git+https://github.com/keenmate/web-sample.git' },
    homepage: 'https://keenmate.dev/web-sample',
  };
  assert.deepEqual(generateBuildDefines(getRootEntryConfig('/x', { packageJson })), {
    __VERSION__: '"1.2.3"',
    __PACKAGE_NAME__: '"@keenmate/web-sample"',
    __AUTHOR__: '"Jane Doe"',
    __LICENSE__: '"Apache-2.0"',
    __REPOSITORY__: '"https://github.com/keenmate/web-sample"',
    __HOMEPAGE__: '"https://keenmate.dev/web-sample"',
  });
  const defaultDefines = generateBuildDefines(getRootEntryConfig('/x', { packageJson: { ...createPackageJson({ ports: { dev: 14000 } }), repository: 'https://github.com/keenmate/web-sample' } }));
  assert.deepEqual([defaultDefines.__AUTHOR__, defaultDefines.__LICENSE__, defaultDefines.__REPOSITORY__, defaultDefines.__HOMEPAGE__], ['"Keenmate s.r.o."', '"MIT"', '"https://github.com/keenmate/web-sample"', '""']);
});

test('config: the rulebook is found above the component, wherever the devkit is installed', () => {
  // <tmp>/Git/BlissFramework/guidelines/web-components + <tmp>/Git/KM/web-x/node_modules/… (an npm install).
  withTemporaryDirectory('kmwc-rulebook-', (treeRoot) => {
    const rulebookPath = join(treeRoot, 'Git', 'BlissFramework', 'guidelines', 'web-components');
    const componentRoot = join(treeRoot, 'Git', 'KM', 'web-x');
    mkdirSync(rulebookPath, { recursive: true });
    mkdirSync(join(componentRoot, 'node_modules'), { recursive: true });
    assert.equal(getRulebookPath(componentRoot), rulebookPath);
    assert.equal(getRulebookPath(join(componentRoot, 'node_modules')), rulebookPath);
    withEnvironment({ KMWC_RULEBOOK_PATH: undefined }, () => {
      assert.equal(getKmwcConfig(componentRoot, { packageJson: createPackageJson() }).rulebook.path, rulebookPath);
      assert.equal(getKmwcConfig(componentRoot, { packageJson: createPackageJson({ rulebook: { path: '../rules' } }) }).rulebook.path, join(treeRoot, 'Git', 'KM', 'rules'));
    });
    assert.equal(getRulebookPath(join(treeRoot, 'elsewhere')), getRulebookPath(tmpdir()), 'nothing above → whatever the real filesystem has (usually null)');
  });
});

test('registry: ids and prefixes unique; each kind numbers its port blocks by 100 inside its range', () => {
  const { components } = getRegistry();
  const ids = components.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');

  const prefixes = components.map((entry) => entry.prefix).filter(Boolean);
  assert.equal(new Set(prefixes).size, prefixes.length, 'duplicate prefix');

  // Per range: registry order, step PORT_BLOCK_SIZE from the range start, no gaps, within bounds.
  const nextBlockByRange = new Map();
  for (const entry of components) {
    const portRange = getPortRange(entry.kind);
    const expectedBlock = nextBlockByRange.get(portRange) ?? portRange.firstBlock;
    assert.equal(entry.port, expectedBlock, `${entry.id} breaks the ${portRange.kinds.join('/')} port sequence`);
    assert.ok(entry.port <= portRange.lastBlock, `${entry.id} overflows its port range`);
    assert.ok(!('ports' in entry) && !('status' in entry), `${entry.id} carries a retired field`);
    nextBlockByRange.set(portRange, expectedBlock + PORT_BLOCK_SIZE);
  }
  const componentCount = components.filter((entry) => entry.kind === 'component').length;
  assert.equal(getNextPortBlock(), getPortRange('component').firstBlock + componentCount * PORT_BLOCK_SIZE, 'a new component lands next to the components');
  const blockPorts = getPortsForBlock(12100);
  assert.deepEqual(blockPorts, { dev: 12100, preview: 12101, image: 12110 });
  for (const entry of components) {
    if (entry.for) assert.ok(ids.includes(entry.for), `${entry.id}.for → unknown "${entry.for}"`);
  }
});

test('registry: --register writes components.json the way it is kept — an accent pair stays on one line', () => {
  const registryText = readFileSync(join(DEVKIT_ROOT, 'components.json'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(renderRegistryJson(getRegistry()), registryText, 'rewriting the registry changes nothing else');
  const rendered = renderRegistryJson({ components: [{ id: 'web-x', accent: ['#111111', '#222222'], port: 13100, note: 'a [bracket]' }] });
  assert.match(rendered, /"accent": \["#111111", "#222222"\],\n/);
});

test('registry: every component has its own colour pair, readable under white text', () => {
  const { components } = getRegistry();
  const getLuminance = (hexColor) => {
    const [red, green, blue] = [1, 3, 5].map((offset) => parseInt(hexColor.slice(offset, offset + 2), 16) / 255)
      .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const accents = components.filter((entry) => entry.accent);
  for (const entry of accents) {
    assert.ok(Array.isArray(entry.accent) && entry.accent.length === 2 && entry.accent.every((color) => /^#[0-9a-f]{6}$/.test(color)), `${entry.id}.accent must be ["#rrggbb", "#rrggbb"]`);
    // The card's title and tagline are white, large text: at least 3:1 (WCAG AA large) on both ends.
    for (const color of entry.accent) assert.ok(1.05 / (getLuminance(color) + 0.05) >= 3, `${entry.id}: white on ${color} is under 3:1`);
  }
  const startColors = accents.map((entry) => entry.accent[0]);
  assert.equal(new Set(startColors).size, startColors.length, 'two repos share a colour');
  for (const entry of components.filter((entry) => entry.kind === 'component')) assert.ok(entry.accent, `${entry.id} has no accent`);
  assert.deepEqual(getRegistryAccent('web-playground'), ['#78716c', '#292524']);
});

test('readme: catalogue renders every registry entry', () => {
  const catalogueText = renderCatalogue();
  for (const entry of getRegistry().components) assert.ok(catalogueText.includes(entry.id), `${entry.id} missing from catalogue`);
});

test('config: library: false and cssVariables: false — no library build, no check:vars', () => {
  withTemporaryDirectory('kmwc-library-', (temporaryRoot) => {
    writeFileSync(join(temporaryRoot, 'component-variables.manifest.json'), '{}');
    const defaultConfig = getKmwcConfig(temporaryRoot, { packageJson: createPackageJson() });
    assert.equal(defaultConfig.library.shouldBuild, true);
    assert.equal(defaultConfig.cssVariables.isEnabled, true);
    assert.equal(getStandardScripts(defaultConfig).build, 'vite build');
    assert.equal(getStandardScripts(defaultConfig)['check:vars'], 'kmwc check-vars');

    const libraryConfig = getKmwcConfig(temporaryRoot, { packageJson: createPackageJson({ library: false, cssVariables: false }) });
    assert.equal(libraryConfig.library.shouldBuild, false);
    assert.equal(libraryConfig.library.entry, 'src/index.ts', 'pages still load the entry');
    assert.equal(libraryConfig.cssVariables.isEnabled, false);
    assert.equal('build' in getStandardScripts(libraryConfig), false);
    assert.equal('check:vars' in getStandardScripts(libraryConfig), false);
    assert.equal(getKmwcConfig(temporaryRoot, { packageJson: createPackageJson({ cssVariables: { checkMode: 'off' } }) }).cssVariables.isEnabled, false);
  });
});
