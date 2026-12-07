// The builder's model without a browser: manifest types → controls, values → attributes, the markup, presets;
// and the plugin's `virtual:kmwc-manifest`. (The DOM side is covered by playground/e2e — examples-builder.html.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDER_CONTROL_KINDS, BUILDER_PRESET_FORMAT } from '../src/examples/constants.js';
import { createPreset, getAttributeText, getBuilderGroups, getControlValue, isMatchingFilter, mapToControlSpec, mapToManifestElements, parseDefaultText, parsePresetText, renderBuilderMarkup } from '../src/examples/builder-model.js';
import { createExamplesPlugin } from '../src/vite/index.js';
import { PLAYGROUND_ROOT, createPackageJson, withTemporaryDirectory } from './fixtures.js';

const getSpec = (typeText, defaultText = null) => mapToControlSpec({ name: 'x', typeText, defaultText, description: '' });

test('builder: a manifest type maps to its control — boolean, tristate, enum, number, text, JSON', () => {
  assert.deepEqual([getSpec('boolean').kind, getSpec('boolean', 'false').defaultValue, getSpec('boolean', 'true').defaultValue], ['boolean', false, true]);
  assert.equal(getSpec('boolean | null').kind, BUILDER_CONTROL_KINDS.tristate);
  assert.equal(getSpec('boolean | undefined', 'false').kind, BUILDER_CONTROL_KINDS.boolean, 'optional with a default is a plain boolean');
  const enumSpec = getSpec("'badges' | 'count' | 'none'", "'badges'");
  assert.deepEqual([enumSpec.kind, enumSpec.options, enumSpec.defaultValue], ['enum', ['badges', 'count', 'none'], 'badges']);
  assert.deepEqual(getSpec("'select-focused' | 'close' | null").options, ['', 'select-focused', 'close'], 'no default: an unset option first');
  assert.deepEqual(getSpec('"a" | "b"', '"b"').options, ['a', 'b'], 'double quotes too');
  assert.deepEqual([getSpec('number', '0').kind, getSpec('number', '0').defaultValue], ['number', '0']);
  assert.equal(getSpec('string | number', "'20rem'").kind, BUILDER_CONTROL_KINDS.text);
  assert.equal(getSpec('string | number', "'20rem'").defaultValue, '20rem');
  assert.equal(getSpec('string | null').kind, BUILDER_CONTROL_KINDS.text);
  for (const typeText of ['MultiSelectLabels', 'Array<string | number> | string', 'ResponsiveMap | null', "'a' | Foo", '']) {
    assert.equal(getSpec(typeText).kind, BUILDER_CONTROL_KINDS.json, typeText);
  }
});

test('builder: defaults — quoted, bare, none', () => {
  assert.deepEqual(["'x'", '"y"', '20', 'true', '[]', null, undefined, 'null', 'undefined', ''].map(parseDefaultText), ['x', 'y', '20', 'true', '[]', null, null, null, null, null]);
});

test('builder: a value writes what core reflects — the default writes nothing', () => {
  const offByDefault = getSpec('boolean', 'false');
  const onByDefault = getSpec('boolean', 'true');
  assert.deepEqual([getAttributeText(offByDefault, true), getAttributeText(offByDefault, false)], ['', null], 'off by default: bare when on');
  assert.deepEqual([getAttributeText(onByDefault, false), getAttributeText(onByDefault, true)], ['false', null], 'on by default: ="false" when off');
  const enumSpec = getSpec("'a' | 'b'", "'a'");
  assert.deepEqual([getAttributeText(enumSpec, 'a'), getAttributeText(enumSpec, 'b')], [null, 'b']);
  const tristate = getSpec('boolean | null');
  assert.deepEqual(['', 'true', 'false'].map((value) => getAttributeText(tristate, value)), [null, 'true', 'false']);
  const text = getSpec('string', "'20rem'");
  assert.deepEqual(['20rem', '', '  ', '10px'].map((value) => getAttributeText(text, value)), [null, null, null, '10px']);
  assert.equal(getAttributeText(getSpec('Labels'), ' {"a": 1} '), ' {"a": 1} ', 'JSON is written as typed');
});

