// Doctor's checks (src/cli/features/doctor/checks/) one by one; test/doctor.test.js covers the wiring end to end.
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { PACKAGE_FILES_EXCLUSIONS } from '../src/constants.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { getRegistryKind, getPortBlockRange } from '../src/providers/registry-provider.js';
import { parseSuiteFailures, getRulebookSuites, RULEBOOK_SUITES } from '../src/providers/rulebook-provider.js';
import { getMissingFilesEntries, getPackageLeaks } from '../src/cli/features/doctor/checks/package-contents.js';
import { getNewerPublishedVersion, getNewestPublishedVersion } from '../src/cli/features/doctor/checks/repo-setup.js';
import { compareVersions, parseVersion } from '../src/helpers/version-helpers.js';
import { generatePackageJson } from '../src/cli/features/components/components-mappers.js';
import { getDevkitPackageJson } from '../src/providers/devkit-provider.js';
import { parseAcceptedCheckIds } from '../src/cli/features/doctor/checks/validation-notes.js';
import { getLibraryOutputPaths, getLibraryOutputMismatches, parseLegacyGlobalName } from '../src/cli/features/doctor/checks/library-output.js';
import { getScriptPortMismatches, parseMentionedPorts, getSiblingPortCollisions, getRegistryPortStrays, getStalePortMentions, OTHER_PORTS_MARKER } from '../src/cli/features/doctor/checks/ports.js';
import { getPlausibleSiteId, getSharedPlausibleSiteIds } from '../src/cli/features/doctor/checks/analytics.js';
import { getKitClassNames, getKitDuplicates, isHardcodedColor, getHardcodedColors, getScriptCssTexts, getPageStylesheets } from '../src/cli/features/doctor/checks/page-css.js';
import { getCopiedDemoSnippets, getUnhighlightedCodeBlocks, SNIPPET_ATTRIBUTE } from '../src/cli/features/doctor/checks/page-code.js';
import { parseCoreLoaderSeparator, parseStyledLoaderClasses, getCoreLoader, getStyledLoaderClasses, getLoaderClassVerdict } from '../src/cli/features/doctor/checks/core-loader.js';
import { renderLanguageCodeBlocks } from '../src/vite/page-composer.js';
import { PLAYGROUND_ROOT, createPackageJson, withTemporaryDirectory, writeFiles } from './fixtures.js';

test('doctor: rulebook suite output is parsed into failures', () => {
  const suiteOutput = '\x1b[32m✅ PASS\x1b[0m C-CSS-1 ok\n\x1b[31m❌ FAIL\x1b[0m C-CSS-7 — 2 class(es) not BEM\n⏭  SKIP C-CSS-9 — n/a';
  assert.deepEqual(parseSuiteFailures(suiteOutput), [{ checkId: 'C-CSS-7', reason: '2 class(es) not BEM' }]);
  assert.ok(RULEBOOK_SUITES.some((suite) => suite.name === 'publish-command'));
  assert.ok(RULEBOOK_SUITES.some((suite) => suite.name === 'example-pages'));
  assert.ok(RULEBOOK_SUITES.some((suite) => suite.name === 'testing' && suite.isRepoWide));
});

