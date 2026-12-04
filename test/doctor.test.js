/**
 * Doctor end to end: fixture repos on disk → checkComponent() / run(). The pure helpers have
 * their own tests in checks.test.js; these cover the wiring — which finding each broken repo
 * produces, at which level, and that a healthy repo comes out clean.
 *
 * The fixture is web-doctor-fixture (prefix `dfx`, block 12100) in a test-only registry next to a
 * sibling, web-doctor-sibling (block 12200), so the registry and port checks run without touching —
 * or depending on — any real repo's entry in components.json. The rulebook is a stand-in directory whose `.checks.sh` prints what the
 * fixture's `rulebook-output.txt` says — no BlissFramework checkout needed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { getDevkitPackageJson } from '../src/providers/devkit-provider.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { MANIFEST_SCHEMA_URL } from '../src/constants.js';
import { getSyncPlan, getScriptsPlan } from '../src/cli/features/sync/sync-manager.js';
import { checkComponent } from '../src/cli/features/doctor/doctor-manager.js';
import { run } from '../src/cli/features/doctor/doctor-commands.js';
import { getBashPath } from '../src/providers/rulebook-provider.js';
import { isInsideSettledRange } from '../src/helpers/version-helpers.js';
import { getFindingLines, runQuietly, withEnvironment, withTemporaryDirectory } from './fixtures.js';

const FIXTURE_ID = 'web-doctor-fixture';
const SIBLING_ID = 'web-doctor-sibling';
const FIXTURE_REGISTRY = {
  components: [
    { id: FIXTURE_ID, kind: 'component', prefix: 'dfx', port: 12100, accent: ['#0f766e', '#134e4a'], path: `../${FIXTURE_ID}` },
    { id: SIBLING_ID, kind: 'component', prefix: 'dfs', port: 12200, accent: ['#c026d3', '#701a75'], path: `../${SIBLING_ID}` },
  ],
};
const RULEBOOK_SCRIPT = [
  '#!/usr/bin/env bash',
  'output="$1/rulebook-output.txt"',
  '[ -f "$output" ] && cat "$output"',
  'exit "$(cat "$1/rulebook-exit.txt" 2>/dev/null || echo 0)"',
  '',
].join('\n');

// The tool ranges and Node the devkit settles (C-TE-15) — read, so a bump there keeps this healthy.
const SETTLED = getDevkitPackageJson();

const HEALTHY_PACKAGE_JSON = {
  name: `@keenmate/${FIXTURE_ID}`,
  version: '1.0.0',
  type: 'module',
  files: ['dist', '!**/CLAUDE.md', '!**/.claude'],
  engines: { node: SETTLED.engines.node },
  devDependencies: { '@keenmate/web-components-devkit': '^1.0.0-rc10', vite: SETTLED.peerDependencies.vite },
  kmwc: {
    title: 'Web Doctor Fixture',
    tagline: 'A fixture for doctor.',
    prefix: 'dfx',
    ports: { dev: 12100, image: 12110 },
    examples: { canonicalOrigin: 'https://examples.web-doctor-fixture.keenmate.dev' },
    analytics: { plausibleSiteId: 'pa-doctor-fixture' },
  },
};

const HEALTHY_FILES = {
  'social.png': 'png', // kmwc social-image output; only its presence counts
  'vite.config.ts': "import { defineComponentConfig } from '@keenmate/web-components-devkit/vite';\nexport default defineComponentConfig();\n",
  'examples-basic.html': '<meta name="kmwc:title" content="Basic">\n<h2>BU01 · Hello</h2>\n<div class="card">x</div>\n',
  'src/css/fixture.css': '.dfx { --dfx-gap: 4px; gap: var(--dfx-gap); color: var(--base-text-color); }\n.dfx-loader { inline-size: 1em; }\n',
  'component-variables.manifest.json': JSON.stringify({ $schema: MANIFEST_SCHEMA_URL, prefix: 'dfx',baseVariables: [{ name: 'base-text-color' }], componentVariables: [{ name: 'dfx-gap' }] }),
  'node_modules/@keenmate/web-components-core/package.json': JSON.stringify({ name: '@keenmate/web-components-core', version: '1.0.0-rc17' }),
  'node_modules/@keenmate/web-components-core/dist/dom/render-loader.js': 'span.className = `${prefix}-loader`;\n',
};

/** A repo in a fresh workspace: healthy files + generated files + standard scripts, then `files` / `packageJson` on top. */
function createRepo(workspaceRoot, { packageJson = {}, files = {}, kmwc = {}, isSynced = true } = {}) {
  const root = join(workspaceRoot, FIXTURE_ID);
  const rulebookPath = join(workspaceRoot, 'rulebook');
  const writeFile = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const fullPackageJson = { ...HEALTHY_PACKAGE_JSON, ...packageJson, kmwc: { ...HEALTHY_PACKAGE_JSON.kmwc, ...kmwc } };
  if (packageJson.kmwc === null) delete fullPackageJson.kmwc;
  writeFile('package.json', JSON.stringify(fullPackageJson));
  for (const [path, text] of Object.entries(HEALTHY_FILES)) writeFile(path, text);

  if (isSynced && fullPackageJson.kmwc) {
    const config = getKmwcConfig(root);
    for (const planItem of getSyncPlan(config)) writeFile(planItem.path, planItem.expectedText);
    writeFile('package.json', JSON.stringify({ ...fullPackageJson, scripts: { ...getScriptsPlan(config).missingScripts, ...fullPackageJson.scripts } }));
  }
  for (const [path, text] of Object.entries(files)) {
    if (text === null) rmSync(join(root, path), { force: true });
    else writeFile(path, text);
  }

  mkdirSync(rulebookPath);
  for (const suiteName of ['readme-structure', 'naming-conventions']) writeFileSync(join(rulebookPath, `${suiteName}.checks.sh`), RULEBOOK_SCRIPT);
  return { workspaceRoot, root, rulebookPath };
}

