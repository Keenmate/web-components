#!/usr/bin/env node
/**
 * Maintainer script (not shipped): the mechanical part of moving a component's e2e suite onto the
 * rulebook's testing.md shape (D-TE-4, steps 2–3). Run from the devkit checkout:
 *
 *     node scripts/migrate-e2e.mjs --root ../web-treeview [--dry-run]
 *
 * It rewrites only test/*.html and e2e/*.spec.ts — never CHANGELOG or docs:
 * - every fixture page imports the devkit's /fixtures module after its last import, calls
 *   ensureFixtureHooks() first when it has hooks, and markFixtureReady() at the end of its module
 *   script (after `whenDefined().then(…)` setups and top-level awaits — both run before it);
 * - `window.__x` → `window.fixture.x` in pages; `(window as any).__x` and, behind
 *   `const w = window as any`, `w.__x` → `.fixture.x` in specs;
 * - `const PAGE = '/test/x.html'` → `'x'`, `page.goto(PAGE)` / `page.goto('/test/x.html')` →
 *   `loadFixture(page, …)`, with loadFixture added to the `./fixtures` import.
 * Then it lists what needs a person (multiselect's migration hit each of these):
 * hooks under a reserved key (events / calls / clipboard / kit), classic scripts and init scripts
 * that write hooks before window.fixture exists, hand-written event logs (→ attachEventRecorder),
 * fixed sleeps (C-TE-6), local page-error guards and contrast maths (C-TE-7).
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FIXTURES_IMPORT = '@keenmate/web-components-devkit/fixtures';
const RESERVED_KEYS = ['events', 'calls', 'clipboard', 'kit'];

const argv = process.argv.slice(2);
const rootIndex = argv.indexOf('--root');
if (rootIndex < 0 || !argv[rootIndex + 1]) {
  console.error('usage: node scripts/migrate-e2e.mjs --root <component checkout> [--dry-run]');
  process.exit(1);
}
const root = resolve(argv[rootIndex + 1]);
const isDryRun = argv.includes('--dry-run');
const followUps = [];

function addFollowUp(file, line, text) {
  followUps.push(`${file}${line ? `:${line}` : ''}  ${text}`);
}

function getLineNumber(text, index) {
  return text.slice(0, index).split('\n').length;
}

/** Compared without line endings (a working copy can mix them); written with the file's first one. */
function writeIfChanged(file, original, text, newline) {
  if (text === original.replace(/\r\n/g, '\n')) return false;
  if (!isDryRun) writeFileSync(file, text.replace(/\n/g, newline));
  return true;
}

/** Is `index` inside a comment (a `//` before it on its line, or a `*` / `/*` comment line)? */
function isCommentLine(text, index) {
  const lineStart = text.lastIndexOf('\n', index) + 1;
  const linePrefix = text.slice(lineStart, index);
  return /^\s*(\*|\/\*)/.test(linePrefix) || linePrefix.includes('//');
}

function listFiles(directory, suffix) {
  return existsSync(directory) ? readdirSync(directory).filter((name) => name.endsWith(suffix)) : [];
}