test('doctor: packed dev-only files are leaks; the scaffold excludes AI guidance', () => {
  const packedPaths = [
    'package/dist/web-sample.js', 'src/css/main.css', 'src/css/CLAUDE.md', 'CLAUDE.md', '.claude/commands/publish.md',
    'e2e/smoke.spec.ts', 'test/fixture.html', 'src/web-component.test.ts', 'examples-basic.html', 'partials/note.html',
    'docs/usage.md', 'README.md', 'LICENSE', 'component-variables.manifest.json', 'custom-elements.json',
  ];
  assert.deepEqual(
    getPackageLeaks(packedPaths).map((packageLeak) => packageLeak.path),
    ['src/css/CLAUDE.md', 'CLAUDE.md', '.claude/commands/publish.md', 'e2e/smoke.spec.ts', 'test/fixture.html', 'src/web-component.test.ts', 'examples-basic.html', 'partials/note.html']
  );
  const scaffoldFiles = generatePackageJson({ componentId: 'web-sample', packageName: '@keenmate/web-sample', tag: 'web-sample', prefix: 'ws', title: 'Web Sample', devPort: 12900, devkitPackageJson: getDevkitPackageJson() }).files;
  for (const exclusion of PACKAGE_FILES_EXCLUSIONS) assert.ok(scaffoldFiles.includes(exclusion), `scaffold "files" lacks ${exclusion}`);
  for (const exclusion of PACKAGE_FILES_EXCLUSIONS) assert.ok(JSON.parse(readFileSync(join(PLAYGROUND_ROOT, 'package.json'), 'utf8')).files.includes(exclusion));
});

test('doctor: a library runs only the suites that apply to it', () => {
  assert.equal(getRegistryKind('web-components-core'), 'library');
  assert.equal(getRegistryKind('web-multiselect'), 'component');
  assert.equal(getRegistryKind('web-not-registered'), 'component');
  assert.equal(getKmwcConfig(undefined, { packageJson: createPackageJson({ kind: 'library' }) }).kind, 'library');
  assert.deepEqual(getRulebookSuites('component'), RULEBOOK_SUITES);
  const librarySuiteNames = getRulebookSuites('library').map((suite) => suite.name);
  assert.deepEqual(librarySuiteNames, ['naming-conventions', 'readme-structure', 'release-notes', 'publish-command', 'example-pages', 'testing']);
});

test('doctor: VALIDATION-NOTES.md headings accept check ids; prose mentions do not', () => {
  const notes = '# Validation notes\n\n## C-CST-4 / C-CST-10 — Namespace split\nSee also C-NC-3 in prose.\n\n## C-CSS-1 — Lean strategy\n';
  assert.deepEqual([...parseAcceptedCheckIds(notes)].sort(), ['C-CSS-1', 'C-CST-10', 'C-CST-4']);
  assert.equal(parseAcceptedCheckIds(null).size, 0);
});

test('doctor: package.json targets must match the library build outputs', () => {
  const library = getKmwcConfig(DEVKIT_ROOT, { packageJson: createPackageJson({ library: { fileName: 'web-sample' } }) }).library;
  assert.deepEqual(getLibraryOutputPaths(library), ['dist/web-sample.js', 'dist/web-sample.umd.js', 'dist/style.css', 'dist/index.d.ts']);
  const packageJson = {
    main: './dist/web-sample.umd.js',
    style: './dist/web-sample.css',
    exports: { '.': { types: './dist/index.d.ts', import: './dist/web-sample.js' }, './style.css': './dist/web-sample.css', './dist/*': './dist/*' },
  };
  assert.deepEqual(getLibraryOutputMismatches(packageJson, library).map(({ field }) => field), ['style', 'exports["./style.css"]']);
  assert.deepEqual(getLibraryOutputMismatches(packageJson, { ...library, cssFileName: 'web-sample' }), []);
  // Types from the repo's own tsc step: .d.ts targets aren't checked.
  assert.deepEqual(getLibraryOutputMismatches({ types: './dist/web-sample.d.ts' }, library).map(({ field }) => field), ['types']);
  assert.deepEqual(getLibraryOutputMismatches({ types: './dist/web-sample.d.ts' }, { ...library, shouldEmitTypes: false }), []);
  assert.equal(parseLegacyGlobalName("build: { lib: { entry: 'src/index.ts', name: 'WebTreeView', formats: ['es'] } }"), 'WebTreeView');
  assert.equal(parseLegacyGlobalName('export default defineComponentConfig();'), null);
});