/** checkComponent on a fixture → { errors, warnings, passes } as "[check] message" lines. */
function checkRepo(repo, { shouldCheckPackage = false, shouldRunRulebook = false, shouldCheckRegistry = false, rulebookPath = repo.rulebookPath } = {}) {
  const config = getKmwcConfig(repo.root);
  config.rulebook.path = rulebookPath;
  const results = checkComponent(config, { shouldCheckPackage, shouldRunRulebook, shouldCheckRegistry, registry: FIXTURE_REGISTRY });
  return { errors: getFindingLines(results, 'error'), warnings: getFindingLines(results, 'warning'), passes: getFindingLines(results, 'pass'), results };
}

/** Run `callback` on a fresh fixture and remove it afterwards — after the promise settles for an async callback. */
function withRepo(repoConfig, callback) {
  return withTemporaryDirectory('kmwc-doctor-', (workspaceRoot) => callback(createRepo(workspaceRoot, repoConfig)));
}

const findLine = (lines, pattern) => lines.find((line) => pattern.test(line));

test('doctor e2e: a healthy repo has no errors and no warnings — package and rulebook included', () => {
  withRepo({}, (repo) => {
    const { errors, warnings, passes } = checkRepo(repo, { shouldCheckPackage: true, shouldRunRulebook: true });
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, []);
    for (const checkName of ['config', 'dependencies', 'vite', 'legacy', 'pages', 'sync', 'registry', 'ports', 'core-loader', 'variables', 'package-contents', 'rulebook:readme-structure']) {
      assert.ok(passes.some((line) => line.startsWith(`[${checkName}]`)), `a pass for ${checkName}`);
    }
  });
});

test('isInsideSettledRange: same major, minimum no lower than the settled one', () => {
  assert.equal(isInsideSettledRange('^5.1.2', '^5.1.0'), true);
  assert.equal(isInsideSettledRange('^7.4.0', '^7.3.8'), true);
  assert.equal(isInsideSettledRange('~21.0.4', '^21.0.4'), true);
  assert.equal(isInsideSettledRange('^7.3.7', '^7.3.8'), false); // below the settled minimum
  assert.equal(isInsideSettledRange('^4.1.10', '^5.1.0'), false); // an older major
  assert.equal(isInsideSettledRange('^8.0.0', '^7.3.8'), false); // a newer major is a devkit decision first
  assert.equal(isInsideSettledRange('file:..', '^7.3.8'), false);
});

test('doctor e2e: test and build tools and Node inside the devkit ranges (C-TE-15), workspace packages too', () => {
  const files = { 'packages/web-x/package.json': JSON.stringify({ name: '@keenmate/web-x', devDependencies: { 'happy-dom': '^15.11.7', vitest: SETTLED.peerDependencies.vitest } }) };
  withRepo({ packageJson: { engines: undefined, workspaces: ['packages/*'], devDependencies: { ...HEALTHY_PACKAGE_JSON.devDependencies, vitest: '^2.1.9' } }, files }, (repo) => {
    const { errors, passes } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[dependencies\] vitest \^2\.1\.9 — the devkit settles \^5\./));
    assert.ok(findLine(errors, /^\[dependencies\] packages\/web-x: happy-dom \^15\.11\.7 — the devkit settles \^21\./));
    assert.ok(findLine(passes, /^\[dependencies\] packages\/web-x: vitest \^5\./));
    assert.ok(findLine(errors, /^\[dependencies\] engines\.node is not set — the devkit's is "/));
  });
});

test('doctor e2e: config and dependencies', () => {
  withRepo({ packageJson: { kmwc: null, devDependencies: { vite: '^5.4.0' } }, isSynced: false }, (repo) => {
    const { errors } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[config\] package\.json has no "kmwc" section/));
    assert.ok(findLine(errors, /^\[dependencies\] @keenmate\/web-components-devkit is not a devDependency/));
    assert.ok(findLine(errors, /^\[dependencies\] vite \^5\.4\.0 — the devkit settles \^7\.\d+\.\d+ \(rulebook C-TE-15\)/));
  });
  withRepo({ kmwc: { title: '', tagline: '', prefix: '', ports: {}, examples: {} } }, (repo) => {
    const { warnings } = checkRepo(repo);
    assert.ok(findLine(warnings, /^\[config\] link previews of the example site have no URL \(kmwc\.examples\.canonicalOrigin\) and no description/));
    assert.ok(findLine(warnings, /^\[config\] kmwc\.title not set/));
    assert.ok(findLine(warnings, /^\[config\] kmwc\.prefix not set/));
    assert.ok(findLine(warnings, /^\[config\] kmwc\.ports\.dev not set/));
  });
  // A published site counts its traffic; `"analytics": false` says it doesn't on purpose.
  withRepo({ kmwc: { analytics: {} } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).warnings, /^\[analytics\] the example site is published at https:\/\/examples\.web-doctor-fixture\.keenmate\.dev but counts no traffic/));
  });
  withRepo({ kmwc: { analytics: false } }, (repo) => {
    const { warnings, passes } = checkRepo(repo);
    assert.ok(!findLine(warnings, /^\[analytics\]/));
    assert.ok(findLine(passes, /^\[analytics\] analytics off on purpose/));
  });
});

