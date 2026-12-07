// The examples kit without a browser: its classes, CSS rules, import graph, search, spotlight keys, chapter links, and the public .d.ts.
// (The examples kit is covered end-to-end by playground/e2e — `npm run test:e2e`.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { PLAYGROUND_ROOT, withWorkingDirectory } from './fixtures.js';
import { CHAPTER_NAV_CLASSES, COPY_LINK_CLASSES, CSS_VARIABLE_ATTRIBUTES, DEMO_CLASSES, DEMO_WIRING_ATTRIBUTES, NARROW_BELOW_ATTRIBUTE, VALUE_READOUT_ATTRIBUTES, WIDTH_READOUT_ATTRIBUTE, INDEX_PAGE_CLASSES, LOG_LINE_CLASSES, LOG_LINE_VARIANT_CLASSES, SPOTLIGHT_CLASSES, THEME_SWITCH_CLASSES } from '../src/examples/constants.js';
import { appendLogLine } from '../src/examples/log-line.js';
import { renderValueText } from '../src/examples/value-readout.js';
import { renderCssVariablesText } from '../src/examples/css-variables.js';
import { CONTROL_REFERENCE_KEY, parseCallSpec } from '../src/examples/demo-wiring.js';
import { searchChapters, hasMatchingField, renderHighlightedText } from '../src/examples/chapter-search.js';
import { getMovedIndex } from '../src/examples/spotlight.js';
import { renderFooterHtml } from '../src/examples/spotlight-render.js';
import { findSectionByHash, getChapterCode, mapToCodeKey } from '../src/examples/sections.js';

test('package: every runtime export of a public entry is declared in its hand-written .d.ts, and every declared value exists', async () => {
  const packageExports = JSON.parse(readFileSync(join(DEVKIT_ROOT, 'package.json'), 'utf8')).exports;
  const typedEntries = Object.entries(packageExports).filter(([, target]) => typeof target === 'object' && target.types);
  assert.ok(typedEntries.length >= 5);
  // /playwright builds its base test on the component's @playwright/test: import it from the
  // playground, as a component's specs do.
  const runtimeModules = await withWorkingDirectory(PLAYGROUND_ROOT, () =>
    Promise.all(typedEntries.map(([, target]) => import(pathToFileURL(join(DEVKIT_ROOT, target.import)).href)))
  );
  for (const [entryIndex, [entryName, target]] of typedEntries.entries()) {
    const runtimeModule = runtimeModules[entryIndex];
    const declarationText = readFileSync(join(DEVKIT_ROOT, target.types), 'utf8');
    const undeclaredNames = Object.keys(runtimeModule).filter(
      (exportName) => !new RegExp(`export\\s+(?:declare\\s+)?(?:const|function|class|let)\\s+${exportName}\\b`).test(declarationText)
    );
    assert.deepEqual(undeclaredNames, [], `${entryName}: exported at runtime but missing from ${target.types}`);
    // And the other way: a value the .d.ts declares that the module no longer exports (renamed or
    // removed) type-checks in a consumer and fails at runtime.
    const declaredNames = [...declarationText.matchAll(/export\s+(?:declare\s+)?(?:const|function|class|let)\s+(\w+)/g)].map(([, exportName]) => exportName);
    const missingNames = [...new Set(declaredNames)].filter((exportName) => !(exportName in runtimeModule));
    assert.deepEqual(missingNames, [], `${entryName}: declared in ${target.types} but not exported at runtime`);
  }
});