test('doctor: ports — script flags, mentions, sibling collisions, shared Plausible ids', () => {
  assert.deepEqual(getScriptPortMismatches({ dev: 'vite --port 21111', preview: 'vite preview' }, { dev: 12300, preview: 12301 }), [
    { scriptName: 'dev', port: 21111, expectedPort: 12300 },
  ]);
  assert.deepEqual(parseMentionedPorts('npm run dev # port 21111, open http://localhost:12300; IMAGE_PORT ?= 12210; server: { port: 5173 }'), [5173, 12210, 12300, 21111]);
  assert.deepEqual(getPortBlockRange(12300), [12300, 12399]);

  withTemporaryDirectory('kmwc-siblings-', (workspaceRoot) => {
    const writeRepo = (id, packageJson, files = {}) => writeFiles(join(workspaceRoot, id), { 'package.json': { name: `@keenmate/${id}`, ...packageJson }, ...files });
    writeRepo('web-own', { kmwc: { ports: { dev: 12300, image: 12310 }, analytics: { plausibleSiteId: 'pa-shared' } } }, { 'README.md': 'Dev server on port 21111.' });
    writeRepo('web-other', { scripts: { dev: 'vite' } }, { 'vite.config.ts': 'server: { port: 12300 }', 'plausible-snippet.html': '<script src="https://stats.keenmate.services/js/pa-shared.js"></script>' });
    writeRepo('web-clean', { kmwc: { ports: { dev: 12400, image: 12410 } } });
    const registry = {
      components: [
        { id: 'web-own', port: 12300, path: '../web-own' },
        { id: 'web-other', port: 12200, path: '../web-other' },
        { id: 'web-clean', port: 12400, path: '../web-clean' },
        { id: 'web-components', port: 15900, path: '.' },
      ],
    };
    const config = { id: 'web-own', root: join(workspaceRoot, 'web-own') };
    assert.deepEqual(getSiblingPortCollisions(config, registry), [{ id: 'web-other', port: 12300, file: 'vite.config.ts' }]);
    assert.deepEqual(getStalePortMentions(config.root, 12300), [{ file: 'README.md', port: 21111 }]);
    mkdirSync(join(config.root, 'docs'));
    writeFileSync(join(config.root, 'docs', 'review-plan.md'), `<!-- ${OTHER_PORTS_MARKER}: a dated cross-repo plan -->\nweb-other ran on port 12200.`);
    assert.deepEqual(getStalePortMentions(config.root, 12300), [{ file: 'README.md', port: 21111 }]);
    assert.equal(getPlausibleSiteId(config.root), 'pa-shared');
    assert.deepEqual(getSharedPlausibleSiteIds(config, registry, 'pa-shared'), ['web-other']);
    assert.deepEqual(getSharedPlausibleSiteIds(config, registry, null), []);
  });
});

test('ports: every checked-out registry repo keeps to its block — strays, collisions, nested entries', () => {
  withTemporaryDirectory('kmwc-registry-ports-', (workspaceRoot) => {
    const writeRepo = (path, packageJson, files = {}) => writeFiles(join(workspaceRoot, path), { 'package.json': packageJson, ...files });
    writeRepo('web-components', {}, { Makefile: 'dev:\n\t@echo http://localhost:17300' });
    writeRepo('web-components/playground', { kmwc: { ports: { dev: 17300, image: 17310 } } });
    writeRepo('web-clean', { kmwc: { ports: { dev: 12100, image: 12110 } } });
    writeRepo('web-grid', {}, { 'playwright.config.ts': "baseURL: 'http://localhost:12200'" });
    writeRepo('showcase', { scripts: { dev: 'vite --port 5174' } });
    const registry = {
      components: [
        { id: 'web-clean', port: 12100, path: '../web-clean' },
        { id: 'web-other', port: 12200, path: '../web-other' },
        { id: 'web-grid', port: 12300, path: '../web-grid' },
        { id: 'web-components', port: 15100, path: '.' },
        { id: 'showcase', port: 16000, path: '../showcase' },
        { id: 'web-playground', port: 17300, path: 'playground' },
      ],
    };
    assert.deepEqual(getRegistryPortStrays(registry, join(workspaceRoot, 'web-components')), [
      { id: 'web-grid', port: 12200, file: 'playwright.config.ts', ownerId: 'web-other' },
      { id: 'showcase', port: 5174, file: 'package.json#scripts.dev', ownerId: null },
    ]);
  });
});