test('doctor e2e: the devkit and core ranges against their newest published versions — a link passes, an unreachable registry warns', () => {
  withRepo({ packageJson: { dependencies: { '@keenmate/web-components-core': '^1.0.0-rc26' }, peerDependencies: { '@keenmate/web-components-core': '^1.0.0' } } }, (repo) => {
    withEnvironment({ npm_config_registry: 'http://127.0.0.1:9/', npm_config_fetch_retries: '0' }, () => {
      const { warnings } = checkRepo(repo, { shouldCheckRegistry: true });
      assert.ok(findLine(warnings, /^\[dependencies\] @keenmate\/web-components-devkit \^1\.0\.0-rc10 — the newest published version not checked: `npm view/));
      assert.ok(findLine(warnings, /^\[dependencies\] @keenmate\/web-components-core \^1\.0\.0 — the newest published version not checked: `npm view/), 'core is checked, through its peer range');
    });
  });
  const linkedDevDependencies = { ...HEALTHY_PACKAGE_JSON.devDependencies, '@keenmate/web-components-devkit': 'file:../web-components' };
  withRepo({ packageJson: { devDependencies: linkedDevDependencies } }, (repo) => {
    assert.ok(findLine(checkRepo(repo, { shouldCheckRegistry: true }).passes, /^\[dependencies\] @keenmate\/web-components-devkit file:\.\.\/web-components \(a local checkout\)/));
  });
});

test('doctor e2e: configs off the presets — the old UMD global is named before the switch', () => {
  const files = {
    'vite.config.ts': "export default { build: { lib: { entry: 'src/index.ts', name: 'MultiSelect' } } };\n",
    'playwright.config.ts': 'export default { use: { baseURL: "http://localhost:12100" } };\n',
  };
  withRepo({ files }, (repo) => {
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[vite\] vite\.config\.ts doesn't use the devkit preset/));
    assert.ok(findLine(errors, /^\[vite\] the UMD global is "MultiSelect" today; the preset would make it "WebDoctorFixture"/));
    assert.ok(findLine(warnings, /^\[playwright\] playwright\.config\.ts doesn't use the devkit preset/));
  });
  withRepo({ files: { 'vite.config.ts': null } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).errors, /^\[vite\] no vite\.config\.\*/));
  });
  // Every config file name Vite itself reads counts (a .mts config was reported missing).
  const presetConfig = "import { defineComponentConfig } from '@keenmate/web-components-devkit/vite';\nexport default defineComponentConfig();\n";
  withRepo({ files: { 'vite.config.ts': null, 'vite.config.mts': presetConfig } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).passes, /^\[vite\] vite\.config\.mts uses the devkit preset/));
  });
});

test('doctor e2e: legacy files and pages — helpers, boilerplate, kit duplicates, hard-coded colours', () => {
  const files = {
    'examples-shared.css': 'body {}',
    'examples-old.html': '<!doctype html><html><head><link rel="stylesheet" href="examples-shared.css"></head><body><header><a class="back-link" href="index.html">←</a></header></body></html>',
    'examples-colours.html': '<meta name="kmwc:title" content="C">\n<style>.pill { padding: 0; } .panel { background: #fff; }</style>\n<span style="color: white">x</span>\n<b data-kmwc-fixed-colors style="color: white">ok</b>',
  };
  withRepo({ files }, (repo) => {
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[legacy\] examples-shared\.css is a local copy of a devkit-owned file/));
    assert.ok(findLine(errors, /^\[pages\] examples-old\.html still references examples-shared\.css/));
    assert.ok(findLine(warnings, /^\[pages\] 1 page\(s\) repeat the head\/header boilerplate: examples-old\.html/));
    assert.ok(findLine(warnings, /^\[pages\] examples-colours\.html: 1 rule\(s\) \/ style\(s\) the kit already covers — \.pill/));
    // Two literals warn; the element carrying data-kmwc-fixed-colors doesn't.
    assert.ok(findLine(warnings, /^\[pages\] examples-colours\.html: 2 hard-coded colour\(s\) that don't follow dark mode — \.panel \{ background: #fff \}; style="color: white"$/));
  });
  // A page the examples build leaves out (kmwc.examples.excludedPages) isn't an example page to check.
  withRepo({ files: { 'examples-harness.html': files['examples-colours.html'] }, kmwc: { examples: { ...HEALTHY_PACKAGE_JSON.kmwc.examples, excludedPages: ['examples-harness.html'] } } }, (repo) => {
    assert.ok(!checkRepo(repo).warnings.some((line) => line.includes('examples-harness.html')));
  });
});