test('kit: nothing the browser loads imports a Node module (the shared helpers stay browser-safe)', () => {
  const importPattern = /^\s*(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm;
  const visitedPaths = new Set();
  const nodeImports = [];
  const visit = (filePath) => {
    if (visitedPaths.has(filePath)) return;
    visitedPaths.add(filePath);
    for (const [, fromSpecifier, bareSpecifier] of readFileSync(filePath, 'utf8').matchAll(importPattern)) {
      const specifier = fromSpecifier ?? bareSpecifier;
      if (specifier.startsWith('node:')) nodeImports.push(`${filePath.slice(DEVKIT_ROOT.length + 1)} → ${specifier}`);
      else if (specifier.startsWith('.') && specifier.endsWith('.js')) visit(join(filePath, '..', specifier));
    }
  };
  for (const entryFile of ['examples/auto.js', 'examples/index.js', 'fixtures/index.js']) visit(join(DEVKIT_ROOT, 'src', entryFile));
  assert.deepEqual(nodeImports, [], 'a kit module (or a helper it imports) pulls in a Node built-in — the examples build fails');
  assert.ok([...visitedPaths].some((filePath) => filePath.includes(`${join('src', 'helpers')}`)), 'the walk reaches the shared helpers');
});

test('kit: every generated class is kmwc-prefixed BEM', () => {
  const kitClassNames = [CHAPTER_NAV_CLASSES, COPY_LINK_CLASSES, DEMO_CLASSES, INDEX_PAGE_CLASSES, SPOTLIGHT_CLASSES, THEME_SWITCH_CLASSES].flatMap((classes) => Object.values(classes));
  for (const className of kitClassNames) {
    assert.match(className, /^kmwc-[a-z]+(-[a-z]+)*(__[a-z]+(-[a-z]+)*)?(--[a-z]+(-[a-z]+)*)?$/, `${className} is not kmwc BEM`);
  }
});

test('kit: appendLogLine writes styled page vocabulary, variants are the contract roles, a typo throws', () => {
  const widgetsCss = readFileSync(join(DEVKIT_ROOT, 'src', 'examples', 'css', 'widgets.css'), 'utf8');
  for (const className of [...Object.values(LOG_LINE_CLASSES), ...Object.values(LOG_LINE_VARIANT_CLASSES)]) {
    assert.ok(widgetsCss.includes(`.${className}`), `.${className} is not styled in widgets.css`);
  }
  assert.deepEqual(Object.keys(LOG_LINE_VARIANT_CLASSES), ['info', 'success', 'warning', 'danger']);
  assert.throws(() => appendLogLine(null, { name: 'close', variant: 'error' }), /unknown variant "error"/);
});

test('kit CSS: colour literals live only in tokens.css', () => {
  const cssDirectory = join(DEVKIT_ROOT, 'src', 'examples', 'css');
  for (const fileName of readdirSync(cssDirectory).filter((name) => name !== 'tokens.css')) {
    const cssText = readFileSync(join(cssDirectory, fileName), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(cssText), `${fileName} contains a colour literal`);
  }
});

test('kit never sets a --base-* variable: components on example pages keep their defaults', () => {
  // kmwc.theme and the kit tokens style the demo UI only (--kmwc-*); the kit may
  // read --base-*, never declare or set one, or every component would be themed.
  const kitFiles = [
    ...readdirSync(join(DEVKIT_ROOT, 'src', 'examples', 'css')).map((name) => join('src', 'examples', 'css', name)),
    ...readdirSync(join(DEVKIT_ROOT, 'src', 'examples')).filter((name) => name.endsWith('.js')).map((name) => join('src', 'examples', name)),
    ...readdirSync(join(DEVKIT_ROOT, 'src', 'vite')).filter((name) => name.endsWith('.js')).map((name) => join('src', 'vite', name)),
    join('templates', 'examples-layout.html'),
  ];
  for (const filePath of kitFiles) {
    const fileText = readFileSync(join(DEVKIT_ROOT, filePath), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/(^|[{;\s])--base-[a-z0-9-]+\s*:/m.test(fileText), `${filePath} declares a --base-* variable`);
    assert.ok(!/setProperty\(\s*['"`]--base-/.test(fileText), `${filePath} sets a --base-* variable`);
  }
});

test('chapter search: code or title contains the query (wcp matchesAny); exact code, then code prefix, then the rest', () => {
  const chapters = [
    { code: 'BU01', title: 'Basic theming setup' },
    { code: 'TH01', title: 'Dark mode signals' },
    { code: 'TH07', title: 'Per-instance data-theme' },
    { code: null, title: 'API summary' },
    { code: 'TH12', title: 'API for themes' },
  ];
  const getLabels = (query) => searchChapters(chapters, query).map((chapter) => chapter.code ?? chapter.title);
  assert.deepEqual(getLabels(''), ['BU01', 'TH01', 'TH07', 'API summary', 'TH12']);
  assert.deepEqual(getLabels('  '), ['BU01', 'TH01', 'TH07', 'API summary', 'TH12'], 'blank = all (wcp: trimmed needle)');
  assert.deepEqual(getLabels('th07'), ['TH07']);
  assert.deepEqual(getLabels('TH7'), ['TH07'], 'zero padding does not matter');
  assert.deepEqual(getLabels('th'), ['TH01', 'TH07', 'TH12', 'BU01'], 'code prefix before text hits');
  assert.deepEqual(getLabels('api'), ['API summary', 'TH12']);
  assert.deepEqual(getLabels('data-theme'), ['TH07'], 'the whole query is one substring');
  assert.deepEqual(getLabels('theme api'), [], 'words are not split (wcp semantics)');

  assert.ok(hasMatchingField([null, 'Dark mode'], ' MODE '));
  assert.ok(!hasMatchingField(['Dark mode'], 'light'));
  assert.equal(renderHighlightedText('Per-instance <data>-Theme', 'theme'), 'Per-instance &lt;data&gt;-<mark>Theme</mark>');
  assert.equal(renderHighlightedText('aaaa', 'aa'), '<mark>aa</mark><mark>aa</mark>');
  assert.equal(renderHighlightedText('a & b', ' '), 'a &amp; b');
  // 'İ' lower-cases to two characters — the mark must not slide off the match.
  assert.equal(renderHighlightedText('İzmir, Smyrna', 'smyrna'), 'İzmir, <mark>Smyrna</mark>');
  assert.equal(renderHighlightedText('a.b (c)', '(c)'), 'a.b <mark>(c)</mark>');
});

test('chapter search: core standard search (normalized) — accents and case ignored, the mark covers the source letters', () => {
  const chapters = [
    { code: 'LO01', title: 'Český kalendář' },
    { code: 'LO02', title: 'Łódź, Straße' },
    { code: 'LO03', title: 'Plain English' },
  ];
  const getCodes = (query) => searchChapters(chapters, query).map((chapter) => chapter.code);
  assert.deepEqual(getCodes('cesky'), ['LO01'], 'ces finds Český (wcp: core search-behavior="normalized")');
  assert.deepEqual(getCodes('KALENDAR'), ['LO01']);
  assert.deepEqual(getCodes('lodz'), ['LO02'], 'hand folds: Ł → l');
  assert.deepEqual(getCodes('strasse'), ['LO02'], 'ß → ss');
  assert.deepEqual(getCodes('kalendář'), ['LO01'], 'an accented query folds too');
  assert.equal(renderHighlightedText('Český kalendář', 'ces'), '<mark>Čes</mark>ký kalendář');
  assert.equal(renderHighlightedText('Straße', 'ss'), 'Stra<mark>ß</mark>e', 'both halves of one fold mark the one letter');
  // A decomposed 'č' (c + combining caron) is marked whole, not cut before its mark.
  assert.equal(renderHighlightedText('Česke', 'ce'), '<mark>Če</mark>ske');
});

test('spotlight: wcp keyboard map — arrows wrap, page keys step 8 and clamp, Home/End', () => {
  assert.equal(getMovedIndex(4, 5, 'down'), 0);
  assert.equal(getMovedIndex(0, 5, 'up'), 4);
  assert.equal(getMovedIndex(-1, 5, 'up'), 4);
  assert.equal(getMovedIndex(2, 20, 'pageDown'), 10);
  assert.equal(getMovedIndex(15, 20, 'pageDown'), 19);
  assert.equal(getMovedIndex(5, 20, 'pageUp'), 0);
  assert.equal(getMovedIndex(7, 20, 'home'), 0);
  assert.equal(getMovedIndex(7, 20, 'end'), 19);
  assert.equal(getMovedIndex(-1, 0, 'down'), -1, 'empty list: no move');
});

test('spotlight footer: key labels per OS like core formatShortcut (Enter / Ctrl+Enter on Windows, ↩ / ⌘↩ on Apple)', () => {
  const getKeys = (os) => {
    globalThis.window = { components: { os } };
    try {
      return [...renderFooterHtml().matchAll(/kmwc-spotlight__key">([^<]*)</g)].map((match) => match[1]);
    } finally {
      delete globalThis.window;
    }
  };
  assert.deepEqual(getKeys('windows'), ['↑↓', 'Enter', 'Ctrl+Enter', 'Esc']);
  assert.deepEqual(getKeys('macos'), ['↑↓', '↩', '⌘↩', 'Esc']);
});

test('spotlight mirror: every mirrored source names an existing target and a known repository', () => {
  const mirrorConfig = JSON.parse(readFileSync(join(DEVKIT_ROOT, 'scripts', 'spotlight-mirror.json'), 'utf8'));
  for (const mirror of mirrorConfig.mirrors) {
    assert.ok(mirror.repository in mirrorConfig.repositories, `${mirror.source}: unknown repository ${mirror.repository}`);
    assert.ok(readFileSync(join(DEVKIT_ROOT, mirror.target), 'utf8').length, `${mirror.target} missing`);
  }
  assert.ok(Object.values(mirrorConfig.repositories).every((repository) => /^[0-9a-f]{40}$/.test(repository.alignedCommit)));
});

test('chapter links: a hash resolves by anchor id, section code or heading slug', () => {
  assert.equal(getChapterCode('TH07 · Title'), 'TH07');
  assert.equal(getChapterCode('Summary'), null);
  assert.equal(mapToCodeKey('TH07'), 'th7');
  assert.equal(mapToCodeKey('TH100'), 'th100');
  const sections = [
    { id: 'dk01', label: 'DK01 · Accent tokens' },
    { id: 'th07-per-instance-data-theme', label: 'TH07 · Per-instance data-theme' },
    { id: 'wrap-up', label: 'Summary' },
  ];
  assert.equal(findSectionByHash('#th07-per-instance-data-theme', sections)?.id, 'th07-per-instance-data-theme');
  assert.equal(findSectionByHash('#th07', sections)?.id, 'th07-per-instance-data-theme');
  assert.equal(findSectionByHash('#TH7', sections)?.id, 'th07-per-instance-data-theme');
  assert.equal(findSectionByHash('#summary', sections)?.id, 'wrap-up', 'uncoded section with its own id');
  assert.equal(findSectionByHash('#nothing', sections), null);
  assert.equal(findSectionByHash('#', sections), null);
});

test('kit: a value readout shows JSON, spells out undefined and survives a cycle', () => {
  assert.equal(renderValueText(['a', 'b']), '[\n  "a",\n  "b"\n]');
  assert.equal(renderValueText('x'), '"x"');
  assert.equal(renderValueText(undefined), 'undefined');
  const cyclic = {};
  cyclic.self = cyclic;
  assert.equal(renderValueText(cyclic), '[object Object]');
});

test('kit: data-kmwc-call steps — calls and assignments in order, literal arguments, mistakes named', () => {
  assert.deepEqual(parseCallSpec("picker: open(); scrollToIndex(55)"), {
    targetId: 'picker',
    steps: [{ kind: 'call', name: 'open', args: [] }, { kind: 'call', name: 'scrollToIndex', args: [55] }],
  });
  // Single quotes inside a double-quoted attribute; a ';' or ',' inside a string or object stays put.
  assert.deepEqual(parseCallSpec(`grid : select('a;b', { "rows": [1, 2] }, true, null) ; label = 'it\\'s'`).steps, [
    { kind: 'call', name: 'select', args: ['a;b', { rows: [1, 2] }, true, null] },
    { kind: 'set', name: 'label', value: "it's" },
  ]);
  assert.throws(() => parseCallSpec('open()'), /data-kmwc-call="open\(\)" — expected "<element id>: …"/);
  assert.throws(() => parseCallSpec('picker: open'), /"open" is neither method\(args\) nor property = value/);
  assert.throws(() => parseCallSpec('picker: scrollToIndex(count)'), /arguments must be literals/);
  assert.throws(() => parseCallSpec('picker:  '), /no steps after the colon/);
  // #id: a control's value at the click — kept as a reference, at any depth; a '#' inside a string stays text.
  assert.deepEqual(parseCallSpec(`tree: scrollToValue('#7212', { "block": #tree-block, "shouldHighlight": #tree-highlight }); size = #tree-size`).steps, [
    { kind: 'call', name: 'scrollToValue', args: ['#7212', { block: { [CONTROL_REFERENCE_KEY]: 'tree-block' }, shouldHighlight: { [CONTROL_REFERENCE_KEY]: 'tree-highlight' } }] },
    { kind: 'set', name: 'size', value: { [CONTROL_REFERENCE_KEY]: 'tree-size' } },
  ]);
  assert.throws(() => parseCallSpec('picker: scrollToIndex(#)'), /arguments must be literals/);
});

test('docs/blocks.md: every block uses attributes the kit knows, calls that parse, and ids it defines', () => {
  const knownAttributes = new Set([
    ...Object.values(DEMO_WIRING_ATTRIBUTES),
    ...Object.values(CSS_VARIABLE_ATTRIBUTES),
    ...Object.values(VALUE_READOUT_ATTRIBUTES),
    WIDTH_READOUT_ATTRIBUTE,
    NARROW_BELOW_ATTRIBUTE,
  ]);
  const blocks = [...readFileSync(join(DEVKIT_ROOT, 'docs', 'blocks.md'), 'utf8').matchAll(/```html\n([\s\S]*?)```/g)].map((match) => match[1]);
  assert.ok(blocks.length >= 8, 'the eight blocks');
  for (const block of blocks) {
    const definedIds = new Set([...block.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
    for (const [, attributeName, doubleQuotedValue, singleQuotedValue] of block.matchAll(/\b(data-kmwc-[a-z-]+)(?:="([^"]*)"|='([^']*)')?/g)) {
      const value = doubleQuotedValue ?? singleQuotedValue ?? '';
      assert.ok(knownAttributes.has(attributeName), `${attributeName} is not a kit attribute (renamed?)`);
      if (attributeName === DEMO_WIRING_ATTRIBUTES.call) {
        for (const [, controlId] of JSON.stringify(parseCallSpec(value).steps).matchAll(/"#control":"([^"]+)"/g)) {
          assert.ok(definedIds.has(controlId), `${attributeName}='${value}' reads #${controlId}, which the block doesn't define`);
        }
      }
      const referencedId =
        attributeName === DEMO_WIRING_ATTRIBUTES.call ? parseCallSpec(value).targetId
        : [DEMO_WIRING_ATTRIBUTES.attribute, DEMO_WIRING_ATTRIBUTES.eventLog].includes(attributeName) ? value.split(':')[0].split(',')[0].trim()
        : [DEMO_WIRING_ATTRIBUTES.clear, DEMO_WIRING_ATTRIBUTES.callOutput, VALUE_READOUT_ATTRIBUTES.source, WIDTH_READOUT_ATTRIBUTE].includes(attributeName) ? value
        : null;
      if (referencedId) assert.ok(definedIds.has(referencedId), `${attributeName}="${value}" names #${referencedId}, which the block doesn't define`);
    }
  }
});

test('kit: the CSS-variables readout lists what the controls set, one block per target, units included', () => {
  const createControl = (attributes, value) => ({ type: 'text', value, checked: false, getAttribute: (name) => attributes[name] ?? null, hasAttribute: (name) => name in attributes });
  const controls = [
    createControl({ 'data-kmwc-css-variable': '--a', 'data-kmwc-css-unit': 'px' }, '12'),
    createControl({ 'data-kmwc-css-variable': '--b' }, ''),
    createControl({ 'data-kmwc-css-variable': '--c', 'data-kmwc-css-target': '#demo' }, 'red'),
  ];
  assert.equal(renderCssVariablesText(controls), ':root {\n  --a: 12px;\n}\n\n#demo {\n  --c: red;\n}');
  assert.match(renderCssVariablesText([controls[1]]), /no overrides/);
});

test('playwright helpers: fixture URLs, colour parsing, compositing and WCAG contrast', async () => {
  const { getFixtureUrl } = await import('../src/playwright/fixture-helpers.js');
  const { parseColor, getCompositeColor, getContrastRatio } = await import('../src/playwright/contrast.js');
  assert.equal(getFixtureUrl('selection'), '/test/selection.html');
  assert.equal(getFixtureUrl('selection.html?x=1'), '/test/selection.html?x=1');
  assert.equal(getFixtureUrl('/test/a/b'), '/test/a/b.html');
  assert.equal(getFixtureUrl('selection?mode=x#a'), '/test/selection.html?mode=x#a');
  assert.equal(getFixtureUrl('/test/sub/page.html'), '/test/sub/page.html');
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), [10, 20, 30, 1]);
  assert.deepEqual(parseColor('rgb(10 20 30 / 50%)'), [10, 20, 30, 0.5]);
  assert.deepEqual(parseColor('color(srgb 1 0 0.5 / 0.25)'), [255, 0, 127.5, 0.25]);
  assert.deepEqual(parseColor('#f00'), [255, 0, 0, 1]);
  assert.deepEqual(parseColor('#1e3a8a'), [30, 58, 138, 1]);
  assert.deepEqual(parseColor('#1e3a8a80'), [30, 58, 138, 128 / 255]);
  assert.deepEqual(parseColor('#f008'), [255, 0, 0, 136 / 255]);
  assert.deepEqual(parseColor('rgb(100% 0% 50%)'), [255, 0, 127.5, 1]);
  assert.deepEqual(parseColor('rgba(10, 20, 30, 0.4)'), [10, 20, 30, 0.4]);
  assert.deepEqual(parseColor('transparent'), [0, 0, 0, 0]);
  assert.throws(() => parseColor('oklch(1 0 0)'), /getRgbaColors/);
  assert.deepEqual(getCompositeColor([0, 0, 0, 0.5], [255, 255, 255, 1]), [127.5, 127.5, 127.5, 1]);
  assert.ok(Math.abs(getContrastRatio('#000', '#fff') - 21) < 1e-9);
  assert.ok(Math.abs(getContrastRatio('#777', '#fff') - 4.48) < 0.01);
  // A translucent background sits on white; translucent text on the background.
  assert.ok(Math.abs(getContrastRatio('rgb(0 0 0 / 0)', 'rgb(0 0 0 / 0)') - 1) < 1e-9);
});