test('doctor: page CSS the kit already covers', () => {
  const kitClassNames = getKitClassNames();
  assert.ok(kitClassNames.has('pill') && kitClassNames.has('card') && !kitClassNames.has('kmwc-spotlight'));
  const page = `<style>
      .kbd { padding: 2px; }
      .pill { color: red; }
      .my-demo .pill, .tree-container { border: 0; }
      @media (max-width: 600px) { mark { color: blue; } }
    </style>
    <input type="number" style="width:5rem"> <span style="margin-left: auto"></span>
    <div style="margin-top:1rem"></div> <div style="margin-top:1rem; color: red"></div> <input style="width: 90px">`;
  const duplicates = getKitDuplicates(page, kitClassNames);
  assert.deepEqual(duplicates.map(({ found }) => found), [
    '.kbd { … }',
    '.pill { … }',
    'mark { … }',
    '<input style="width:5rem">',
    'style="margin-left: auto"',
    'style="margin-top:1rem"',
    '<input style="width: 90px">',
  ]);
  assert.deepEqual(duplicates.filter(({ found }) => found.startsWith('<input')).map(({ advice }) => advice), ['class="w-xs"', 'class="w-sm"']);
  assert.deepEqual(getKitDuplicates('.tree-container { padding: 1rem; } .card { gap: 0; }', kitClassNames, { isStylesheet: true }).map(({ found }) => found), ['.card { … }']);
});

test('doctor: hard-coded page colours — literals warn, var() fallbacks / light-dark() / fixed-colour blocks pass', () => {
  assert.equal(isHardcodedColor('background', '#fff'), true);
  assert.equal(isHardcodedColor('border', '1px solid rgb(0 0 0 / 0.1)'), true);
  assert.equal(isHardcodedColor('color', 'white'), true);
  assert.equal(isHardcodedColor('color', 'var(--kmwc-text-color, #333)'), false);
  assert.equal(isHardcodedColor('color', 'var(--a, var(--b, #333))'), false);
  assert.equal(isHardcodedColor('color', 'light-dark(#333, #eee)'), false);
  assert.equal(isHardcodedColor('background-color', 'rgb(from var(--wtv-glow) r g b / 0.2)'), false);
  assert.equal(isHardcodedColor('--demo-color', '#f00'), false);
  assert.equal(isHardcodedColor('width', '120px'), false);
  assert.equal(isHardcodedColor('font-family', '"Red Hat Text"'), false);
  const page = `<style>
      /* .old { color: #000; } */
      .search-bar,
      .status-bar { background: #f8fafc; border: 1px solid var(--kmwc-border-color); }
      @media (max-width: 600px) { .hint { color: #64748b; } }
    </style>
    <style data-kmwc-fixed-colors>.neon { background: #000; }</style>
    <span style="color: #fc8181">x</span> <span style="padding: 0">y</span>
    <b class="chip" data-kmwc-fixed-colors style="color: white; background: \${role.color}">\${count}</b>`;
  assert.deepEqual(getHardcodedColors(page).map(({ found }) => found), [
    '.search-bar, .status-bar { background: #f8fafc }',
    '.hint { color: #64748b }',
    'style="color: #fc8181"',
  ]);
  assert.deepEqual(getHardcodedColors('.swatch { color: #fff; }', { isStylesheet: true }).map(({ found }) => found), ['.swatch { color: #fff }']);
  const markedStylesheet = '/* plain */ .a { color: #111; } /* kmwc-fixed-colors: fixture */ .b { color: #222; } .c { color: #333; }';
  assert.deepEqual(getHardcodedColors(markedStylesheet, { isStylesheet: true }).map(({ found }) => found), ['.a { color: #111 }', '.c { color: #333 }']);
});