test('doctor e2e: pages — a hand-copied demo snippet warns; <kmwc-demo>, a reference snippet and the opt-out pass', () => {
  const copiedPage = '<meta name="kmwc:title" content="S">\n<h2>SN01 · Demo</h2>\n<web-x id="demo" mode="range"></web-x>\n<details><summary>Show code</summary><pre><code>&lt;web-x id="demo" mode="range"&gt;&lt;/web-x&gt;</code></pre></details>\n';
  const files = {
    'examples-copied.html': copiedPage,
    'examples-demo.html': '<meta name="kmwc:title" content="D">\n<kmwc-demo><web-x id="demo"></web-x></kmwc-demo>\n<div class="code-block"><pre>el.open();</pre></div>\n',
    'examples-opted-out.html': copiedPage.replace('<details>', '<details data-kmwc-snippet>'),
  };
  withRepo({ files }, (repo) => {
    const { warnings } = checkRepo(repo);
    const snippetWarnings = warnings.filter((line) => line.includes('hand-copied snippet'));
    assert.deepEqual(snippetWarnings, ['[pages] examples-copied.html line(s) 4: 1 hand-copied snippet(s) of a live demo (first: <web-x id="demo"> is live on the page)']);
  });
  withRepo({}, (repo) => {
    assert.ok(findLine(checkRepo(repo).passes, /^\[pages\] no hand-copied snippets of a live demo$/));
  });
});

test('doctor e2e: generated files and standard scripts', () => {
  withRepo({ files: { Makefile: 'edited\n', 'CLAUDE.md': '# CLAUDE.md\n<!-- kmwc:devkit:start — managed by `kmwc sync`, do not edit inside -->\nold\n<!-- kmwc:devkit:end -->\n' }, packageJson: { scripts: { dev: 'vite --open' } } }, (repo) => {
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[sync\] Makefile out of sync/));
    assert.ok(findLine(warnings, /^\[sync\] CLAUDE\.md devkit block out of sync/));
    assert.ok(findLine(warnings, /^\[scripts\] "dev" is "vite --open", standard is/));
  });
  withRepo({ files: { 'CLAUDE.md': '# CLAUDE.md\nno devkit block\n', Dockerfile: null } }, (repo) => {
    const { errors } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[sync\] Dockerfile missing/));
    // No block at all is worse than a stale one: an error.
    assert.ok(findLine(errors, /^\[sync\] CLAUDE\.md devkit block out of sync/));
  });
  withRepo({ isSynced: false }, (repo) => {
    assert.ok(findLine(checkRepo(repo).warnings, /^\[scripts\] missing standard scripts: /));
  });
  // The e2e scripts may add a project (touch), but the workers and test:e2e:all's projects are the preset's.
  const playwrightConfig = "import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright';\nexport default definePlaywrightConfig();\n";
  const e2eScripts = { 'test:e2e': 'playwright test --project=chromium --project=touch-chromium', 'test:e2e:all': 'playwright test --workers=4' };
  withRepo({ files: { 'playwright.config.ts': playwrightConfig }, packageJson: { scripts: e2eScripts } }, (repo) => {
    const scriptFindings = checkRepo(repo).results.filter((result) => result.checkName === 'scripts' && !result.message.startsWith('missing'));
    assert.deepEqual(scriptFindings.map(({ message }) => message), [
      '"test:e2e:all" is "playwright test --workers=4", standard is "playwright test" (every project; the preset sets the workers, Firefox ≤ 2)',
    ]);
    assert.match(scriptFindings[0].fixHint, /kmwc sync never rewrites an existing script/);
  });
});

test('doctor e2e: registry and ports — block, prefix, scripts, configs, docs, siblings', () => {
  withRepo({ kmwc: { prefix: 'xx', ports: { dev: 12200, image: 12210 } } }, (repo) => {
    const { errors } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[registry\] ports\.dev 12200 ≠ registry 12100; ports\.image 12210 ≠ registry 12110/));
    assert.ok(findLine(errors, /^\[registry\] kmwc\.prefix "xx" ≠ registry prefix "dfx"/));
  });
  const files = {
    'README.md': 'Run it: the dev server listens on port 21111.\n',
    'docs/old-plan.md': '<!-- kmwc-other-ports: a dated cross-repo plan -->\nweb-doctor-sibling ran on port 12200.\n',
    'playwright.config.ts': "import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright';\nexport default definePlaywrightConfig({ webServer: { port: 4000 } });\n",
  };
  withRepo({ files, packageJson: { scripts: { dev: 'vite --port 21111' } } }, (repo) => {
    // A sibling checkout inside this repo's block.
    mkdirSync(join(repo.workspaceRoot, SIBLING_ID));
    writeFileSync(
      join(repo.workspaceRoot, SIBLING_ID, 'package.json'),
      JSON.stringify({ name: `@keenmate/${SIBLING_ID}`, scripts: { dev: 'vite --port 12150' }, kmwc: { analytics: { plausibleSiteId: 'pa-shared' } } })
    );
    const packagePath = join(repo.root, 'package.json');
    const packageJson = JSON.parse(readFileSync(packagePath, 'utf8'));
    writeFileSync(packagePath, JSON.stringify({ ...packageJson, kmwc: { ...packageJson.kmwc, analytics: { plausibleSiteId: 'pa-shared' } } }));
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[ports\] script "dev" pins --port 21111; kmwc\.ports gives 12100/));
    assert.ok(findLine(errors, /^\[ports\] playwright\.config\.ts uses port 4000, outside this repo's block 12100–12199/));
    assert.ok(findLine(errors, /^\[ports\] web-doctor-sibling uses port 12150 \(package\.json#scripts\.dev\) — inside this repo's block/));
    assert.ok(findLine(errors, /^\[analytics\] Plausible site id pa-shared is also used by web-doctor-sibling/));
    // README warns; the marked plan doesn't.
    assert.ok(findLine(warnings, /^\[ports\] docs mention ports outside 12100–12199: README\.md 21111$/));
  });
  withRepo({ packageJson: { name: '@keenmate/web-not-registered' } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).warnings, /^\[registry\] "web-not-registered" is not in the devkit components\.json/));
  });
});

