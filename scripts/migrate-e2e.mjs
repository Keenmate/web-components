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
 * - the same for per-repo page globals (`window.tree = …`, `window.make = …`): every name a page
 *   assigns on `window` — besides the platform's and the library's (NON_HOOK_GLOBALS) — moves
 *   under window.fixture in pages, specs and the code strings specs evaluate; pages that now use
 *   window.fixture call ensureFixtureHooks() first;
 * - page constants (`'area'`) used as `goto(PAGE + query)` / ``goto(`${PAGE}…`)`` → loadFixture;
 * Running it again changes nothing.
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
/** The type in `(window as unknown as T)`: a named type or a literal, one level of nesting deep. */
const CAST_TYPE = '(?:\\w+|\\{(?:[^{}]|\\{[^{}]*\\})*\\})';
/** `window.x = …` in a page that is the platform's or the library's, not a page hook. */
const NON_HOOK_GLOBALS = new Set([
  'fixture', 'components', 'location', 'name', 'onerror', 'onload', 'onunhandledrejection', 'requestIdleCallback',
  'requestAnimationFrame', 'scrollTo', 'scrollBy', 'matchMedia', 'open', 'alert', 'confirm', 'prompt', 'fetch',
  'setTimeout', 'setInterval', 'getComputedStyle', 'dispatchEvent', 'addEventListener', 'removeEventListener',
  'ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'customElements',
  // Element properties: a callback parameter named `window` (core's virtual window) is no global.
  'innerHTML', 'textContent', 'innerText', 'className', 'hidden',
]);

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

/** A static import (`import('…')` is code), through its module specifier — `import {` may span lines. */
const IMPORT_STATEMENT = String.raw`import\s+(?!\()[^;'"]*?['"][^'"\n]+['"][ \t]*;?[ \t]*$`;

function listFiles(directory, suffix) {
  return existsSync(directory) ? readdirSync(directory).filter((name) => name.endsWith(suffix)) : [];
}

/** The page modules the pages import: test/*.js and test/*.ts (core writes them in TS), not .d.ts. */
function listPageModules() {
  const directory = join(root, 'test');
  return [...listFiles(directory, '.js'), ...listFiles(directory, '.ts').filter((name) => !name.endsWith('.d.ts'))];
}