test('doctor: the CSS page scripts hand components — template literals and custom-styles; ${} values and opt-outs pass', () => {
  const page = `<script type="module">
      picker.getCustomStylesCallback = () => \`
        .holiday { color: #991b1b !important; border-color: \${accent}; }
        /* kmwc-fixed-colors: brand swatch */ .brand { background: #7c3aed; }
      \`;
      picker.label = \`Hello \${name}\`;
      grid.customStyles = \`.wg__cell { color: var(--wg-text-color, #111); }\`;
    </script>
    <script data-kmwc-fixed-colors>tree.customStyles = \`.neon { color: lime; }\`;</script>
    <web-x custom-styles=".x { background: white; }"></web-x>
    <pre><code>el.customStyles = \`.shown { color: red; }\`</code></pre>`;
  assert.deepEqual(getScriptCssTexts(page).length, 4);
  assert.deepEqual(getHardcodedColors(page).map(({ found }) => found), ['script CSS: .holiday { color: #991b1b !important }', 'script CSS: .x { background: white }']);
});

test('doctor: a literal monospace stack is the kit token — page CSS, inline styles, stylesheets; var() stacks pass', () => {
  const kitClassNames = getKitClassNames();
  const page = `<style>
      .log { font-family: 'SF Mono', Consolas, monospace; }
      .pv-badge { font: 11px ui-monospace, monospace; }
      .code { font-family: var(--kmwc-mono-font-family); }
      .themed { font-family: var(--base-font-family-mono, monospace); }
      .demo { --pg-font-family: 'Fira Code', monospace; }
    </style>
    <span style="font-family: monospace; color: inherit">x</span>`;
  assert.deepEqual(getKitDuplicates(page, kitClassNames).map(({ found }) => found), [
    ".log { font-family: 'SF Mono', Consolas, monospace }",
    '.pv-badge { font: 11px ui-monospace, monospace }',
    'style="font-family: monospace"',
  ]);
  assert.deepEqual(getKitDuplicates('.out { font-family: monospace; }', kitClassNames, { isStylesheet: true }).map(({ advice }) => advice), [
    'font-family: var(--kmwc-mono-font-family), or class="mono"',
  ]);
});

test('doctor: page stylesheets — examples-local.css and every local stylesheet a page links, never the component CSS or a CDN', async () => {
  await withTemporaryDirectory('kmwc-page-css-', (root) => {
    writeFiles(root, {
      'examples-local.css': '.a {}',
      'examples-positioning.css': '.b {}',
      'src/css/main.css': '.c {}',
      'node_modules/x/y.css': '.d {}',
    });
    const pages = [
      { file: 'examples-a.html', text: '<link rel="stylesheet" href="/src/css/main.css"><link rel="stylesheet" href="./examples-positioning.css?v=2">' },
      { file: 'examples-b.html', text: '<link href="https://cdn.example/x.css" rel="stylesheet"><link rel="stylesheet" href="node_modules/x/y.css"><link rel="preload" href="examples-gone.css"><link rel="stylesheet" href="examples-gone.css">' },
    ];
    assert.deepEqual(getPageStylesheets(root, pages), [
      { file: 'examples-local.css', text: '.a {}' },
      { file: 'examples-positioning.css', text: '.b {}' },
    ]);
  });
});

test('doctor: package.json "files" — a named path that is neither there nor gitignored; globs, exclusions and build outputs pass', async () => {
  await withTemporaryDirectory('kmwc-files-', (root) => {
    writeFiles(root, { '.gitignore': 'dist/\ncustom-elements.json\n', 'docs/usage.md': '#', 'release-notes/1.0.0.md': '#' });
    const filesEntries = ['dist', 'custom-elements.json', 'docs', 'release-notes/1.0.0.md', 'release-notes/1.1.0.md', 'README-extra.md', 'src/**/*.css', '!**/CLAUDE.md'];
    // A fresh scaffold before `git init`: nothing tells a build output from a missing file.
    assert.deepEqual(getMissingFilesEntries(root, filesEntries), []);
    execFileSync('git', ['init', '-q'], { cwd: root });
    assert.deepEqual(getMissingFilesEntries(root, filesEntries), ['release-notes/1.1.0.md', 'README-extra.md']);
  });
});