function migratePage(name) {
  const file = join(root, 'test', name);
  const original = readFileSync(file, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  let html = original.replace(/\r\n/g, '\n');
  const label = `test/${name}`;

  if (!html.includes('markFixtureReady')) {
    const moduleStart = html.indexOf('<script type="module">');
    if (moduleStart < 0) {
      addFollowUp(label, 0, 'no module script — add one that imports the fixtures module and calls markFixtureReady()');
    } else {
      const moduleEnd = html.indexOf('</script>', moduleStart);
      let body = html.slice(moduleStart, moduleEnd);
      const imports = [...body.matchAll(/^[ \t]*import\b[^\n]*;[ \t]*$/gm)];
      const lastImport = imports.at(-1);
      if (!lastImport) {
        addFollowUp(label, getLineNumber(html, moduleStart), 'module script without an import — wire markFixtureReady() by hand');
      } else {
        const usesHooks = /window\.__[a-zA-Z]/.test(body);
        const indent = (body.match(/\n([ \t]+)\S/) ?? [undefined, '        '])[1];
        const names = usesHooks ? 'ensureFixtureHooks, markFixtureReady' : 'markFixtureReady';
        let insertion = `\n${indent}import { ${names} } from '${FIXTURES_IMPORT}';`;
        if (usesHooks) insertion += `\n\n${indent}ensureFixtureHooks();`;
        const insertAt = lastImport.index + lastImport[0].length;
        body = body.slice(0, insertAt) + insertion + body.slice(insertAt);
        body = `${body.replace(/\s*$/, '')}\n\n${indent}markFixtureReady();\n${indent.slice(0, Math.max(0, indent.length - 4))}`;
        html = html.slice(0, moduleStart) + body + html.slice(moduleEnd);
      }
    }
  }

  // Classic scripts run before the module: window.fixture doesn't exist there yet.
  for (const match of html.matchAll(/<script(?![^>]*type="module")[^>]*>([\s\S]*?)<\/script>/g)) {
    if (/window\.__[a-zA-Z]/.test(match[1])) {
      addFollowUp(label, getLineNumber(html, match.index), 'classic script writes a hook — use (window.fixture ??= {}).x = …');
    }
  }
  html = html.replace(/window\.__([a-zA-Z])/g, 'window.fixture.$1');

  for (const key of RESERVED_KEYS) {
    for (const match of html.matchAll(new RegExp(`window\\.fixture\\.${key}\\s*=`, 'g'))) {
      addFollowUp(label, getLineNumber(html, match.index), `writes window.fixture.${key} — reserved for the devkit; rename (or use the recorder)`);
    }
  }
  for (const match of html.matchAll(/addEventListener\(\s*['"][\w-]+['"]\s*,[^\n]*(fixture\.|log|push\()/g)) {
    addFollowUp(label, getLineNumber(html, match.index), 'hand-written event log — attachEventRecorder(element, names, { mapDetail })');
  }

  return writeIfChanged(file, original, html, newline);
}

function migrateSpec(name) {
  const file = join(root, 'e2e', name);
  const original = readFileSync(file, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  let text = original.replace(/\r\n/g, '\n');
  const label = `e2e/${name}`;

  text = text.replace(/\(window as any\)\.__([a-zA-Z])/g, '(window as any).fixture.$1');
  if (/const w = window as any;/.test(text)) text = text.replace(/\bw\.__([a-zA-Z])/g, 'w.fixture.$1');

  const pageConstants = [];
  text = text.replace(/const ([A-Z_]+) = '\/test\/([\w-]+)\.html([^']*)';/g, (_, constant, area, suffix) => {
    pageConstants.push(constant);
    return `const ${constant} = '${area}${suffix}';`;
  });
  for (const constant of pageConstants) {
    text = text.replace(new RegExp(`(\\w+)\\.goto\\(${constant}\\)`, 'g'), `loadFixture($1, ${constant})`);
  }
  text = text.replace(/(\w+)\.goto\('\/test\/([\w-]+)\.html([^']*)'\)/g, `loadFixture($1, '$2$3')`);
  if (text.includes('loadFixture(') && !/import \{[^}]*\bloadFixture\b/.test(text)) {
    text = text.replace(/import \{ ([^}]*) \} from '\.\/fixtures';/, (_, names) => `import { ${names}, loadFixture } from './fixtures';`);
  }

  for (const match of text.matchAll(/\b__[a-z]\w*/g)) {
    if (match[0] === '__proto__' || isCommentLine(text, match.index)) continue;
    addFollowUp(label, getLineNumber(text, match.index), `${match[0]} left — a cast or alias the script didn't recognise`);
  }
  for (const match of text.matchAll(/addInitScript\(/g)) {
    const block = text.slice(match.index, match.index + 600);
    if (/fixture\./.test(block)) addFollowUp(label, getLineNumber(text, match.index), 'init script writes a hook before window.fixture exists — attachFixtureInitScript');
  }
  for (const match of text.matchAll(/goto\((?!['"`]\/examples)[^)]*\/test\//g)) {
    addFollowUp(label, getLineNumber(text, match.index), 'navigation to /test/ left — loadFixture');
  }
  for (const match of text.matchAll(/waitForTimeout\(|new Promise[^;\n]*setTimeout\(/g)) {
    addFollowUp(label, getLineNumber(text, match.index), 'fixed sleep — state wait, waitForAnimations, expectUnchanged or page.clock (C-TE-6)');
  }
  for (const match of text.matchAll(/\.on\(\s*['"]pageerror['"]|function\s+(relativeLuminance|contrastRatio|compositeOver|parseColor)\b/g)) {
    addFollowUp(label, getLineNumber(text, match.index), 'local copy of a shared helper (C-TE-7)');
  }
  for (const match of text.matchAll(/addEventListener\(\s*['"][\w-]+['"][^\n]*push\(/g)) {
    addFollowUp(label, getLineNumber(text, match.index), 'hand-written event log in a spec — attachEventRecorder(locator | page, names)');
  }

  return writeIfChanged(file, original, text, newline);
}

const changedPages = listFiles(join(root, 'test'), '.html').filter(migratePage);
const changedSpecs = listFiles(join(root, 'e2e'), '.spec.ts').filter(migrateSpec);

console.log(`${isDryRun ? 'would change' : 'changed'}: ${changedPages.length} page(s), ${changedSpecs.length} spec(s)`);
if (followUps.length) {
  console.log(`\nneeds a person (${followUps.length}):`);
  for (const followUp of followUps) console.log(`  ${followUp}`);
}
console.log('\nnot done here: e2e/fixtures.ts (extend the devkit base test), the config\'s projects / *.touch.spec.ts, the scripts — then kmwc doctor.');