test('doctor e2e: package.json targets the library build does not emit', () => {
  withRepo({ packageJson: { main: './dist/other.umd.js' } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).errors, /^\[library\] package\.json#main → dist\/other\.umd\.js, but the library build emits dist\/web-doctor-fixture\.js/));
  });
});

test('doctor e2e: loader — a rename on the wrong side of the core bump errors, an own __loader warns', () => {
  const newCore = { 'node_modules/@keenmate/web-components-core/dist/dom/render-loader.js': 'span.className = `${prefix}__loader`;\n' };
  withRepo({ files: newCore }, (repo) => {
    assert.ok(findLine(checkRepo(repo).errors, /^\[core-loader\] src\/css\/fixture.css styles \.dfx-loader, but core 1\.0\.0-rc17 draws the default loader as <span class="dfx__loader">/));
  });
  withRepo({ files: { 'src/css/loading.css': '.dfx__loader { display: flex; min-height: 4rem; }' } }, (repo) => {
    const { errors, warnings, passes } = checkRepo(repo);
    assert.equal(findLine(errors, /^\[core-loader\]/), undefined);
    assert.ok(findLine(warnings, /^\[core-loader\] src\/css\/loading\.css styles \.dfx__loader next to core's \.dfx-loader/));
    assert.ok(findLine(passes, /^\[core-loader\] CSS styles \.dfx-loader, the class core 1\.0\.0-rc17 draws/));
  });
  // Renamed too early: the CSS styles only .dfx__loader, but the installed core still draws .dfx-loader.
  withRepo({ files: { 'src/css/fixture.css': '.dfx { gap: 4px; color: var(--base-text-color); }\n.dfx__loader { inline-size: 1em; }\n' } }, (repo) => {
    const error = checkRepo(repo).results.find((result) => result.level === 'error' && result.checkName === 'core-loader');
    assert.match(error?.message ?? '', /^src\/css\/fixture\.css styles \.dfx__loader, but core 1\.0\.0-rc17 draws the default loader as <span class="dfx-loader">/);
    assert.match(error.fixHint, /^keep \.dfx-loader until the component builds on a core that draws <prefix>__loader/);
  });
  // A library draws no loader of its own: not checked.
  withRepo({ files: newCore, kmwc: { kind: 'library' } }, (repo) => {
    assert.equal(checkRepo(repo).results.find((result) => result.checkName === 'core-loader'), undefined);
  });
});

test('doctor e2e: the variable manifest — dead entries error, undocumented ones warn, a bad source errors', () => {
  const manifest = { prefix: 'dfx', baseVariables: [{ name: 'base-text-color' }, { name: 'base-gone' }], componentVariables: [{ name: 'dfx-gap' }, { name: 'dfx-dead' }] };
  withRepo({ files: { 'component-variables.manifest.json': JSON.stringify(manifest), 'src/css/extra.css': '.dfx { padding: var(--dfx-pad); border-color: var(--base-accent-color); }' } }, (repo) => {
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[variables\] --base-\* read in CSS but missing from the manifest: --base-accent-color$/));
    assert.ok(findLine(errors, /^\[variables\] --base-\* in the manifest but not read in CSS: --base-gone$/));
    assert.ok(findLine(errors, /^\[variables\] --dfx-\* in the manifest but not in CSS: --dfx-dead$/));
    assert.ok(findLine(warnings, /^\[variables\] --dfx-\* in CSS but missing from the manifest: --dfx-pad$/));
    assert.ok(findLine(warnings, /^\[variables\] the manifest has no \$schema/));
  });
  const oldSchemaManifest = { $schema: 'https://raw.githubusercontent.com/keenmate/schemas/main/component-variables.schema.json', prefix: 'dfx', baseVariables: [{ name: 'base-text-color' }], componentVariables: [{ name: 'dfx-gap' }] };
  withRepo({ files: { 'component-variables.manifest.json': JSON.stringify(oldSchemaManifest) } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).warnings, /^\[variables\] the manifest's \$schema is https:\/\/raw\.githubusercontent\.com\/.*, not the published schema$/));
  });
  withRepo({ kmwc: { cssVariables: { sources: ['src/missing'] } } }, (repo) => {
    assert.ok(findLine(checkRepo(repo).errors, /^\[variables\] kmwc check-vars can't run: cssVariables source not found/));
  });
  withRepo({ kmwc: { cssVariables: false } }, (repo) => {
    assert.equal(checkRepo(repo).results.find((result) => result.checkName === 'variables'), undefined);
  });
});

test('doctor e2e: package contents — dev-only files that would be published', () => {
  withRepo({ packageJson: { files: ['src'] }, files: { 'src/CLAUDE.md': '# notes', 'src/index.ts': 'export {};\n' } }, (repo) => {
    assert.ok(findLine(checkRepo(repo, { shouldCheckPackage: true }).errors, /^\[package-contents\] src\/CLAUDE\.md would be published/));
  });
});

test('doctor e2e: rulebook — failures error, VALIDATION-NOTES accepts, a suite that cannot run warns', () => {
  const files = {
    'rulebook-output.txt': 'PASS C-RS-1 — fine\nFAIL C-RS-2 — README has no Install section\nFAIL C-RS-3 — no badges\n',
    'rulebook-exit.txt': '1',
    'VALIDATION-NOTES.md': '# Validation notes\n\n## C-RS-3 — badges live on the docs site\n\nC-RS-2 is mentioned in prose only.\n',
  };
  withRepo({ files }, (repo) => {
    const { errors, passes } = checkRepo(repo, { shouldRunRulebook: true });
    assert.ok(findLine(errors, /^\[rulebook:readme-structure\] C-RS-2 README has no Install section/));
    assert.ok(findLine(passes, /^\[rulebook:readme-structure\] C-RS-3 accepted deviation \(VALIDATION-NOTES\.md\): no badges/));
    assert.equal(findLine(errors, /C-RS-3/), undefined);
  });
  // A suite that never ran warns — whatever the exit code — and is never counted as a pass.
  for (const [exitCode, output] of [['2', 'usage: needs a prefix'], ['127', 'bash: C:/rulebook/x.checks.sh: No such file or directory'], ['1', 'something broke']]) {
    withRepo({ files: { 'rulebook-output.txt': `${output}\n`, 'rulebook-exit.txt': exitCode } }, (repo) => {
      const { warnings, passes } = checkRepo(repo, { shouldRunRulebook: true });
      const reasonPattern = output.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.ok(findLine(warnings, new RegExp(`^\\[rulebook:readme-structure\\] suite could not run \\(exit ${exitCode}\\): ${reasonPattern}`)), `exit ${exitCode}`);
      assert.equal(findLine(passes, /^\[rulebook:readme-structure\]/), undefined, `exit ${exitCode} is not a pass`);
    });
  }
  withRepo({ kmwc: { rulebook: { skippedChecks: ['readme-structure', 'naming-conventions'] } }, files: { 'rulebook-output.txt': 'FAIL C-RS-2 — x\n', 'rulebook-exit.txt': '1' } }, (repo) => {
    assert.equal(findLine(checkRepo(repo, { shouldRunRulebook: true }).errors, /^\[rulebook/), undefined);
  });
  withRepo({}, (repo) => {
    const { warnings } = checkRepo(repo, { shouldRunRulebook: true, rulebookPath: join(repo.workspaceRoot, 'no-rulebook') });
    assert.ok(findLine(warnings, /^\[rulebook\] rulebook not found at .*no-rulebook — rulebook checks skipped/));
  });
  withRepo({ kmwc: { kind: 'library' } }, (repo) => {
    assert.ok(findLine(checkRepo(repo, { shouldRunRulebook: true }).passes, /^\[rulebook\] library: component-only suites not run \(component-structure, css-structure/));
  });
});

test('doctor e2e: rulebook — a prefixed suite gets kmwc.prefix, an unprefixed one gets none', () => {
  // The suite scripts echo their second argument: naming-conventions is prefixed, readme-structure is not.
  const echoingScript = '#!/usr/bin/env bash\necho "FAIL C-X-1 — prefix [$2]"\nexit 1\n';
  withRepo({}, (repo) => {
    for (const suiteName of ['readme-structure', 'naming-conventions']) writeFileSync(join(repo.rulebookPath, `${suiteName}.checks.sh`), echoingScript);
    const { errors } = checkRepo(repo, { shouldRunRulebook: true });
    assert.ok(findLine(errors, /^\[rulebook:naming-conventions\] C-X-1 prefix \[dfx\]$/), errors.join('\n'));
    assert.ok(findLine(errors, /^\[rulebook:readme-structure\] C-X-1 prefix \[\]$/), errors.join('\n'));
  });
});

test('doctor e2e: run() prints the findings and exits 1 on an error, 0 when clean; --json reports counts', async () => {
  await withEnvironment({ KMWC_RULEBOOK_PATH: undefined }, async () => {
    await withRepo({ files: { 'examples-shared.css': 'body {}' } }, async (repo) => {
      process.env.KMWC_RULEBOOK_PATH = repo.rulebookPath;
      const { exitCode, output } = await runQuietly(() => run({ root: repo.root, 'no-pack': true, offline: true }, { registry: FIXTURE_REGISTRY }));
      assert.equal(exitCode, 1);
      assert.match(output, /✗ \[legacy\] examples-shared\.css is a local copy of a devkit-owned file\n {4}→ delete it/);
      assert.match(output, /✗ 1 error\(s\), 0 warning\(s\) \(--verbose lists passing checks\)/);
      assert.doesNotMatch(output, /✓ \[/, 'passes are hidden without --verbose');

      const jsonRun = await runQuietly(() => run({ root: repo.root, 'no-pack': true, offline: true, json: true }, { registry: FIXTURE_REGISTRY }));
      const report = JSON.parse(jsonRun.output);
      assert.equal(jsonRun.exitCode, 1);
      assert.deepEqual([report.id, report.errorCount, report.warningCount], [FIXTURE_ID, 1, 0]);
    });
    await withRepo({ files: { 'rulebook-output.txt': 'FAIL C-RS-3 — no badges\n', 'rulebook-exit.txt': '1', 'VALIDATION-NOTES.md': '## C-RS-3 — on the docs site\n' } }, async (repo) => {
      process.env.KMWC_RULEBOOK_PATH = repo.rulebookPath;
      const { exitCode, output } = await runQuietly(() => run({ root: repo.root, 'no-pack': true, offline: true }, { registry: FIXTURE_REGISTRY }));
      assert.equal(exitCode, 0);
      // Both stand-in suites print the same output: one accepted failure each.
      assert.match(output, /ℹ 2 rulebook failure\(s\) accepted in VALIDATION-NOTES\.md \(--verbose lists them\)/);
      const verboseRun = await runQuietly(() => run({ root: repo.root, 'no-pack': true, offline: true, verbose: true }, { registry: FIXTURE_REGISTRY }));
      assert.match(verboseRun.output, /✓ \[rulebook:readme-structure\] C-RS-3 accepted deviation/);
      assert.match(verboseRun.output, /✓ 0 error\(s\), 0 warning\(s\)$/);
    });
  });
});

test('doctor e2e: run() — warnings alone exit 0; --no-rulebook and --no-pack skip what they name', async () => {
  await withEnvironment({ KMWC_RULEBOOK_PATH: undefined }, async () => {
    // A missing Plausible site id is a warning, never an error.
    await withRepo({ kmwc: { analytics: undefined } }, async (repo) => {
      process.env.KMWC_RULEBOOK_PATH = repo.rulebookPath;
      const { exitCode, output } = await runQuietly(() => run({ root: repo.root, 'no-pack': true, offline: true }, { registry: FIXTURE_REGISTRY }));
      assert.match(output, /^⚠ \[analytics\] /m);
      assert.match(output, /✓ 0 error\(s\), 1 warning\(s\)/);
      assert.equal(exitCode, 0);
    });
    // A failing rulebook suite and a dev-only file in the package: each flag drops exactly its own error.
    const files = { 'rulebook-output.txt': 'FAIL C-RS-2 — no Install section\n', 'rulebook-exit.txt': '1', 'src/CLAUDE.md': '# notes', 'src/index.ts': 'export {};\n' };
    await withRepo({ packageJson: { files: ['src'] }, files }, async (repo) => {
      process.env.KMWC_RULEBOOK_PATH = repo.rulebookPath;
      const runDoctor = (flags) => runQuietly(() => run({ root: repo.root, offline: true, ...flags }, { registry: FIXTURE_REGISTRY }));
      const fullRun = await runDoctor({});
      assert.match(fullRun.output, /✗ \[rulebook:readme-structure\] C-RS-2/);
      assert.match(fullRun.output, /✗ \[package-contents\] src\/CLAUDE\.md would be published/);

      const noRulebookRun = await runDoctor({ 'no-rulebook': true });
      assert.doesNotMatch(noRulebookRun.output, /\[rulebook/);
      assert.match(noRulebookRun.output, /✗ \[package-contents\] src\/CLAUDE\.md would be published/);

      const noPackRun = await runDoctor({ 'no-pack': true });
      assert.doesNotMatch(noPackRun.output, /\[package-contents\]/);
      assert.match(noPackRun.output, /✗ \[rulebook:readme-structure\] C-RS-2/);

      const bareRun = await runDoctor({ 'no-rulebook': true, 'no-pack': true });
      assert.equal(bareRun.exitCode, 0, bareRun.output);
    });
  });
});

// ── monorepo (kmwc.packages) ─────────────────────────────────────────────────

const MONOREPO_PACKAGES = [
  { path: 'packages/web-doctor-fixture', kind: 'component' },
  { path: 'packages/web-doctor-fixture-core', kind: 'library' },
];
const COMPONENT_PACKAGE_FILES = {
  'packages/web-doctor-fixture/package.json': JSON.stringify({ name: '@keenmate/web-doctor-fixture', version: '1.0.0', files: ['dist', 'src'] }),
  'packages/web-doctor-fixture/src/index.ts': 'customElements.define("web-doctor-fixture", class extends HTMLElement {});\n',
  'packages/web-doctor-fixture/src/css/loading.css': '.dfx-loader { inline-size: 1em; }\n',
  'packages/web-doctor-fixture-core/package.json': JSON.stringify({ name: '@keenmate/web-doctor-fixture-core', version: '1.0.0', files: ['dist'] }),
  'packages/web-doctor-fixture-core/src/index.ts': 'export const store = {};\n',
};
const MONOREPO_CONFIG = {
  packageJson: { private: true, workspaces: ['packages/*'] },
  kmwc: { packages: MONOREPO_PACKAGES, cssVariables: false },
};

test('doctor e2e: monorepo — each package is packed and checked for its kind, the repo-wide suites run once at the root', () => {
  const files = {
    ...COMPONENT_PACKAGE_FILES,
    // The root has no component CSS of its own — the loader class must be found in the package.
    'src/css/fixture.css': null,
    // A leak in the component package; the private root (no "files") would leak everything but is never packed.
    'packages/web-doctor-fixture/src/CLAUDE.md': '# notes',
    'packages/web-doctor-fixture/rulebook-output.txt': 'FAIL C-NC-8 — 3 class(es) don\'t follow BEM\n',
    'packages/web-doctor-fixture/rulebook-exit.txt': '1',
    'rulebook-output.txt': 'FAIL C-PC-4 — canonical bullets differ\n',
    'rulebook-exit.txt': '1',
  };
  withRepo({ ...MONOREPO_CONFIG, files }, (repo) => {
    writeFileSync(join(repo.rulebookPath, 'publish-command.checks.sh'), readFileSync(join(repo.rulebookPath, 'readme-structure.checks.sh'), 'utf8'));
    const { errors, warnings, passes } = checkRepo(repo, { shouldCheckPackage: true, shouldRunRulebook: true });

    // The root isn't a listed package, so it isn't packed (its missing "files" would "leak" everything).
    assert.equal(findLine([...errors, ...passes], /^\[package-contents\] (?!packages\/)/), undefined, 'the root is not packed');
    assert.ok(findLine(errors, /^\[package-contents\] packages\/web-doctor-fixture\/src\/CLAUDE\.md would be published/));
    assert.ok(findLine(passes, /^\[package-contents\] packages\/web-doctor-fixture-core: \d+ packed file\(s\), no dev-only files$/));
    assert.equal(errors.filter((line) => line.startsWith('[package-contents]')).length, 1, 'only the real leak');

    // Package suites run inside each package, named after it; the repo-wide ones once at the root.
    assert.ok(findLine(errors, /^\[rulebook:naming-conventions@packages\/web-doctor-fixture\] C-NC-8 3 class\(es\)/));
    assert.ok(findLine(passes, /^\[rulebook:naming-conventions@packages\/web-doctor-fixture-core\] all auto checks pass$/));
    assert.ok(findLine(passes, /^\[rulebook@packages\/web-doctor-fixture-core\] library: component-only suites not run/));
    assert.ok(findLine(errors, /^\[rulebook:publish-command\] C-PC-4 canonical bullets differ$/));
    assert.equal(findLine([...errors, ...passes], /^\[rulebook:publish-command@/), undefined, 'publish-command is not run per package');

    // The loader check reads the component package's CSS (core is found up the tree), not the core library's.
    assert.ok(findLine(passes, /^\[core-loader\] CSS styles \.dfx-loader, the class core 1\.0\.0-rc17 draws/));
    assert.ok(findLine(passes, /^\[workspace\] kmwc\.packages lists every workspace package/));
    assert.deepEqual(warnings, []);
  });
});

test('doctor e2e: monorepo — an unlisted workspace package warns, a listed path that does not exist errors', () => {
  withRepo({ packageJson: MONOREPO_CONFIG.packageJson, kmwc: { cssVariables: false }, files: COMPONENT_PACKAGE_FILES }, (repo) => {
    const { warnings, errors, passes } = checkRepo(repo, { shouldCheckPackage: true });
    // Without kmwc.packages the root is the package — a private workspace root isn't packed.
    assert.ok(findLine(passes, /^\[package-contents\] private workspace root — never published, contents not checked$/));
    assert.equal(findLine(errors, /^\[package-contents\]/), undefined);
    assert.ok(findLine(warnings, /^\[workspace\] npm workspaces \(packages\/web-doctor-fixture, packages\/web-doctor-fixture-core\) but no kmwc\.packages — doctor checks the root as the package$/));
  });
  withRepo({ ...MONOREPO_CONFIG, kmwc: { ...MONOREPO_CONFIG.kmwc, packages: [MONOREPO_PACKAGES[0], { path: 'packages/web-gone', kind: 'library' }] }, files: COMPONENT_PACKAGE_FILES }, (repo) => {
    const { errors, warnings } = checkRepo(repo);
    assert.ok(findLine(errors, /^\[workspace\] kmwc\.packages lists packages\/web-gone, which has no package\.json$/));
    assert.ok(findLine(warnings, /^\[workspace\] workspace package packages\/web-doctor-fixture-core is not in kmwc\.packages/));
  });
  assert.throws(() => getKmwcConfig(undefined, { packageJson: { name: 'x', kmwc: { packages: [{ path: 'packages/a', kind: 'widget' }] } } }), /kmwc\.packages: .* needs a "path" and a "kind" \(component \| library\)/);
  assert.throws(() => getKmwcConfig(undefined, { packageJson: { name: 'x', kmwc: { packages: [] } } }), /expected a non-empty array/);
  assert.deepEqual(getKmwcConfig('/repo', { packageJson: { name: 'x', kmwc: { kind: 'library' } } }).packages.map(({ path, kind }) => [path, kind]), [['.', 'library']]);
});

test("doctor: the rulebook runs on Git for Windows' bash, never a bare `bash` that may be WSL's", () => {
  const gitBash = join('C:\\Program Files\\Git', 'bin', 'bash.exe');
  const isExistingFile = (path) => path === gitBash;
  // Found from Git's PATH entry, even when WSL's System32 bash comes first.
  assert.equal(getBashPath({ platform: 'win32', env: { PATH: 'C:\\Windows\\system32;C:\\Program Files\\Git\\cmd' }, isExistingFile }), gitBash);
  // Found from the install root when PATH has no Git entry.
  assert.equal(getBashPath({ platform: 'win32', env: { PATH: 'C:\\Windows\\system32', ProgramFiles: 'C:\\Program Files' }, isExistingFile }), gitBash);
  // KMWC_BASH wins; elsewhere, and with no Git found, plain bash.
  assert.equal(getBashPath({ platform: 'win32', env: { KMWC_BASH: 'D:\\tools\\bash.exe', PATH: 'C:\\Program Files\\Git\\cmd' }, isExistingFile }), 'D:\\tools\\bash.exe');
  assert.equal(getBashPath({ platform: 'linux', env: { PATH: '/usr/bin' }, isExistingFile }), 'bash');
  assert.equal(getBashPath({ platform: 'win32', env: { PATH: 'C:\\Windows\\system32' }, isExistingFile: () => false }), 'bash');
});
