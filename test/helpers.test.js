// src/helpers/: the shared side layer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { mapToEscapedHtml, mapToDecodedHtml, mapToPlainText } from '../src/helpers/html.js';
import { replaceMarkedBlock, getLineNumber, mapToBlankedText } from '../src/helpers/text.js';
import { isAbsoluteUrl, mapToHostText, mapToPosixPath } from '../src/helpers/url.js';
import { writeJsonFile, getFilesRecursive } from '../src/helpers/file-system.js';
import { fetchNpmViewField } from '../src/providers/npm-provider.js';
import { getPlaywright, getRunningPlaywright, loadPeerModule, NODE_MODULES_SEGMENT_PATTERN } from '../src/providers/peer-modules-provider.js';
import { withEnvironment, withTemporaryDirectory, withWorkingDirectory, writeFiles } from './fixtures.js';

test('helpers/html: one escaper and one decoder for the plugin, the CLI and the kit', () => {
  assert.equal(mapToEscapedHtml(`<a title='x'>&"`), '&lt;a title=&#39;x&#39;&gt;&amp;&quot;');
  assert.equal(mapToEscapedHtml(null), '');
  assert.equal(mapToDecodedHtml('&lt;web-x id=&quot;a&quot;&gt; &amp;&#39;&#x41;&#X42;&unknown;'), '<web-x id="a"> &\'AB&unknown;');
  assert.equal(mapToDecodedHtml('a &mdash; b &hellip; &copy; &rarr; &middot;'), 'a — b … © → ·', 'the typography pages write');
  assert.equal(mapToDecodedHtml('&nbsp;'), String.fromCharCode(0xa0), 'nbsp is U+00A0, not a plain space');
  assert.equal(mapToDecodedHtml('&#99999999; &#xZZ;'), '&#99999999; &#xZZ;', 'an invalid reference stays as written — never throws');
  assert.equal(mapToPlainText('<b>Drag</b> &amp;\n  <em>drop</em> &mdash; x'), 'Drag & drop — x');
});

test('helpers: marked blocks, line numbers, URLs and paths', () => {
  const markers = { startMarker: '<!-- a -->', endMarker: '<!-- b -->' };
  assert.equal(replaceMarkedBlock('x<!-- a -->old<!-- b -->y', { ...markers, blockText: '\nnew\n' }), 'x<!-- a -->\nnew\n<!-- b -->y');
  assert.equal(replaceMarkedBlock('<!-- b --> <!-- a -->', { ...markers, blockText: '' }), null, 'markers out of order');
  assert.equal(getLineNumber('a\nb\nc', 4), 3);
  assert.equal(mapToBlankedText('ab\ncd'), '  \n  ', 'newlines survive, so offsets and lines stay valid');
  assert.equal(mapToHostText('https://examples.web-x.keenmate.dev/'), 'examples.web-x.keenmate.dev');
  assert.ok(isAbsoluteUrl('http://a.dev/x.png') && !isAbsoluteUrl('/social.png'));
  assert.equal(mapToPosixPath('C:\\Git\\x'), 'C:/Git/x');
});

test('helpers: a JSON file keeps its indentation; the recursive file list skips the named directories', () => {
  withTemporaryDirectory('kmwc-helpers-', (root) => {
    const tabbedPath = join(root, 'tabbed.json');
    writeFileSync(tabbedPath, '{\n\t"name": "x"\n}\n');
    writeJsonFile(tabbedPath, { name: 'x', version: '1.0.0' });
    assert.equal(readFileSync(tabbedPath, 'utf8'), '{\n\t"name": "x",\n\t"version": "1.0.0"\n}\n', 'a tab-indented package.json stays tab-indented (web-grid)');
    writeJsonFile(join(root, 'new.json'), { a: 1 });
    assert.equal(readFileSync(join(root, 'new.json'), 'utf8'), '{\n  "a": 1\n}\n');
    mkdirSync(join(root, 'src', 'css'), { recursive: true });
    mkdirSync(join(root, 'src', 'node_modules'));
    writeFileSync(join(root, 'src', 'css', 'a.css'), '');
    writeFileSync(join(root, 'src', 'node_modules', 'b.css'), '');
    assert.deepEqual(getFilesRecursive(join(root, 'src'), { skippedDirectoryNames: ['node_modules'] }), ['css/a.css']);
    assert.deepEqual(getFilesRecursive(join(root, 'missing')), []);
  });
});

test('providers/npm: an unreachable registry throws — it never reads as "not on npm"', () => {
  withEnvironment({ npm_config_registry: 'http://127.0.0.1:9/', npm_config_fetch_retries: '0' }, () => {
    assert.throws(() => fetchNpmViewField('@keenmate/web-zz-fixture', 'name'), /`npm view @keenmate\/web-zz-fixture name` failed \(code ECONNREFUSED\).*--offline/);
  });
});