test('builder: an attribute text back to the control value (the markup start, a reflected change)', () => {
  const offByDefault = getSpec('boolean', 'false');
  assert.deepEqual([null, '', 'true', 'false', 'FALSE', '0'].map((text) => getControlValue(offByDefault, text)), [false, true, true, false, false, false]);
  assert.equal(getControlValue(getSpec('boolean', 'true'), null), true);
  assert.equal(getControlValue(getSpec("'a' | 'b'", "'a'"), null), 'a');
  assert.equal(getControlValue(getSpec('string'), null), '');
  // Round trip: every value of every kind writes a text that reads back as the same value.
  const cases = [[offByDefault, [true, false]], [getSpec('boolean', 'true'), [true, false]], [getSpec("'a' | 'b' | null"), ['', 'a', 'b']], [getSpec('string', "'d'"), ['d', 'e']]];
  for (const [spec, values] of cases) for (const value of values) assert.equal(getControlValue(spec, getAttributeText(spec, value)), value, `${spec.kind} ${value}`);
});

test('builder: the filter matches by words, in any order, across separators, case and diacritics', () => {
  const fields = ['--pg-accent-color', 'Accent of the selected row'];
  for (const query of ['pg accent', 'accent pg', 'pg-accent', 'pgaccent', 'PG Accent', 'accent color', 'sélected', '', '  ']) {
    assert.ok(isMatchingFilter(query, fields), query);
  }
  for (const query of ['pg accentx', 'border', 'pg border']) assert.ok(!isMatchingFilter(query, fields), query);
  assert.ok(isMatchingFilter('aria label', ['ariaLabel', '']), 'camelCase is two words');
  assert.ok(isMatchingFilter('badges mode', ['badges-display-mode', '']), 'words need not be next to each other');
});

test('builder: groups in the page order, the rest in Other, excluded left out; a name the manifest lacks throws', () => {
  const element = {
    tagName: 'web-x',
    attributes: ['a', 'b', 'c', 'd'].map((name) => ({ name, typeText: 'string', defaultText: null, description: '' })),
    cssProperties: [{ name: '--x-rem', defaultText: '10px', description: 'Scale' }],
  };
  const { groups, cssVariableSpecs } = getBuilderGroups(element, { groups: [{ title: 'First', attributes: ['c', 'a'], isOpen: true }], excludedAttributes: ['d'], cssVariables: ['--x-rem'] });
  assert.deepEqual(groups.map((group) => [group.title, group.isOpen, group.specs.map((spec) => spec.name)]), [['First', true, ['c', 'a']], ['Other', false, ['b']]]);
  assert.deepEqual([cssVariableSpecs[0].name, cssVariableSpecs[0].defaultHint, cssVariableSpecs[0].description], ['--x-rem', '10px', 'Scale']);
  assert.deepEqual(getBuilderGroups(element).groups.map((group) => [group.title, group.isOpen, group.specs.length]), [['Attributes', true, 4]], 'no config: every attribute, open');
  assert.throws(() => getBuilderGroups(element, { groups: [{ title: 'G', attributes: ['a', 'nope'] }], cssVariables: ['--gone'] }), /<web-x>'s manifest doesn't have: nope, --gone/);
});

test('builder: the markup — changed attributes in grid order, bare booleans, escaped values, style, data stub, notes', () => {
  const markup = renderBuilderMarkup({
    tagName: 'web-x',
    attributes: [['multiple', 'false'], ['disabled', ''], ['labels', '{"a":"x & \\"y\\""}']],
    cssVariables: [['--x-rem', '8px']],
    dataProperties: ['options'],
    notes: ['needs a callback -- set in JS'],
  });
  assert.equal(
    markup,
    [
      '<web-x',
      '    multiple="false"',
      '    disabled',
      '    labels="{&quot;a&quot;:&quot;x &amp; \\&quot;y\\&quot;&quot;}"',
      '    style="--x-rem: 8px">',
      '</web-x>',
      '',
      '<script type="module">',
      "    const element = document.querySelector('web-x');",
      '    element.options = [/* your data */];',
      '</script>',
      '',
      '<!-- needs a callback - - set in JS -->',
    ].join('\n')
  );
  assert.equal(renderBuilderMarkup({ tagName: 'web-x', attributes: [] }), '<web-x></web-x>');
});