test('doctor: the newest published devkit — release vs prerelease order, a stable repo is never sent to an rc', () => {
  assert.deepEqual(['1.0.0', '1.0.0-rc18', '0.9.9', '1.0.0-rc9', '1.0.1-rc1'].sort(compareVersions), ['0.9.9', '1.0.0-rc9', '1.0.0-rc18', '1.0.0', '1.0.1-rc1']);
  assert.ok(compareVersions('^1.0.0-rc18', '1.0.0-rc19') < 0);
  assert.equal(compareVersions('~2.3.0', '2.3.0'), 0);
  assert.equal(parseVersion('file:..'), null);
  const distTags = { latest: '1.0.0-rc14', rc: '1.0.0-rc19', next: '0.9.0' };
  assert.equal(getNewestPublishedVersion(distTags, { isPrereleaseAllowed: true }), '1.0.0-rc19');
  assert.equal(getNewestPublishedVersion({ latest: '2.1.0', rc: '3.0.0-rc2' }, { isPrereleaseAllowed: false }), '2.1.0');
  assert.equal(getNewestPublishedVersion(distTags, { isPrereleaseAllowed: false }), '0.9.0');
  assert.equal(getNewestPublishedVersion(null, { isPrereleaseAllowed: true }), null);
});

test('doctor: a range below the newest published version — an rc range is sent to the final, a current or linked one is not', () => {
  const coreDistTags = { latest: '1.0.0', rc: '1.0.0-rc29' };
  assert.equal(getNewerPublishedVersion('^1.0.0-rc26', coreDistTags), '1.0.0', 'the final ^1.0.0-rc26 admits is still newer than its floor');
  assert.equal(getNewerPublishedVersion('^1.0.0', coreDistTags), null);
  assert.equal(getNewerPublishedVersion('^1.0.0', { latest: '1.0.0', rc: '1.1.0-rc01' }), null, 'a stable range is never sent to an rc');
  assert.equal(getNewerPublishedVersion('^1.0.0', { latest: '1.2.0' }), '1.2.0');
  assert.equal(getNewerPublishedVersion('file:../web-components-core', coreDistTags), null);
  assert.equal(getNewerPublishedVersion('^1.0.0', null), null, 'not on npm');
});

