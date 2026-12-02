// What `kmwc sync` writes: the templates, the CLAUDE.md block, the sync plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderTemplate } from '../src/helpers/template.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { getSyncPlan, getTemplateVariables, updateClaudeBlock, CLAUDE_BLOCK_START, CLAUDE_BLOCK_END, GENERATED_MARK } from '../src/cli/features/sync/sync-manager.js';
import { createPackageJson, getPlaygroundConfig, withTemporaryDirectory } from './fixtures.js';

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