test('builder: a preset round-trips through export / import; other formats, components and stale names are handled', () => {
  const names = { tagName: 'web-x', attributeNames: ['a', 'b'], cssVariableNames: ['--x'], dataProperties: ['options'] };
  const preset = createPreset({ tagName: 'web-x', name: 'Mine', attributes: { a: true, b: 'two' }, cssVariables: { '--x': '8px' }, data: { options: '[1]' } });
  assert.equal(preset.format, BUILDER_PRESET_FORMAT);
  assert.deepEqual(parsePresetText(JSON.stringify(preset), names), { preset, unknownNames: [] });
  assert.equal('data' in createPreset({ tagName: 'web-x', name: 'n', attributes: {}, cssVariables: {} }), false, 'without data: no data key');

  const stale = parsePresetText(JSON.stringify({ ...preset, attributes: { a: true, gone: 'x', b: 5 } }), names);
  assert.deepEqual([stale.preset.attributes, stale.unknownNames], [{ a: true }, ['gone', 'b']], 'unknown names and non-values are dropped and listed');
  assert.throws(() => parsePresetText('{nope', names), /^Error: not JSON/);
  assert.throws(() => parsePresetText('{"attributes":{}}', names), /not a builder preset/);
  assert.throws(() => parsePresetText(JSON.stringify({ ...preset, tagName: 'web-y' }), names), /a preset for <web-y>, not <web-x>/);
});

test('builder: the manifest elements — only custom elements, every field the builder reads', () => {
  const elements = mapToManifestElements({
    modules: [
      { declarations: [{ kind: 'class', name: 'Helper' }] },
      {
        declarations: [
          {
            customElement: true,
            tagName: 'web-x',
            attributes: [{ name: 'a', type: { text: 'boolean' }, default: 'false', description: 'A', deprecated: true }, { fieldName: 'noAttribute' }],
            cssProperties: [{ name: '--x', default: '1px', description: 'X' }],
          },
        ],
      },
    ],
  });
  assert.deepEqual(elements, [
    {
      tagName: 'web-x',
      attributes: [{ name: 'a', typeText: 'boolean', defaultText: 'false', description: 'A', isDeprecated: true }],
      cssProperties: [{ name: '--x', defaultText: '1px', description: 'X' }],
    },
  ]);
  assert.deepEqual(mapToManifestElements(null), []);
});

test('plugin: virtual:kmwc-manifest serves the repo manifest (package.json#customElements); none → no elements', () => {
  const loadManifestModule = (root) => {
    const plugin = createExamplesPlugin({ root });
    const watchedFiles = [];
    const moduleText = plugin.load.call({ addWatchFile: (file) => watchedFiles.push(file) }, plugin.resolveId('virtual:kmwc-manifest'));
    return { elements: JSON.parse(moduleText.replace(/^export default |;$/g, '')), watchedFiles };
  };
  const playground = loadManifestModule(PLAYGROUND_ROOT);
  assert.deepEqual(playground.elements.map((element) => element.tagName), ['web-playground']);
  assert.ok(playground.elements[0].attributes.some((attribute) => attribute.name === 'label' && attribute.defaultText === "'Hello from web-playground'"));
  assert.match(playground.watchedFiles[0], /custom-elements\.json$/);

  withTemporaryDirectory('kmwc-manifest-', (root) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ ...createPackageJson({ ports: { dev: 14000 } }), customElements: 'dist/manifest.json' }));
    const missing = loadManifestModule(root);
    assert.deepEqual(missing.elements, []);
    assert.match(missing.watchedFiles[0].replace(/\\/g, '/'), /dist\/manifest\.json$/, 'the path package.json names');
  });
});