test('providers/peer-modules: a node_modules segment is found with either separator', () => {
  assert.ok(NODE_MODULES_SEGMENT_PATTERN.test(String.raw`C:\Git\KM\web-x\node_modules\@playwright\test\cli.js`), 'Windows argv[1]');
  assert.ok(NODE_MODULES_SEGMENT_PATTERN.test('/home/x/web-x/node_modules/@playwright/test/cli.js'));
  assert.ok(!NODE_MODULES_SEGMENT_PATTERN.test(String.raw`C:\Git\KM\web-x\my_node_modules_notes\cli.js`));
});

test('providers/peer-modules: getPlaywright says "not installed" only when it is — a broken install keeps its own error', async () => {
  await withTemporaryDirectory('kmwc-playwright-', (root) => {
    writeFileSync(join(root, 'package.json'), '{}');
    assert.throws(() => getPlaywright(root), /^Error: @playwright\/test is not installed in this repo — npm i -D/);
    const packageRoot = join(root, 'node_modules', '@playwright', 'test');
    mkdirSync(packageRoot, { recursive: true });
    writeFileSync(join(packageRoot, 'package.json'), JSON.stringify({ name: '@playwright/test', main: 'index.js' }));
    writeFileSync(join(packageRoot, 'index.js'), "require('playwright-core-that-is-missing');");
    assert.throws(() => getPlaywright(root), (error) => error.code === 'MODULE_NOT_FOUND' && /playwright-core-that-is-missing/.test(error.message));
  });
});

/** A stand-in package under `root`/node_modules: `{ marker }` as CommonJS (`@playwright/test`) or ESM (`vite`). */
function writeStandInPackage(root, moduleId, { marker, isEsm = false, bodyText }) {
  writeFiles(root, {
    'package.json': {},
    [`node_modules/${moduleId}/package.json`]: { name: moduleId, main: isEsm ? 'index.mjs' : 'index.js' },
    [`node_modules/${moduleId}/${isEsm ? 'index.mjs' : 'index.js'}`]: bodyText ?? (isEsm ? `export const marker = '${marker}';` : `module.exports = { marker: '${marker}' };`),
  });
}

test("providers/peer-modules: loadPeerModule imports the component's vite, not the devkit's own", async () => {
  await withTemporaryDirectory('kmwc-vite-', async (root) => {
    writeStandInPackage(root, 'vite', { marker: 'component', isEsm: true });
    assert.equal((await loadPeerModule(root, 'vite')).marker, 'component', 'the devkit has its own node_modules/vite — resolving from it would find no marker');
  });
});

test("providers/peer-modules: getRunningPlaywright takes the runner's @playwright/test, then the working directory's", () => {
  const withRunnerScript = (runnerScript, callback) => {
    const previousScript = process.argv[1];
    process.argv[1] = runnerScript;
    try {
      return callback();
    } finally {
      process.argv[1] = previousScript;
    }
  };
  withTemporaryDirectory('kmwc-runner-', (runnerRoot) => withTemporaryDirectory('kmwc-cwd-', (workingRoot) => {
    // A workspace: the runner is installed at the root, the tests run in a package with another copy.
    writeStandInPackage(runnerRoot, '@playwright/test', { marker: 'runner' });
    writeStandInPackage(workingRoot, '@playwright/test', { marker: 'working directory' });
    withWorkingDirectory(workingRoot, () => {
      const runnerCli = join(runnerRoot, 'node_modules', '@playwright', 'test', 'cli.js');
      assert.equal(withRunnerScript(runnerCli, getRunningPlaywright).marker, 'runner');
      assert.equal(withRunnerScript(join(workingRoot, 'run.js'), getRunningPlaywright).marker, 'working directory', 'a runner outside node_modules');
      withTemporaryDirectory('kmwc-empty-', (emptyRoot) => {
        mkdirSync(join(emptyRoot, 'node_modules', '.bin'), { recursive: true });
        assert.equal(withRunnerScript(join(emptyRoot, 'node_modules', '.bin', 'run.js'), getRunningPlaywright).marker, 'working directory', 'not resolvable from the runner');
      });
      withTemporaryDirectory('kmwc-broken-', (brokenRoot) => {
        writeStandInPackage(brokenRoot, '@playwright/test', { bodyText: "throw new TypeError('a broken install');" });
        const brokenCli = join(brokenRoot, 'node_modules', '@playwright', 'test', 'cli.js');
        assert.throws(() => withRunnerScript(brokenCli, getRunningPlaywright), /^TypeError: a broken install/, 'any other failure is not swallowed');
      });
    });
  }));
});