test('doctor: a hand-written code block that copies a live demo — id, tag, shared lines; reference snippets and opt-outs pass', () => {
  const linesOf = (page) => getCopiedDemoSnippets(page).map(({ line }) => line);

  // A copy of the demo element (by id), and a script that reaches it (by id).
  const idPage = [
    '<web-x id="picker" mode="single"></web-x>',
    '<details><summary>Show code</summary>',
    '<pre><code>&lt;web-x id="picker" mode="single"&gt;&lt;/web-x&gt;</code></pre>',
    '</details>',
    '<div class="code-block"><button class="copy-button">Copy</button>',
    "<pre>const el = document.querySelector('#picker');\nel.open();</pre></div>",
  ].join('\n');
  assert.deepEqual(getCopiedDemoSnippets(idPage), [
    { line: 2, reason: '<web-x id="picker"> is live on the page' },
    { line: 5, reason: 'targets the live #picker' },
  ]);

  // The demo's element with the id stripped: ≥ 2 valued attributes all on a live tag. A bare boolean doesn't count.
  const tagPage = '<web-x id="a" mode="range" locale="cs"></web-x>\n<web-x id="b" multiple></web-x>\n<div class="code-block"><pre>&lt;web-x mode="range" locale="cs"&gt;</pre></div>\n<div class="code-block"><pre>&lt;web-x id="other" multiple&gt;</pre></div>';
  assert.deepEqual(linesOf(tagPage), [3]);

  // Lines the page's own script repeats (comments, quotes, whitespace and `;` don't matter).
  const script = "<script type=\"module\">\n  const tree = document.querySelector('web-tree');\n  tree.nodes = [\n    { id: 1, path: '1', name: 'Root' },\n    { id: 2, path: '1.1', name: 'Child' },\n  ];\n</script>";
  const linesPage = `<web-tree></web-tree>\n<div class="code-block"><pre>tree.nodes = [\n  { id: 1, path: "1", name: "Root" },   // the root\n  { id: 2, path: "1.1", name: "Child" }\n];</pre></div>\n${script}`;
  assert.deepEqual(linesOf(linesPage), [2]);

  // A reference snippet: a data shape / API listing that mirrors no demo.
  const referencePage = `<web-tree></web-tree>\n<details><summary>Show code</summary><pre><code>el.open();\nel.scrollToValue('redis', { block: 'center' });\nel.clearSearch();</code></pre></details>\n${script}`;
  assert.deepEqual(linesOf(referencePage), []);
  // A long API listing that shares one or two option lines with a demo stays quiet too.
  const listing = Array.from({ length: 8 }, (_, index) => `  optionNumber${index}: true,`).join('\n');
  const listingPage = `<script>\nconst a = { optionNumber0: true, };\nfoo({\n  optionNumber0: true,\n  optionNumber1: true,\n});\n</script>\n<div class="code-block"><pre>create({\n${listing}\n});</pre></div>`;
  assert.deepEqual(linesOf(listingPage), []);

  // Opt-outs: the attribute on the container or the <pre>; a block inside a comment is never read.
  const optOutPage = [
    '<web-x id="picker"></web-x>',
    `<details ${SNIPPET_ATTRIBUTE}><pre>&lt;web-x id="picker"&gt;</pre></details>`,
    `<div class="code-block"><pre ${SNIPPET_ATTRIBUTE}>document.getElementById('picker')</pre></div>`,
    '<!-- <div class="code-block"><pre>&lt;web-x id="picker"&gt;</pre></div> -->',
  ].join('\n');
  assert.deepEqual(linesOf(optOutPage), []);

  // The legacy <pre class="code-block"> form (no wrapping div) is a code block too.
  assert.deepEqual(linesOf(`<web-x id="picker"></web-x>\n<pre class="code-block"><code>document.getElementById('picker').open();</code></pre>`), [2]);
  assert.deepEqual(linesOf(`<web-x id="picker"></web-x>\n<pre class="code-block" ${SNIPPET_ATTRIBUTE}>document.getElementById('picker')</pre>`), []);

  // A <kmwc-demo> page: the composer draws the code block at build time — the source has none.
  const demoPage = "<kmwc-demo>\n  <web-x id=\"picker\" mode=\"single\"></web-x>\n  <script type=\"module\" data-kmwc-show>document.getElementById('picker').open();</script>\n</kmwc-demo>";
  assert.deepEqual(linesOf(demoPage), []);
});