function migratePage(name) {
  const file = join(root, 'test', name);
  const original = readFileSync(file, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  let html = original.replace(/\r\n/g, '\n');
  const label = `test/${name}`;

  if (!html.includes('markFixtureReady')) {
    const moduleStart = html.indexOf('<script type="module">');
    // The component's own `<script type="module" src="…">` (the last one: it runs after the page's
    // inline modules) becomes an inline module that imports it and marks the page ready — when no
    // inline module has an import to hang the call on.
    const externalModule = [...html.matchAll(/^([ \t]*)<script type="module" src="([^"]+)"><\/script>/gm)].at(-1);
    const inlineBody = moduleStart < 0 ? '' : html.slice(moduleStart, html.indexOf('</script>', moduleStart));
    const isInlineWireable = moduleStart >= 0 && (new RegExp(`^[ \t]*${IMPORT_STATEMENT}`, 'm').test(inlineBody) || /window\.__[a-zA-Z]/.test(inlineBody));
    if (externalModule && !isInlineWireable) {
      const [tag, indent, source] = externalModule;
      const inner = `${indent}    `;
      const inlineModule = [
        `${indent}<script type="module">`,
        `${inner}import { markFixtureReady } from '${FIXTURES_IMPORT}';`,
        `${inner}import '${source}';`,
        '',
        `${inner}markFixtureReady();`,
        `${indent}</script>`,
      ].join('\n');
      html = html.slice(0, externalModule.index) + inlineModule + html.slice(externalModule.index + tag.length);
    } else if (moduleStart < 0) {
      addFollowUp(label, 0, 'no module script — add one that imports the fixtures module and calls markFixtureReady()');
    } else {
      const moduleEnd = html.indexOf('</script>', moduleStart);
      let body = html.slice(moduleStart, moduleEnd);
      // Static imports only (`import('…')` is code); with hooks, the fixtures import and
      // ensureFixtureHooks() go first — code before the page's imports may already use a hook.
      const imports = [...body.matchAll(new RegExp(`^[ \t]*${IMPORT_STATEMENT}`, 'gm'))];
      const lastImport = imports.at(-1);
      const semicolon = !lastImport || lastImport[0].trimEnd().endsWith(';') ? ';' : ''; // the page's style
      const usesHooks = /window\.__[a-zA-Z]/.test(body);
      if (!lastImport && !usesHooks) {
        addFollowUp(label, getLineNumber(html, moduleStart), 'module script without an import — wire markFixtureReady() by hand');
      } else {
        const indent = (body.match(/\n([ \t]+)\S/) ?? [undefined, '        '])[1];
        const names = usesHooks ? 'ensureFixtureHooks, markFixtureReady' : 'markFixtureReady';
        let insertion = `\n${indent}import { ${names} } from '${FIXTURES_IMPORT}'${semicolon}`;
        if (usesHooks) insertion += `\n\n${indent}ensureFixtureHooks()${semicolon}`;
        const scriptOpening = '<script type="module">';
        const insertAt = usesHooks ? scriptOpening.length : lastImport.index + lastImport[0].length;
        body = body.slice(0, insertAt) + insertion + (usesHooks ? '\n' : '') + body.slice(insertAt);
        const closingIndent = body.match(/\n([ \t]*)$/)?.[1] ?? ''; // what stood before </script>
        body = `${body.replace(/\s*$/, '')}\n\n${indent}markFixtureReady()${semicolon}\n${closingIndent}`;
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

  // Per-repo page globals (window.tree, window.make, …) → window.fixture.x as well.
  for (const match of html.matchAll(/<script(?![^>]*type="module")[^>]*>([\s\S]*?)<\/script>/g)) {
    if ([...pageGlobals].some((globalName) => new RegExp(`window\\.${globalName}\\s*=[^=]`).test(match[1]))) {
      addFollowUp(label, getLineNumber(html, match.index), 'classic script sets a page global — use (window.fixture ??= {}).x = …');
    }
  }
  html = renamePageGlobals(html, 'window');
  html = ensureHooksCall(html, label);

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
  text = text.replace(new RegExp(`\\(window as unknown as ${CAST_TYPE}\\)\\.__([a-zA-Z])`, 'g'), '(window as any).fixture.$1');
  if (/const w = window as any;/.test(text)) text = text.replace(/\bw\.__([a-zA-Z])/g, 'w.fixture.$1');
  // Bare `window.__x` — in code strings the page runs (an XSS payload's onerror / javascript: URL):
  // left alone, the payload writes the old global while the spec reads window.fixture.x, and the
  // test can no longer fail.
  text = text.replace(/(?<![\w.$])window\.__([a-zA-Z])/g, 'window.fixture.$1');
  text = renameCastPageGlobals(text);
  text = renamePageGlobals(text, '(window as any)');
  text = renamePageGlobals(text, 'window'); // inside code strings / evaluate bodies
  if (/const w = window as any;/.test(text)) text = renamePageGlobals(text, 'w');

  text = text.replace(/const ([A-Z_]+) = '\/test\/([\w-]+)\.html([^']*)'(;?)/g, (_, constant, area, suffix, semicolon) => `const ${constant} = '${area}${suffix}'${semicolon}`);
  // Page constants — converted now or on an earlier run: `'area'` naming an existing test/area.html.
  const pageConstants = [...text.matchAll(/const ([A-Z_]+) = '([\w-]+)(?:[?#][^']*)?'/g)]
    .filter((match) => existsSync(join(root, 'test', `${match[2]}.html`)))
    .map((match) => match[1]);
  for (const constant of pageConstants) {
    // goto(PAGE), goto(PAGE + query), goto(`${PAGE}?…`) — an area is no URL any more.
    text = text.replace(new RegExp(`(\\w+)\\.goto\\(${constant}\\)`, 'g'), `loadFixture($1, ${constant})`);
    text = text.replace(new RegExp(`(\\w+)\\.goto\\(${constant}(\\s*\\+)`, 'g'), `loadFixture($1, ${constant}$2`);
    text = text.replace(new RegExp(`(\\w+)\\.goto\\(\`\\$\\{${constant}\\}`, 'g'), `loadFixture($1, \`\${${constant}}`);
    for (const match of text.matchAll(new RegExp(`\\b${constant}\\b`, 'g'))) {
      const linePrefix = text.slice(text.lastIndexOf('\n', match.index) + 1, match.index);
      if (/const\s+$/.test(linePrefix) || /loadFixture\(\w+,\s*`?(\$\{)?$/.test(linePrefix) || isCommentLine(text, match.index)) continue;
      addFollowUp(label, getLineNumber(text, match.index), `${constant} is an area now ('x', not '/test/x.html') — check this use`);
    }
  }
  text = text.replace(/(\w+)\.goto\('\/test\/([\w-]+)\.html([^']*)'\)/g, `loadFixture($1, '$2$3')`);
  if (text.includes('loadFixture(') && !/import \{[^}]*\bloadFixture\b/.test(text)) {
    text = text.replace(/import \{ ([^}]*) \} from '\.\/fixtures'(;?)/, (_, names, semicolon) => `import { ${names}, loadFixture } from './fixtures'${semicolon}`);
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
  for (const match of text.matchAll(/waitForFunction\([^\n]*\b(ready|fixtureReady|isReady)\b/g)) {
    addFollowUp(label, getLineNumber(text, match.index), `the suite's own ready flag (${match[1]}) — loadFixture waits; drop it and the page's flag`);
  }
  for (const match of text.matchAll(/^import \{([^}]*)\} from '@playwright\/test';/gm)) {
    addFollowUp(label, getLineNumber(text, match.index), `imports {${match[1]}} from @playwright/test — take them from ./fixtures (C-TE-3; types: import type)`);
  }

  return writeIfChanged(file, original, text, newline);
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `<receiver>.tree` → `<receiver>.fixture.tree` for every page global (not already under fixture). */
function renamePageGlobals(text, receiver) {
  if (pageGlobals.size === 0) return text;
  const names = [...pageGlobals].join('|');
  // Not a property of something else (`x.window.tree`), but a spread (`...window.tree`) is fine.
  const pattern = new RegExp(`(?<=^|[^\\w.$]|\\.\\.\\.)${escapeRegExp(receiver)}\\.(${names})\\b`, 'gm');
  return text.replace(pattern, `${receiver}.fixture.$1`);
}

/** `(window as unknown as { tree: T }).tree` → `(window as any).fixture.tree` — the typed cast form. */
function renameCastPageGlobals(text) {
  if (pageGlobals.size === 0) return text;
  const names = [...pageGlobals].join('|');
  const pattern = new RegExp(`\\(window as unknown as ${CAST_TYPE}\\)\\.(${names})\\b`, 'g');
  return text.replace(pattern, '(window as any).fixture.$1');
}

/** A page whose module script now uses window.fixture calls ensureFixtureHooks() first. */
function ensureHooksCall(html, label) {
  const moduleStart = html.indexOf('<script type="module">');
  if (moduleStart < 0) return html;
  const moduleEnd = html.indexOf('</script>', moduleStart);
  let body = html.slice(moduleStart, moduleEnd);
  if (!body.includes('window.fixture.') || body.includes('ensureFixtureHooks()')) return html;
  const importMatch = body.match(new RegExp(`import \\{ ([^}]*) \\} from '${escapeRegExp(FIXTURES_IMPORT)}'(;?)`));
  if (!importMatch) {
    addFollowUp(label, getLineNumber(html, moduleStart), 'uses window.fixture without the fixtures import — add ensureFixtureHooks()');
    return html;
  }
  const names = [...new Set([...importMatch[1].split(',').map((importName) => importName.trim()), 'ensureFixtureHooks'])].sort();
  const indent = (body.match(/\n([ \t]+)\S/) ?? [undefined, '        '])[1];
  const semicolon = importMatch[2];
  body = body.replace(importMatch[0], `import { ${names.join(', ')} } from '${FIXTURES_IMPORT}'${semicolon}\n\n${indent}ensureFixtureHooks()${semicolon}`);
  return html.slice(0, moduleStart) + body + html.slice(moduleEnd);
}

/** Names the pages and page modules assign as `window.x = …` (their hooks), besides the platform's and the library's. */
function getPageGlobals() {
  const names = new Set();
  // `window.x =`, a TS module's `(window as unknown as T).x =` — and `….fixture.x =`, so a second
  // run still knows what the first renamed.
  const receiver = `(?:(?<![\\w.$])window|\\(window as (?:unknown as )?${CAST_TYPE}\\))`;
  const pattern = new RegExp(`${receiver}\\.(?:fixture\\.)?([a-zA-Z_$][\\w$]*)\\s*=(?!=)`, 'g');
  for (const name of [...listFiles(join(root, 'test'), '.html'), ...listPageModules()]) {
    const text = readFileSync(join(root, 'test', name), 'utf8');
    for (const match of text.matchAll(pattern)) {
      if (!NON_HOOK_GLOBALS.has(match[1]) && !RESERVED_KEYS.includes(match[1]) && !match[1].startsWith('__')) names.add(match[1]);
    }
  }
  return names;
}

/**
 * After the rewrite: a name something sets on window.fixture, still read the old way — `window.x`,
 * `globalThis.x`, `(window as …).x` — in a page, a page module (test/*.js, *.ts) or a spec. The rename
 * can miss a form (multiselect shipped a typed cast it didn't know); this finds what is left.
 */
function addStaleReadFollowUps() {
  const labels = [
    ...listFiles(join(root, 'test'), '.html').map((name) => `test/${name}`),
    ...listPageModules().map((name) => `test/${name}`),
    ...listFiles(join(root, 'e2e'), '.ts').map((name) => `e2e/${name}`),
  ];
  const sources = labels.map((label) => ({ label, text: readFileSync(join(root, label), 'utf8').replace(/\r\n/g, '\n') }));
  const names = new Set();
  for (const { text } of sources) {
    for (const match of text.matchAll(/\.fixture\.([a-zA-Z_$][\w$]*)\s*=(?!=)/g)) {
      if (!RESERVED_KEYS.includes(match[1])) names.add(match[1]);
    }
  }
  if (names.size === 0) return;
  const alternatives = [...names].map(escapeRegExp).join('|');
  const receiver = `(?:(?<![\\w.$])(?:window|globalThis)|\\((?:window|globalThis) as (?:unknown as )?${CAST_TYPE}\\)|\\((?:window|globalThis) as \\w+\\))`;
  const pattern = new RegExp(`${receiver}\\.(${alternatives})\\b`, 'g');
  for (const { label, text } of sources) {
    for (const match of text.matchAll(pattern)) {
      if (isCommentLine(text, match.index)) continue;
      addFollowUp(label, getLineNumber(text, match.index), `reads ${match[1]} from window — something keeps it at window.fixture.${match[1]}`);
    }
  }
}

/**
 * A page module (test/*.js or *.ts, imported by the pages): `window.__x` and page globals → window.fixture.x,
 * and it makes window.fixture itself — its top-level code runs before the importing page's body.
 */
function migratePageModule(name) {
  const file = join(root, 'test', name);
  const original = readFileSync(file, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  let text = original.replace(/\r\n/g, '\n').replace(/window\.__([a-zA-Z])/g, 'window.fixture.$1');
  text = renameCastPageGlobals(text);
  text = renamePageGlobals(text, '(window as any)');
  text = renamePageGlobals(text, 'window');
  if (text.includes('window.fixture.') && !text.includes('ensureFixtureHooks')) {
    const imports = [...text.matchAll(new RegExp(`^${IMPORT_STATEMENT}`, 'gm'))];
    const semicolon = imports.length === 0 || imports.at(-1)[0].trimEnd().endsWith(';') ? ';' : '';
    const insertion = `import { ensureFixtureHooks } from '${FIXTURES_IMPORT}'${semicolon}\n\nensureFixtureHooks()${semicolon}\n`;
    const insertAt = imports.length ? imports.at(-1).index + imports.at(-1)[0].length + 1 : getModuleStart(text);
    text = text.slice(0, insertAt) + insertion + (text[insertAt] === '\n' ? '' : '\n') + text.slice(insertAt);
  }
  for (const key of RESERVED_KEYS) {
    for (const match of text.matchAll(new RegExp(`window\\.fixture\\.${key}\\s*=`, 'g'))) {
      addFollowUp(`test/${name}`, getLineNumber(text, match.index), `writes window.fixture.${key} — reserved for the devkit; rename (or use the recorder)`);
    }
  }
  return writeIfChanged(file, original, text, newline);
}

/** After a leading block comment (the module's doc), else 0. */
function getModuleStart(text) {
  const docComment = text.match(/^\s*\/\*[\s\S]*?\*\/\n/);
  return docComment ? docComment[0].length : 0;
}

const pageGlobals = getPageGlobals();
const changedPages = listFiles(join(root, 'test'), '.html').filter(migratePage);
const changedPageModules = listPageModules().filter(migratePageModule);
// Specs and the suite's helper modules (fixtures.ts is rewritten by hand: it extends the devkit base).
const changedSpecs = listFiles(join(root, 'e2e'), '.ts').filter((name) => name !== 'fixtures.ts').filter(migrateSpec);
if (!isDryRun) addStaleReadFollowUps(); // reads the files as written

console.log(`${isDryRun ? 'would change' : 'changed'}: ${changedPages.length} page(s), ${changedPageModules.length} page module(s), ${changedSpecs.length} spec / helper file(s)`);
if (followUps.length) {
  console.log(`\nneeds a person (${followUps.length}):`);
  for (const followUp of followUps) console.log(`  ${followUp}`);
}
console.log('\nnot done here: e2e/fixtures.ts (extend the devkit base test), the config\'s projects / *.touch.spec.ts, the scripts — then kmwc doctor.');
