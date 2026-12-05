// What `kmwc sync` writes: the templates, the CLAUDE.md block, the sync plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderTemplate } from '../src/helpers/template.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { getSyncPlan, getTemplateVariables, updateClaudeBlock, CLAUDE_BLOCK_START, CLAUDE_BLOCK_END, GENERATED_MARK } from '../src/cli/features/sync/sync-manager.js';
import { mapToDedentedText } from '../src/helpers/text.js';
import { getBashPath } from '../src/providers/rulebook-provider.js';
import { createPackageJson, getPlaygroundConfig, withTemporaryDirectory, writeFiles } from './fixtures.js';

test('templates: every placeholder resolves, Makefile recipes use tabs, publish is gated', () => {
  const variables = getTemplateVariables(getKmwcConfig('/x', { packageJson: createPackageJson({ ports: { dev: 14000 } }) }));
  for (const templateName of readdirSync(join(DEVKIT_ROOT, 'templates')).filter((fileName) => fileName.endsWith('.tmpl'))) {
    const renderedText = renderTemplate(readFileSync(join(DEVKIT_ROOT, 'templates', templateName), 'utf8'), variables);
    assert.ok(!/\{\{[A-Z_]+\}\}/.test(renderedText), `${templateName} has unresolved placeholders`);
    assert.ok(renderedText.includes(GENERATED_MARK), `${templateName} lacks the generated header`);
  }
  const makefileText = renderTemplate(readFileSync(join(DEVKIT_ROOT, 'templates', 'Makefile.tmpl'), 'utf8'), variables);
  assert.match(makefileText, /^help: .*\n\t@echo/m);
  assert.ok(!/^ {2,}(npm|npx|@|\$\(|-@)/m.test(makefileText), 'a recipe line is indented with spaces');
  assert.match(makefileText, /DEV_PORT\s+:= 14000/);
  assert.match(makefileText, /^publish:.*\n\tnpx kmwc check-release --tag latest/m);
  assert.match(makefileText, /^publish-rc:.*\n\tnpx kmwc check-release --tag rc/m);
});

test('templates: monorepo package.json paths copy into their directories', () => {
  const config = getKmwcConfig('/x', { packageJson: createPackageJson({ image: { packageJsonPaths: ['package.json', 'packages/a/package.json'] } }) });
  assert.equal(getTemplateVariables(config).COPY_PACKAGE_JSONS, 'COPY package.json ./\nCOPY packages/a/package.json packages/a/');
});

test('CLAUDE.md block: inserted after the H1, replaced in place, idempotent', () => {
  const originalText = '# CLAUDE.md\n\nExisting guidance.\n';
  const updatedText = updateClaudeBlock(originalText);
  assert.ok(updatedText.startsWith('# CLAUDE.md\n\n' + CLAUDE_BLOCK_START));
  assert.ok(updatedText.includes('Existing guidance.'));
  assert.equal(updateClaudeBlock(updatedText), updatedText);

  const staleText = updatedText.replace(/Shared infrastructure/, 'OLD TEXT');
  assert.equal(updateClaudeBlock(staleText), updatedText);
  assert.ok(updateClaudeBlock(null).includes(CLAUDE_BLOCK_END));
});

test('sync plan: playground is in sync', () => {
  const driftedPaths = getSyncPlan(getPlaygroundConfig())
    .filter((planItem) => planItem.isChanged)
    .map((planItem) => planItem.path);
  assert.deepEqual(driftedPaths, []);
});

test('scaffold CSS never selects the host page: no universal or bare element selectors', () => {
  // The component stylesheet also reaches the page (index.ts imports it for the
  // FOUC rule), in a layer that beats @layer kmwc — an unscoped `*` or `input`
  // rule restyles every page. Allowed: :host…, the component tag, prefixed classes.
  const cssDirectories = ['templates/new/src/css', 'templates/new-minimal/src/css', 'playground/src/css'];
  for (const directory of cssDirectories) {
    for (const fileName of readdirSync(join(DEVKIT_ROOT, directory))) {
      const cssText = readFileSync(join(DEVKIT_ROOT, directory, fileName), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replaceAll('{{TAG}}', 'web-tag')
        .replace(/\{\{[A-Z_]+\}\}/g, 'x');
      for (const [, prelude] of cssText.matchAll(/([^{};]+)\{/g)) {
        const selectorList = prelude.trim();
        if (/^@|^(from|to|\d+%)/.test(selectorList)) continue;
        for (const selector of selectorList.split(',').map((part) => part.trim())) {
          const isPageWide = /^(\*|[a-z][a-z0-9]*)(?![-a-z0-9])/.test(selector);
          assert.ok(!isPageWide, `${directory}/${fileName}: "${selector}" reaches the host page`);
        }
      }
    }
  }
});

test('sync plan: a CRLF checkout of in-sync files is not drift (Windows, core.autocrlf)', () => {
  withTemporaryDirectory('kmwc-sync-crlf-', (root) => {
    const playgroundConfig = getPlaygroundConfig();
    writeFileSync(join(root, 'package.json'), JSON.stringify(playgroundConfig.packageJson));
    for (const planItem of getSyncPlan(playgroundConfig)) {
      writeFileSync(join(root, planItem.path), planItem.currentText.replace(/\n/g, '\r\n'));
    }
    assert.deepEqual(getSyncPlan(getKmwcConfig(root)).filter((planItem) => planItem.isChanged).map((planItem) => planItem.path), []);
  });
});

test('sync plan: kmwc.sync.skippedFiles leaves a file out; .gitignore gains only what is missing, under # kmwc', () => {
  const packageJson = createPackageJson({ sync: { skippedFiles: ['Makefile'] } });
  withTemporaryDirectory('kmwc-sync-plan-', (root) => {
    writeFileSync(join(root, '.gitignore'), 'node_modules/\ndist-examples\n'); // no trailing slash: still counts
    const planItems = getSyncPlan(getKmwcConfig(root, { packageJson }));
    assert.ok(!planItems.some((planItem) => planItem.path === 'Makefile'), 'a skipped file is not in the plan');
    assert.ok(planItems.some((planItem) => planItem.path === 'Dockerfile'));
    const gitignoreItem = planItems.find((planItem) => planItem.path === '.gitignore');
    assert.equal(gitignoreItem.isChanged, true);
    assert.equal(gitignoreItem.expectedText, 'node_modules/\ndist-examples\n# kmwc\n.makefile.env\n');
    writeFileSync(join(root, '.gitignore'), gitignoreItem.expectedText);
    assert.equal(getSyncPlan(getKmwcConfig(root, { packageJson })).find((planItem) => planItem.path === '.gitignore').isChanged, false);
  });
});

const RELEASE_WORKFLOW_PATH = '.github/workflows/release.yml';
const getReleaseWorkflowText = (config) => getSyncPlan(config).find((planItem) => planItem.path === RELEASE_WORKFLOW_PATH)?.expectedText;

test('release workflow: a published repo gets it — tag push and a by-hand run for an old tag, its notes, its npm page', () => {
  const workflowText = getReleaseWorkflowText(getKmwcConfig('/x', { packageJson: createPackageJson() }));
  assert.ok(workflowText.includes(GENERATED_MARK));
  assert.match(workflowText, /^ {4}tags: \['v\*'\]$/m);
  assert.match(workflowText, /^ {2}workflow_dispatch:\n {4}inputs:\n {6}tag:\n/m, 'an already pushed tag can be released by hand');
  assert.match(workflowText, /^ {6}TAG: \$\{\{ inputs\.tag \|\| github\.ref_name \}\}$/m);
  assert.match(workflowText, /NOTES_FILE="release-notes\/\$\{VERSION\}\.md"/);
  assert.match(workflowText, /npmjs\.com\/package\/@keenmate\/web-sample\/v\/%s/);
  assert.match(workflowText, /^ {10}name: '@keenmate\/web-sample \$\{\{ env\.TAG \}\}'$/m, 'quoted: a YAML value cannot start with @');
  assert.match(workflowText, /prerelease: \$\{\{ contains\(env\.TAG, '-'\) \}\}/);
  assert.equal(getReleaseWorkflowText(getKmwcConfig('/x', { packageJson: createPackageJson({ sync: { skippedFiles: [RELEASE_WORKFLOW_PATH] } }) })), undefined, 'skippedFiles leaves it out');
  assert.equal(getReleaseWorkflowText(getPlaygroundConfig()), undefined, 'a private package publishes nothing, so no release');
});

test('release workflow: a monorepo releases the package that ships its notes, from that package\'s folder', () => {
  withTemporaryDirectory('kmwc-sync-release-', (root) => {
    writeFiles(root, {
      'packages/web-x-core/package.json': { name: '@keenmate/web-x-core', version: '1.0.0', files: ['dist'] },
      'packages/web-x/package.json': { name: '@keenmate/web-x', version: '1.0.0', files: ['dist', 'release-notes/1.0.0.md'] },
    });
    const packageJson = { name: 'web-x-monorepo', private: true, kmwc: { packages: [{ path: 'packages/web-x-core', kind: 'library' }, { path: 'packages/web-x', kind: 'component' }] } };
    const workflowText = getReleaseWorkflowText(getKmwcConfig(root, { packageJson }));
    assert.match(workflowText, /NOTES_FILE="packages\/web-x\/release-notes\/\$\{VERSION\}\.md"/);
    assert.match(workflowText, /"CHANGELOG\.md" > release-body\.md/, 'the CHANGELOG stays at the root');
    assert.match(workflowText, /name: '@keenmate\/web-x \$\{\{ env\.TAG \}\}'/);
  });
});

test('release workflow: its script takes the notes, else the CHANGELOG section, else fails; a non-version tag fails', () => {
  const workflowText = getReleaseWorkflowText(getKmwcConfig('/x', { packageJson: createPackageJson() }));
  const releaseTextScript = mapToDedentedText(workflowText.match(/name: Release text from the release notes\n {8}run: \|\n((?: {10}.*\n)+)/)[1]);
  const changelogText = '# Changelog\n\n## [1.1.0] - 2026-12-05 [PUBLISHED]\n\n### Fixed\n\n- the fix\n\n## [1.0.0] - 2026-11-01 [PUBLISHED]\n\n- older\n';
  const runScript = (root, tag) => spawnSync(getBashPath(), ['-c', releaseTextScript], { cwd: root, env: { ...process.env, TAG: tag }, encoding: 'utf8' });
  withTemporaryDirectory('kmwc-release-text-', (root) => {
    writeFiles(root, { 'release-notes/1.2.0-rc01.md': '# Notes 1.2.0-rc01\n', 'CHANGELOG.md': changelogText });
    assert.equal(runScript(root, 'v1.2.0-rc01').status, 0);
    assert.equal(readFileSync(join(root, 'release-body.md'), 'utf8'), '# Notes 1.2.0-rc01\n\n---\n\nnpm: https://www.npmjs.com/package/@keenmate/web-sample/v/1.2.0-rc01\n');
    assert.equal(runScript(root, 'v1.1.0').status, 0);
    assert.match(readFileSync(join(root, 'release-body.md'), 'utf8'), /^\n### Fixed\n\n- the fix\n\n\n---\n/, 'only that section');
    const missing = runScript(root, 'v9.9.9');
    assert.notEqual(missing.status, 0);
    assert.match(missing.stdout, /::error::No release-notes\/9\.9\.9\.md and no '## \[9\.9\.9\]' section in CHANGELOG\.md/);
    assert.notEqual(runScript(root, 'nightly').status, 0, 'not a version tag');
  });
});