test('doctor: a data-language code block the composer cannot highlight (markup in its code) is reported', () => {
  const page = [
    '<div class="code-block" data-language="js"><pre><code>const a = 1 &lt; 2;</code></pre></div>',
    '<div class="code-block" data-language="js"><pre><code>// Promise<false></code></pre></div>',
    '<div class="code-block mt-1" data-language="html"><pre><span class="tag">&lt;b&gt;</span></pre></div>',
    '<div class="code-block"><pre><span class="tag">no language — left as written</span></pre></div>',
    '<!-- <div class="code-block" data-language="js"><pre><b>x</b></pre></div> -->',
    "<script>el.innerHTML = '<div class=\"code-block\" data-language=\"js\"><pre><b>x</b></pre></div>';</script>",
    '<div class="code-block" data-language="sh">npm i</div>',
  ].join('\n');
  assert.deepEqual(getUnhighlightedCodeBlocks(page), [{ line: 2, language: 'js' }, { line: 3, language: 'html' }]);
  // What the composer highlights, the check passes — and the other way round.
  for (const { line } of getUnhighlightedCodeBlocks(page)) {
    const blockHtml = page.split('\n')[line - 1];
    assert.equal(renderLanguageCodeBlocks(blockHtml, { highlightCode: () => 'HIGHLIGHTED' }), blockHtml);
  }
  assert.match(renderLanguageCodeBlocks(page.split('\n')[0], { highlightCode: () => 'HIGHLIGHTED' }), /HIGHLIGHTED/);
});

test('doctor: the loader class the installed core draws vs the one the CSS styles', () => {
  assert.equal(parseCoreLoaderSeparator('span.className = `${prefix}__loader`;'), '__');
  assert.equal(parseCoreLoaderSeparator('span.className = `${prefix}-loader`; // `${prefix}-loader-spin`'), '-');
  assert.equal(parseCoreLoaderSeparator('a.className=e+"__loader"'), '__');
  assert.equal(parseCoreLoaderSeparator('no loader here'), null);
  assert.deepEqual(
    parseStyledLoaderClasses('/* .wtv__loader */ .wtv-loader { width: var(--wtv-loader-size); } .wtv__loading-overlay .wtv-loader {} .wtv__loader-overlay {}', 'wtv'),
    [{ className: 'wtv-loader', separator: '-' }]
  );
  // The class token itself: another prefix ending in `ms`, a longer class and a dot-less name don't count.
  assert.deepEqual(parseStyledLoaderClasses('.cms-loader {} .ms__loaders {} xms__loader {} div.ms__loader:hover {}', 'ms'), [{ className: 'ms__loader', separator: '__' }]);
  withTemporaryDirectory('kmwc-loader-', (workspaceRoot) => {
    const coreRoot = join(workspaceRoot, 'node_modules', '@keenmate', 'web-components-core');
    writeFiles(coreRoot, { 'package.json': { version: '1.0.0-rc19' }, 'dist/dom/render-loader.js': 'span.className = `${prefix}__loader`;' });
    const componentRoot = join(workspaceRoot, 'web-x');
    mkdirSync(join(componentRoot, 'src', 'css'), { recursive: true });
    writeFileSync(join(componentRoot, 'src', 'css', 'loading.css'), '.x-loader { inline-size: 1em; }');
    assert.deepEqual(getCoreLoader(componentRoot), { version: '1.0.0-rc19', separator: '__' });
    assert.deepEqual(getStyledLoaderClasses(componentRoot, 'x'), [{ file: 'src/css/loading.css', className: 'x-loader', separator: '-' }]);
    const oldClass = { file: 'a.css', className: 'x-loader', separator: '-' };
    const newClass = { file: 'b.css', className: 'x__loader', separator: '__' };
    // Core draws __, the CSS still styles - → a rename to finish.
    assert.deepEqual(getLoaderClassVerdict('__', [oldClass]), { isCoreClassStyled: false, renamedClasses: [oldClass], collidingClasses: [] });
    // Core draws -, the CSS only styles __ → renamed too early.
    assert.deepEqual(getLoaderClassVerdict('-', [newClass]), { isCoreClassStyled: false, renamedClasses: [newClass], collidingClasses: [] });
    // Core draws -, the CSS styles both → the __loader is the component's own element: a collision ahead.
    assert.deepEqual(getLoaderClassVerdict('-', [oldClass, newClass]), { isCoreClassStyled: true, renamedClasses: [], collidingClasses: [newClass] });
    assert.deepEqual(getLoaderClassVerdict('__', [newClass]), { isCoreClassStyled: true, renamedClasses: [], collidingClasses: [] });
  });
});
