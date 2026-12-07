// The Vite preset: the examples plugin, the page composer, the highlighter, the chapter index.
// (The examples kit is covered end-to-end by playground/e2e — `npm run test:e2e`.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderTemplate } from '../src/helpers/template.js';
import { getKmwcConfig } from '../src/managers/config-manager.js';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { createExamplesPlugin } from '../src/vite/index.js';
import { generateChapterIndex, getPageChapters, getHeadingText } from '../src/vite/chapter-index.js';
import { getExamplePages } from '../src/vite/index.js';
import { renderPage, renderIncludes, renderDemos, splitDemoMarkup, renderLanguageCodeBlocks, getLanguageCodeBlocks, isFragment, insertBeforeBodyEnd, getSocialImageUrl } from '../src/vite/page-composer.js';
import { loadCodeHighlighter } from '../src/vite/code-highlighter.js';
import { mapToDedentedText } from '../src/helpers/text.js';
import { PLAYGROUND_ROOT, createPackageJson, getPlaygroundConfig, withTemporaryDirectory } from './fixtures.js';

function getHtmlTransformer(pluginConfig, { command = 'serve', mode = 'development' } = {}) {
  const plugin = createExamplesPlugin(pluginConfig);
  plugin.configResolved({ command, mode, build: { outDir: 'dist-examples' } });
  return (html, path = '/examples-basic.html') => plugin.transformIndexHtml.handler(html, { path });
}

test('plugin: the dev server answers which checkout it serves (the e2e preset checks it before reusing a server)', () => {
  const plugin = createExamplesPlugin({ root: PLAYGROUND_ROOT });
  const routes = new Map();
  plugin.configureServer({ middlewares: { use: (path, handler) => routes.set(path, handler) } });
  const response = { headers: {}, setHeader(name, value) { this.headers[name] = value; }, end(body) { this.body = body; } };
  routes.get('/__kmwc/root')({}, response);
  assert.equal(response.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(response.body), { root: getPlaygroundConfig().root });
});

test('plugin: injects theme bootstrap, page config + kit into root pages only', async () => {
  const transformHtml = getHtmlTransformer({ root: PLAYGROUND_ROOT });
  const pageHtml = '<!DOCTYPE html><html><head><title>x</title></head><body><p>hi</p></body></html>';

  const transformedHtml = await transformHtml(pageHtml);
  assert.match(transformedHtml, /<head>\n<script>try\{var t=localStorage\.getItem\("kmwc:examples:theme"\)/);
  assert.match(transformedHtml, /<script>window\.__KMWC__=\{"id":"web-playground"/);
  assert.match(transformedHtml, /<script type="module">import 'virtual:kmwc-examples';<\/script>\n<\/body>/);
  assert.match(transformedHtml, /--kmwc-accent-color:#78716c/, 'the registry colours (components.json web-playground)');
  assert.ok(!transformedHtml.includes('plausible'), 'no analytics in dev');

  // No FOUC: the kit stylesheet is render-blocking — a <link> in <head> in dev, a
  // CSS import (Vite extracts it to a <head> <link>) in builds; never a script-only load.
  const headHtml = transformedHtml.slice(0, transformedHtml.indexOf('</head>'));
  assert.match(headHtml, /<link rel="stylesheet" href="\/@fs\/[^"]*\/src\/examples\/css\/style\.css">/);
  const builtHtml = await getHtmlTransformer({ root: PLAYGROUND_ROOT }, { command: 'build', mode: 'examples' })(pageHtml);
  assert.ok(!builtHtml.includes('/@fs/'), 'no dev URL in builds');
  assert.match(builtHtml, /<script type="module">import '[^']*\/src\/examples\/css\/style\.css'; import 'virtual:kmwc-examples';<\/script>/);

  assert.equal(await transformHtml(pageHtml, '/test/fixture.html'), pageHtml, 'nested pages untouched');
  const optedOutHtml = pageHtml.replace('<html>', '<html data-kmwc="off">');
  assert.equal(await transformHtml(optedOutHtml), optedOutHtml, 'data-kmwc="off" opts out');
});

test('plugin: analytics only in builds, and only when configured', async () => {
  assert.ok(!getPlaygroundConfig().analytics.plausibleSiteId, 'playground has no analytics id');
  const transformBuiltHtml = getHtmlTransformer({ root: PLAYGROUND_ROOT }, { command: 'build', mode: 'examples' });
  const transformedHtml = await transformBuiltHtml('<html><head></head><body></body></html>');
  assert.ok(!transformedHtml.includes('plausible'));
  assert.match(transformedHtml, /"buildTimestamp":"\d{4}-\d\d-\d\dT\d\d:\d\dZ"/);
});

test('plugin: a configured Plausible id goes into built pages, first in <head>', async () => {
  await withTemporaryDirectory('kmwc-', async (temporaryRoot) => {
    writeFileSync(join(temporaryRoot, 'package.json'), JSON.stringify(createPackageJson({ analytics: { plausibleSiteId: 'pa-TEST123' } })));
    const pageHtml = '<html><head></head><body></body></html>';
    const builtHtml = await getHtmlTransformer({ root: temporaryRoot }, { command: 'build', mode: 'examples' })(pageHtml);
    assert.match(builtHtml, /<head>\n<!-- Privacy-friendly analytics[^\n]*\n<script async src="https:\/\/stats\.keenmate\.services\/js\/pa-TEST123\.js">/);
    assert.ok(builtHtml.indexOf('pa-TEST123') < builtHtml.indexOf('__KMWC__'));
    assert.ok(!(await getHtmlTransformer({ root: temporaryRoot })(pageHtml)).includes('pa-TEST123'), 'never in dev');
  });
});

test('plugin: "<head>" / "</body>" as page text never receive the injected snippets', async () => {
  // web-multiselect's action-buttons page: a sed on /<head>/ put the Plausible snippet
  // (which opens with an HTML comment) into the page's module script → the script threw.
  await withTemporaryDirectory('kmwc-', async (temporaryRoot) => {
    writeFileSync(join(temporaryRoot, 'package.json'), JSON.stringify(createPackageJson({ analytics: { plausibleSiteId: 'pa-TEST123' } })));
    const transformBuiltHtml = getHtmlTransformer({ root: temporaryRoot }, { command: 'build', mode: 'examples' });
    const scriptText = "// The <link> in <head> registers the font; </body> is just text here\nconsole.log(1);";
    const pageScript = `<script type="module">${scriptText}</script>`;
    const fragmentHtml = [
      '<meta name="kmwc:title" content="AB">',
      '<div class="card"><h2>AB04</h2><span title="Unicode glyphs — no <head> link needed">?</span></div>',
      pageScript,
    ].join('\n');
    const documentHtml = `<!-- copy this into <head> -->\n<html><head><title>x</title></head><body><header>h</header>${pageScript}</body></html>`;

    for (const builtHtml of [await transformBuiltHtml(fragmentHtml), await transformBuiltHtml(documentHtml)]) {
      assert.equal(builtHtml.split('pa-TEST123').length - 1, 1, 'snippet once');
      assert.equal(builtHtml.split('import \'virtual:kmwc-examples\'').length - 1, 1, 'kit once');
      assert.ok(builtHtml.includes(pageScript), 'page script untouched');
      assert.ok(builtHtml.indexOf('pa-TEST123') < builtHtml.indexOf('</head>'), 'snippet in <head>');
      assert.match(builtHtml, /virtual:kmwc-examples';<\/script>\n?<\/body><\/html>\s*$|virtual:kmwc-examples';<\/script>\n?<\/body>\s*<\/html>\s*$/);
    }

    // No <head> at all: prepended — never into <header>.
    const headlessHtml = await transformBuiltHtml('<html><body><header>h</header></body></html>');
    assert.ok(headlessHtml.startsWith('<!-- Privacy-friendly analytics'));
    assert.match(headlessHtml, /<header>h<\/header>/);
  });
});

test('insertBeforeBodyEnd: text whose lower case is longer never shifts the insertion point', () => {
  // web-components-core's search page: each 'İ' lower-cases to two characters, so an index
  // taken from html.toLowerCase() cut the original "</body>" apart and the kit never loaded.
  const pageHtml = '<html><body><p>İstanbul, İzmir</p></body></html>';
  assert.equal(insertBeforeBodyEnd(pageHtml, '<script></script>'), '<html><body><p>İstanbul, İzmir</p><script></script></body></html>');
  assert.equal(insertBeforeBodyEnd('<p>İ</p></BODY>', 'x'), '<p>İ</p>x</BODY>');
});

const createPartialReader =(partials) => (absolutePath, displayPath) => {
  if (!(displayPath in partials)) throw new Error(`no partial ${displayPath}`);
  return partials[displayPath];
};

test('composer: includes — parameters, content, nesting, comments, cycles', () => {
  const readFile = createPartialReader({
    'partials/card.html': '<!-- usage: <kmwc-include src="partials/card.html"> --><div class="card" id="{{cardId}}"><kmwc-include src="partials/title.html" text="{{heading}}"></kmwc-include>{{content}} {{unknown}}</div>',
    'partials/title.html': '<h2>{{text}}</h2>',
    'partials/loop.html': '<kmwc-include src="partials/loop.html"></kmwc-include>',
  });
  const html = renderIncludes('<kmwc-include src="partials/card.html" card-id="c1" heading="Hello">body</kmwc-include>', { root: '/x', readFile });
  assert.match(html, /<div class="card" id="c1"><h2>Hello<\/h2>body \{\{unknown\}\}<\/div>/);
  assert.match(html, /<!-- usage: <kmwc-include src="partials\/card.html"> -->/, 'includes inside comments are left alone');
  assert.throws(() => renderIncludes('<kmwc-include src="partials/loop.html"/>', { root: '/x', readFile }), /include cycle/);
  assert.throws(() => renderIncludes('<kmwc-include></kmwc-include>', { root: '/x', readFile }), /without src/);
});

test('composer: demos render live markup + escaped, dedented code', () => {
  const html = renderDemos(`<kmwc-demo>
        <web-x id="a" flag></web-x>
        <script type="module" data-kmwc-show>
            run();
        </script>
    </kmwc-demo>`);
  assert.match(html, /<div class="kmwc-demo__preview demo-area">\s*<web-x id="a" flag><\/web-x>/);
  assert.match(html, /data-language="html"[^>]*><pre><code>&lt;web-x id=&quot;a&quot; flag&gt;&lt;\/web-x&gt;<\/code>/);
  assert.match(html, /data-language="js"[^>]*><pre><code>run\(\);<\/code>/);
  assert.match(html, /<script type="module">\s*run\(\);\s*<\/script>/, 'shown script still runs, without the marker attribute');
  assert.ok(!/<script[^>]*data-kmwc-show/.test(html));
  assert.equal(mapToDedentedText('\n    a\n      b\n'), 'a\n  b');
});

test('composer: demo code is tabbed — HTML (the component), JS (each script), Controls (top-level panels and rows), one panel shown', () => {
  const { componentHtml, controlsHtml } = splitDemoMarkup(`
        <div class="control-panel">
            <label><input type="checkbox" id="c"> c</label>
        </div>
        <div class="controls"><button type="button">go</button></div>
        <div class="field-row"><div class="controls">kept: not top level</div><web-x id="a"></web-x></div>
        <div class="output"><pre></pre></div>
`);
  assert.equal(
    mapToDedentedText(controlsHtml),
    ['<div class="control-panel">', '    <label><input type="checkbox" id="c"> c</label>', '</div>', '<div class="controls"><button type="button">go</button></div>'].join('\n')
  );
  assert.equal(
    mapToDedentedText(componentHtml),
    ['<div class="field-row"><div class="controls">kept: not top level</div><web-x id="a"></web-x></div>', '<div class="output"><pre></pre></div>'].join('\n')
  );

  const html = renderDemos(`<kmwc-demo controls-shown>
        <div class="controls" title="a > b"><button>x</button></div>
        <web-x id="a"></web-x>
        <script type="module" data-kmwc-show>one();</script>
        <script type="module" data-kmwc-show>two();</script>
    </kmwc-demo>
    <kmwc-demo><web-x id="b"></web-x></kmwc-demo>`);
  assert.deepEqual([...html.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((match) => match[1]), ['HTML', 'JS 1', 'JS 2', 'Controls', 'HTML']);
  assert.match(html, /id="kmwc-demo-1-panel-0" aria-labelledby="kmwc-demo-1-tab-0" tabindex="0"><pre><code>&lt;web-x id=&quot;a&quot;&gt;/, 'the component alone in the first, visible panel');
  assert.match(html, /id="kmwc-demo-1-panel-3"[^>]* hidden><pre><code>&lt;div class=&quot;controls&quot;/, 'the controls in their own, hidden panel');
  assert.match(html, /id="kmwc-demo-2-tab-0"/, 'ids unique per demo');
  assert.equal((html.match(/kmwc-demo__code-toggle/g) || []).length, 2, 'a Hide code toggle per demo');
  assert.ok(!/<kmwc-demo code-hidden>/.test(html));
  assert.ok(!renderDemos('<kmwc-demo code-hidden><web-x></web-x></kmwc-demo>').includes('role="tab"'), 'code-hidden: no tabs');
  // Without controls-shown the controls are live but not in the code: the reader copies the component.
  const defaultHtml = renderDemos('<kmwc-demo><div class="control-panel"><input id="c"></div>\n<web-x id="a"></web-x></kmwc-demo>');
  assert.deepEqual([...defaultHtml.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((match) => match[1]), ['HTML']);
  assert.ok(defaultHtml.includes('<div class="control-panel"><input id="c"></div>'), 'still live');
  assert.ok(!defaultHtml.includes('&lt;div class=&quot;control-panel'), 'not shown as code');
  // data-kmwc-show="name" names the script's tab; the name isn't in the running script.
  const namedHtml = renderDemos('<kmwc-demo><web-x></web-x><script type="module" data-kmwc-show="data">a();</script><script type="module" data-kmwc-show="on ready">b();</script><script type="module" data-kmwc-show>c();</script></kmwc-demo>');
  assert.deepEqual([...namedHtml.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((match) => match[1]), ['HTML', 'JS · data', 'JS · on ready', 'JS 3']);
  assert.ok(!/<script[^>]*data-kmwc-show/.test(namedHtml));
});

test('composer: a comment inside a demo stays in it; a commented-out demo is ignored; an unexpanded demo throws', () => {
  // A comment inside the demo (even one naming </kmwc-demo>) is kept in the live markup and the shown code.
  const commentedHtml = renderDemos('<kmwc-demo>\n    <!-- the default: no </kmwc-demo> here -->\n    <web-x id="a"></web-x>\n</kmwc-demo>');
  assert.ok(!commentedHtml.includes('<kmwc-demo'), 'the demo is expanded');
  assert.match(commentedHtml, /kmwc-demo__preview demo-area">\s*<!-- the default: no <\/kmwc-demo> here -->\s*<web-x id="a"><\/web-x>/);
  assert.match(commentedHtml, /data-language="html"[^>]*><pre><code>&lt;!-- the default: no &lt;\/kmwc-demo&gt; here --&gt;\n&lt;web-x id=&quot;a&quot;&gt;/);

  // A whole demo inside a comment is left as written; the live demo after it still expands.
  const pageHtml = '<!-- <kmwc-demo><web-x id="old"></web-x></kmwc-demo> -->\n<kmwc-demo><web-x id="new"></web-x></kmwc-demo>';
  const renderedHtml = renderDemos(pageHtml);
  assert.ok(renderedHtml.startsWith('<!-- <kmwc-demo><web-x id="old"></web-x></kmwc-demo> -->'));
  assert.match(renderedHtml, /kmwc-demo__preview demo-area"><web-x id="new"><\/web-x>/);

  // No closing tag, or a nested demo: an error naming the page, never a raw <kmwc-demo> in the page.
  assert.throws(() => renderDemos('<kmwc-demo preview-class="x"><web-x></web-x>', { pagePath: '/examples-a.html' }), /kmwc: \/examples-a\.html: <kmwc-demo preview-class="x"> was not expanded/);
  assert.throws(() => renderDemos('<kmwc-demo><kmwc-demo><web-x></web-x></kmwc-demo></kmwc-demo>'), /was not expanded/);
  // A `<kmwc-demo` that is a string in a page script is not markup.
  assert.doesNotThrow(() => renderDemos("<script>const tag = '<kmwc-demo>';</script>"));
});

test('highlighter: colours come from the kit tokens, the code text survives, an unknown language throws', async () => {
  const highlightCode = await loadCodeHighlighter();
  const htmlCode = highlightCode('<button class="a">Hi</button>', 'html');
  assert.match(htmlCode, /&lt;<span style="color: var\(--kmwc-code-tag-color\)">button<\/span>/);
  assert.match(htmlCode, /<span style="color: var\(--kmwc-code-string-color\)">&quot;a&quot;<\/span>/);
  assert.match(highlightCode('a(); // note', 'js'), /<span style="color: var\(--kmwc-code-comment-color\); font-style: italic">\/\/ note<\/span>/);
  assert.ok(!/#[\da-f]{3,6}\b/i.test(htmlCode), 'no colour literal in the output');
  // Aliases and Svelte resolve; anything else is a clear error.
  for (const language of ['js', 'ts', 'sh', 'svelte', 'css', 'json']) assert.doesNotThrow(() => highlightCode('x', language), language);
  assert.throws(() => highlightCode('x', 'rust'), /code language "rust" is not highlighted/);
});

test('composer: a highlighted page shows exactly the code text it would without highlighting', async () => {
  // The demo Copy button copies textContent: highlighting may only add spans.
  const highlightCode = await loadCodeHighlighter();
  const config = getPlaygroundConfig();
  // What the browser shows: tags dropped, entities decoded (a source's raw " and the highlighter's &quot; read the same).
  const entities = { lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'" };
  const getCodeTexts = (html) => [...html.matchAll(/<code>([\s\S]*?)<\/code><\/pre><\/div>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, '').replace(/&(lt|gt|amp|quot|#39);/g, (entity, name) => entities[name]));
  const pages = readdirSync(PLAYGROUND_ROOT).filter((name) => /^examples-.*\.html$/.test(name));
  let codeBlockCount = 0;
  for (const page of pages) {
    const pageHtml = readFileSync(join(PLAYGROUND_ROOT, page), 'utf8');
    const plainTexts = getCodeTexts(renderPage(pageHtml, { config, pagePath: page }));
    const highlightedHtml = renderPage(pageHtml, { config, pagePath: page, highlightCode });
    assert.deepEqual(getCodeTexts(highlightedHtml), plainTexts, page);
    codeBlockCount += plainTexts.length;
  }
  assert.ok(codeBlockCount > 20, `the pages have code to compare (${codeBlockCount})`);
});

test('composer: hand-written code blocks are highlighted only when they name a language and hold plain text', () => {
  const highlightCode = (code, language) => {
    if (language === 'nope') throw new Error('kmwc: code language "nope" is not highlighted');
    return `[${language}:${code}]`;
  };
  const render = (html) => renderLanguageCodeBlocks(html, { pagePath: '/examples-a.html', highlightCode });
  // The code is unescaped before highlighting; every wrapper shape works.
  assert.equal(render('<div class="code-block" data-language="svelte"><pre><code>{#if a}&lt;b&gt;&amp;{/if}</code></pre></div>'),
    '<div class="code-block" data-language="svelte"><pre><code>[svelte:{#if a}<b>&{/if}]</code></pre></div>');
  assert.equal(render('<div data-language="js" class="code-block mt-1"><code>a&#39;s</code></div>'), '<div data-language="js" class="code-block mt-1"><code>[js:a\'s]</code></div>');
  assert.equal(render('<div class="code-block" data-language="css"><pre>a {}</pre></div>'), '<div class="code-block" data-language="css"><pre>[css:a {}]</pre></div>');
  // Left alone: no language (a live output), its own markup, a comment or script, a demo's block.
  for (const html of [
    '<div class="code-block"><pre id="out">a</pre></div>',
    '<div class="code-block" data-language="js"><span class="comment">// a</span></div>',
    '<!-- <div class="code-block" data-language="js"><pre>a</pre></div> -->',
    '<script>const t = `<div class="code-block" data-language="js"><pre>a</pre></div>`;</script>',
    '<div class="code-block kmwc-demo__code" data-language="html"[^>]*><pre><code>a</code></pre></div>',
    '<div class="note" data-language="js"><pre>a</pre></div>',
  ]) assert.equal(render(html), html, html);
  assert.throws(() => render('<div class="code-block" data-language="nope"><pre>a</pre></div>'), /^Error: kmwc: \/examples-a\.html: code language "nope"/);
  assert.equal(renderLanguageCodeBlocks('<div class="code-block" data-language="js"><pre>a</pre></div>'), '<div class="code-block" data-language="js"><pre>a</pre></div>', 'no highlighter, no change');
});

test('composer: fragments get the layout, full documents pass through', () => {
  const config = getKmwcConfig('/x', { packageJson: createPackageJson({ title: 'Web Sample' }) });
  const pageHtml = renderPage(
    '<meta name="kmwc:title" content="Basics">\n<meta name="kmwc:subtitle" content="Sub">\n<meta name="kmwc:body-class" content="dark-output">\n<link rel="stylesheet" href="local.css">\n<div class="card">x</div>',
    { config, pagePath: '/examples-basics.html' }
  );
  assert.match(pageHtml, /<title>Basics — Web Sample<\/title>/);
  assert.match(pageHtml, /<head>[\s\S]*<script type="module" src="\/src\/index.ts"><\/script>[\s\S]*<link rel="stylesheet" href="local.css">[\s\S]*<\/head>/);
  assert.match(pageHtml, /<body class="dark-output">/);
  assert.match(pageHtml, /<header>[\s\S]*class="back-link"[\s\S]*<h1>Basics<\/h1>[\s\S]*<p class="subtitle">Sub<\/p>[\s\S]*<\/header>\s*<div class="card">x<\/div>/);
  assert.ok(!pageHtml.includes('kmwc:title'));

  // A <style> inside a script is a string (shadow-DOM styles, an SVG's own <style>) — it stays put.
  const scriptStyleHtml = renderPage(
    '<meta name="kmwc:title" content="X">\n<style>.page{}</style>\n<script>el.innerHTML = `<style>.shadow{}</style><span></span>`;</script>',
    { config, pagePath: '/examples-x.html' }
  );
  assert.match(scriptStyleHtml, /<head>[\s\S]*<style>\.page\{\}<\/style>[\s\S]*<\/head>/);
  assert.match(scriptStyleHtml, /<\/head>[\s\S]*<script>el\.innerHTML = `<style>\.shadow\{\}<\/style><span><\/span>`;<\/script>/);

  // `<link>` as text in an attribute value (a tooltip) is part of its tag, not an element to move.
  const attributeTextHtml = renderPage(
    '<meta name="kmwc:title" content="X">\n<link rel="stylesheet" href="a.css">\n<span title="put the <link> in <head>">tip</span>',
    { config, pagePath: '/examples-x.html' }
  );
  assert.match(attributeTextHtml, /<head>[\s\S]*<link rel="stylesheet" href="a\.css">[\s\S]*<\/head>/);
  assert.ok(!attributeTextHtml.split('</head>')[0].includes('<link>'), 'no empty <link> carved out of the tooltip');
  assert.ok(attributeTextHtml.includes('<span title="put the <link> in <head>">tip</span>'));

  // The other shapes: single quotes, <style> as attribute text, and a `>` before the real end of a tag.
  const attributeShapesHtml = renderPage(
    [
      '<meta name="kmwc:title" content="X">',
      `<abbr title='a <link rel="x"> tag'>single</abbr>`,
      '<code data-note="<style>.x{}</style> goes in head">style text</code>',
      '<div data-rule="a > b"><link rel="stylesheet" href="after-gt.css"></div>',
      '<style>.page{}</style>',
    ].join('\n'),
    { config, pagePath: '/examples-x.html' }
  );
  const [headHtml, bodyHtml] = attributeShapesHtml.split('</head>');
  assert.ok(bodyHtml.includes(`<abbr title='a <link rel="x"> tag'>single</abbr>`));
  assert.ok(bodyHtml.includes('<code data-note="<style>.x{}</style> goes in head">style text</code>'));
  assert.ok(!headHtml.includes('rel="x"') && !headHtml.includes('.x{}'), 'attribute text never reaches <head>');
  // A real element after a `>` inside an attribute value still moves; real <style> too.
  assert.match(headHtml, /<link rel="stylesheet" href="after-gt\.css">/);
  assert.match(headHtml, /<style>\.page\{\}<\/style>/);
  assert.ok(bodyHtml.includes('<div data-rule="a > b"></div>'));

  const bareHtml = renderPage('<meta name="kmwc:layout" content="bare">\n<meta name="kmwc:entry" content="none">\n<p>index</p>', { config, pagePath: '/index.html' });
  assert.ok(!bareHtml.includes('<header>') && !bareHtml.includes('src="/src/index.ts"'));
  assert.throws(() => renderPage('<p>no title</p>', { config, pagePath: '/x.html' }), /needs <meta name="kmwc:title"/);

  const fullDocument = '<!DOCTYPE html><html><head><title>Legacy</title></head><body><p>legacy</p></body></html>';
  const composedFullDocument = renderPage(fullDocument, { config, pagePath: '/legacy.html' });
  assert.match(composedFullDocument, /<meta property="og:title" content="Legacy">/, 'a full document gets link-preview tags');
  assert.equal(composedFullDocument.replace(/\s*<(meta|link) [^>]*>\s*/g, ''), fullDocument, 'and nothing else changes');
  const ownPreviewDocument = '<!DOCTYPE html><html><head><meta property="og:title" content="Own"></head><body></body></html>';
  assert.equal(renderPage(ownPreviewDocument, { config, pagePath: '/own.html' }), ownPreviewDocument, 'its own og:title wins');
  assert.ok(isFragment('<!-- <html> in a comment --><p>x</p>'));
  // Only a document START counts: `<html>` mentioned in a script or a code sample is still a fragment.
  assert.ok(isFragment('<meta name="kmwc:title" content="X">\n<script>// `dir` on any ancestor / <html> mirrors it</script>'));
  assert.ok(isFragment('<pre><code>&lt;html&gt;</code></pre><template><html></html></template>'));
  assert.ok(!isFragment('\ufeff<!-- header -->\n<html lang="en"><body></body></html>'));
  assert.ok(!isFragment('  <!doctype html>\n<p>x</p>'));
});

test('composer + doctor: one rule says which language code blocks get highlighted', () => {
  const page = [
    '<div class="code-block" data-language="js"><pre><code>const a = 1 &lt; 2;</code></pre></div>',
    '<div class="code-block" data-language="html"><pre><span class="tag">x</span></pre></div>',
    '<div class="code-block"><pre>no language</pre></div>',
    '<!-- <div class="code-block" data-language="js"><pre><b>commented</b></pre></div> -->',
  ].join('\n');
  assert.deepEqual(getLanguageCodeBlocks(page).map(({ language, isPlainText }) => [language, isPlainText]), [['js', true], ['html', false]]);
  const highlightCode = (code) => `[${code}]`;
  const renderedPage = renderLanguageCodeBlocks(page, { highlightCode });
  assert.ok(renderedPage.includes('<pre><code>[const a = 1 < 2;]</code></pre></div>'), 'the plain-text block is highlighted, its wrappers kept');
  assert.ok(renderedPage.includes('<pre><span class="tag">x</span></pre>'), 'the one doctor reports is left as written');
});

test('composer: every page gets link-preview tags (Open Graph, Twitter card, canonical)', () => {
  const getHead = (html) => html.split('</head>')[0];
  const getContent = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`))?.[1];
  const config = getKmwcConfig('/x', { packageJson: createPackageJson({ title: 'Web Sample', examples: { canonicalOrigin: 'https://examples.web-sample.dev/', socialImage: '/social.png' } }) });

  const pageHead = getHead(renderPage('<meta name="kmwc:title" content="Basics &amp; <em>more</em>">\n<meta name="kmwc:subtitle" content="Labels, <code>is-active</code> state">\n<p>x</p>', { config, pagePath: '/examples-basics.html' }));
  assert.equal(getContent(pageHead, 'og:title'), 'Basics &amp; more', 'plain text: tags dropped, entities kept once');
  assert.equal(getContent(pageHead, 'og:site_name'), 'Web Sample');
  assert.equal(getContent(pageHead, 'og:description'), 'Labels, is-active state', 'the subtitle describes the page');
  assert.equal(getContent(pageHead, 'description'), 'Labels, is-active state');
  assert.equal(getContent(pageHead, 'og:url'), 'https://examples.web-sample.dev/examples-basics.html');
  assert.match(pageHead, /<link rel="canonical" href="https:\/\/examples\.web-sample\.dev\/examples-basics\.html">/);
  assert.equal(getContent(pageHead, 'og:image'), 'https://examples.web-sample.dev/social.png');
  assert.equal(getContent(pageHead, 'twitter:card'), 'summary_large_image');
  assert.equal(getContent(pageHead, 'twitter:title'), 'Basics &amp; more');

  // kmwc:description beats the subtitle; no subtitle → the package tagline. The index is the site root.
  const describedHead = getHead(renderPage('<meta name="kmwc:title" content="X">\n<meta name="kmwc:subtitle" content="Sub">\n<meta name="kmwc:description" content="Own words">', { config, pagePath: '/examples-x.html' }));
  assert.equal(getContent(describedHead, 'og:description'), 'Own words');
  // A typographic entity reaches the card as its character (web-treeview's subtitles showed a literal "&mdash;").
  const entityHead = getHead(renderPage('<meta name="kmwc:title" content="Drag &amp; drop">\n<meta name="kmwc:subtitle" content="Drag &mdash; a full workbench &hellip;">', { config, pagePath: '/examples-x.html' }));
  assert.equal(getContent(entityHead, 'og:description'), 'Drag — a full workbench …');
  assert.equal(getContent(entityHead, 'og:title'), 'Drag &amp; drop');
  const indexHead = getHead(renderPage('<meta name="kmwc:layout" content="bare">\n<meta name="kmwc:title" content="Web Sample">\n<p>index</p>', { config, pagePath: '/index.html' }));
  assert.equal(getContent(indexHead, 'og:description'), 'A sample');
  assert.equal(getContent(indexHead, 'og:url'), 'https://examples.web-sample.dev/');

  // No origin: no URL tags (a preview URL must be absolute), a relative image is dropped, a summary card.
  const noOriginConfig = getKmwcConfig('/x', { packageJson: createPackageJson({ title: 'Web Sample', examples: { socialImage: 'social.png' } }) });
  const noOriginHead = getHead(renderPage('<meta name="kmwc:title" content="X">', { config: noOriginConfig, pagePath: '/examples-x.html' }));
  assert.equal(getContent(noOriginHead, 'og:title'), 'X');
  assert.ok(!/og:url|og:image|rel="canonical"/.test(noOriginHead));
  assert.equal(getContent(noOriginHead, 'twitter:card'), 'summary');
  assert.equal(getSocialImageUrl('https://cdn.example.com/card.png', ''), 'https://cdn.example.com/card.png');
});

test('composer: every scaffold page (full and --minimal) composes', () => {
  const config = getKmwcConfig(join(DEVKIT_ROOT, 'templates', 'new'), { packageJson: createPackageJson({ title: 'Web Sample' }) });
  const templateVariables = new Proxy({}, { has: () => true, get: (_, name) => (name === 'PREFIX' ? 'ws' : name === 'TAG' ? 'web-sample' : `x-${String(name).toLowerCase()}`) });
  for (const variantDirectory of ['new', 'new-minimal']) {
    const variantRoot = join(DEVKIT_ROOT, 'templates', variantDirectory);
    for (const pageFile of readdirSync(variantRoot).filter((fileName) => fileName.endsWith('.html'))) {
      const pageHtml = renderTemplate(readFileSync(join(variantRoot, pageFile), 'utf8'), templateVariables);
      const readFile = (absolutePath, displayPath) => renderTemplate(readFileSync(join(DEVKIT_ROOT, 'templates', 'new', displayPath), 'utf8'), templateVariables);
      const composedHtml = renderPage(pageHtml, { config, pagePath: `/${pageFile}`, readFile });
      assert.match(composedHtml, /^<!DOCTYPE html>/, `${variantDirectory}/${pageFile} did not compose to a document`);
      assert.ok(!/<kmwc-(include|demo)\b/.test(composedHtml.replace(/<!--[\s\S]*?-->/g, '')), `${variantDirectory}/${pageFile} left a kmwc tag`);
    }
  }
});

test('chapter index: headings → code, title, page, link (coded by code, uncoded by slug)', () => {
  assert.equal(getHeadingText('RS01 &middot; Shared <code>--base-*</code> <span class="badge new">New</span>'), 'RS01 · Shared --base-*');
  assert.equal(getHeadingText('Phases &amp; Config&#160;Cell'), 'Phases & Config Cell', 'entities decoded, whitespace collapsed');

  const pageHtml = [
    '<html><head><title>Theming — Web Sample</title><style>h2{}</style></head><body>',
    '<header><h1>Theming</h1></header>',
    '<!-- <h2>XX01 · commented out</h2> -->',
    '<div class="card"><h2>TH07 · Per-instance <code>data-theme</code></h2></div>',
    '<div class="card"><h2>EV4b · Non-standard code</h2></div>',
    '<script>el.innerHTML = "<h2>XX02 · from a script</h2>";</script>',
    '<div class="card"><h2>API summary</h2></div>',
    '<div class="card"><h2>Summary</h2></div><div class="card"><h2>Summary</h2></div>',
    '</body></html>',
  ].join('\n');
  const chapters = getPageChapters(pageHtml, { pageHref: 'examples-theming.html' });
  assert.deepEqual(
    chapters.map((chapter) => [chapter.code, chapter.title, chapter.href]),
    [
      ['TH07', 'Per-instance data-theme', 'examples-theming.html#th07'],
      ['EV4b', 'Non-standard code', 'examples-theming.html#ev4b'],
      [null, 'API summary', 'examples-theming.html#api-summary'],
      [null, 'Summary', 'examples-theming.html#summary'],
      [null, 'Summary', 'examples-theming.html#summary-2'],
    ]
  );
  assert.ok(chapters.every((chapter) => chapter.pageTitle === 'Theming'));

  // The playground: every example page, composed (includes resolved), the landing page left out.
  const config = getPlaygroundConfig();
  const { chapters: playgroundChapters, failedPages } = generateChapterIndex(config, getExamplePages(config));
  assert.deepEqual(failedPages, []);
  assert.ok(!playgroundChapters.some((chapter) => chapter.pageHref === 'index.html'));
  assert.deepEqual([...new Set(playgroundChapters.map((chapter) => chapter.pageTitle))], ['Basic Usage', 'Building blocks', 'Builder', 'Devkit kit', 'Form controls', 'Localization', 'Tables', 'Theming', 'Widgets']);
  assert.ok(playgroundChapters.some((chapter) => chapter.code === null && chapter.title === 'Summary'));

  // A page that doesn't compose (a missing partial) leaves the index and is named, with the reason.
  const brokenPages = { 'examples-a': '/repo/examples-a.html', 'examples-b': '/repo/examples-b.html' };
  const readPage = (pagePath) =>
    pagePath.endsWith('examples-a.html') ? '<kmwc-include src="partials/missing.html"></kmwc-include>' : '<meta name="kmwc:title" content="B">\n<h2>BB01 · Fine</h2>\n';
  const brokenIndex = generateChapterIndex(config, brokenPages, readPage);
  assert.deepEqual(brokenIndex.chapters.map((chapter) => chapter.pageHref), ['examples-b.html']);
  assert.equal(brokenIndex.failedPages.length, 1);
  assert.equal(brokenIndex.failedPages[0].pageHref, 'examples-a.html');
  assert.match(brokenIndex.failedPages[0].message, /partials\/missing\.html.*file not found/);
});

test('plugin: the chapter module warns about a page it leaves out; the spotlight off → an empty index', () => {
  const pages = {
    'examples-a.html': '<meta name="kmwc:title" content="A">\n<kmwc-include src="partials/missing.html"></kmwc-include>\n',
    'examples-b.html': '<meta name="kmwc:title" content="B">\n<h2>BB01 · Fine</h2>\n',
  };
  const loadChapterModule = (examples) =>
    withTemporaryDirectory('kmwc-chapters-', (root) => {
      writeFileSync(join(root, 'package.json'), JSON.stringify(createPackageJson({ ports: { dev: 14000 }, examples })));
      for (const [fileName, html] of Object.entries(pages)) writeFileSync(join(root, fileName), html);
      const plugin = createExamplesPlugin({ root });
      const warnings = [];
      const moduleText = plugin.load.call({ warn: (message) => warnings.push(message) }, plugin.resolveId('virtual:kmwc-chapters'));
      return { moduleText, warnings };
    });

  const { moduleText, warnings } = loadChapterModule({});
  assert.deepEqual(JSON.parse(moduleText.replace(/^export default |;$/g, '')).map((chapter) => chapter.href), ['examples-b.html#bb01']);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /^kmwc: examples-a\.html left out of the chapter search — it doesn't compose: .*partials\/missing\.html/);

  const spotlightOff = loadChapterModule({ isSpotlightEnabled: false });
  assert.equal(spotlightOff.moduleText, 'export default [];');
  assert.deepEqual(spotlightOff.warnings, []);
});

test('plugin: window.__KMWC__ carries the page config, and a "</script>" in it stays text', async () => {
  const title = 'Sample </script><script>window.hijacked = 1</script>';
  await withTemporaryDirectory('kmwc-page-config-', async (root) => {
    const packageJson = {
      ...createPackageJson({ title, tagline: 'Tag & line', ports: { dev: 14000 }, examples: { canonicalOrigin: 'https://examples.sample.dev' } }),
      repository: 'git+https://github.com/keenmate/web-sample.git',
      homepage: 'https://keenmate.dev/web-sample',
    };
    writeFileSync(join(root, 'package.json'), JSON.stringify(packageJson));
    const transformedHtml = await getHtmlTransformer({ root })('<!DOCTYPE html><html><head></head><body></body></html>');
    const configScript = transformedHtml.match(/<script>window\.__KMWC__=(.*?);<\/script>/)[1];
    assert.ok(!configScript.includes('</script>'), 'the title cannot close the script');
    const pageConfig = JSON.parse(configScript);
    assert.equal(pageConfig.title, title);
    assert.deepEqual(
      [pageConfig.tagline, pageConfig.packageName, pageConfig.version, pageConfig.mode, pageConfig.buildTimestamp, pageConfig.canonicalOrigin, pageConfig.isSpotlightEnabled, pageConfig.repository, pageConfig.homepage],
      ['Tag & line', '@keenmate/web-sample', '1.2.3', 'dev', null, 'https://examples.sample.dev', true, 'https://github.com/keenmate/web-sample', 'https://keenmate.dev/web-sample']
    );
  });
});

test('plugin: an examples build copies staticPaths and social.png next to the pages; a missing entry warns', () => {
  withTemporaryDirectory('kmwc-static-', (root) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify(createPackageJson({ ports: { dev: 14000 }, examples: { staticPaths: ['data', 'docs/api.json', 'missing'] } })));
    for (const [filePath, text] of [['data/rows.json', '[1]'], ['docs/api.json', '{}'], ['docs/private.md', 'no'], ['social.png', 'png']]) {
      mkdirSync(join(root, dirname(filePath)), { recursive: true });
      writeFileSync(join(root, filePath), text);
    }
    const runCloseBundle = (command, mode) => {
      const plugin = createExamplesPlugin({ root });
      plugin.configResolved({ command, mode, build: { outDir: 'out' } });
      const warnings = [];
      plugin.closeBundle.call({ warn: (message) => warnings.push(message) });
      return warnings;
    };
    assert.deepEqual(runCloseBundle('build', 'production'), [], 'a library build copies nothing');
    assert.equal(existsSync(join(root, 'out')), false);

    const warnings = runCloseBundle('build', 'examples');
    assert.equal(readFileSync(join(root, 'out/data/rows.json'), 'utf8'), '[1]');
    assert.equal(readFileSync(join(root, 'out/docs/api.json'), 'utf8'), '{}');
    assert.equal(existsSync(join(root, 'out/docs/private.md')), false, 'only the named file of a folder');
    assert.equal(readFileSync(join(root, 'out/social.png'), 'utf8'), 'png');
    assert.deepEqual(warnings, ['kmwc: examples.staticPaths entry "missing" does not exist — skipped']);
  });
});

test('vite: plugins are added after the examples plugin; overrides and getOverridesCallback deep-merge last', async () => {
  const { defineComponentConfig } = await import('../src/vite/index.js');
  const getViteConfig = defineComponentConfig({
    root: PLAYGROUND_ROOT,
    plugins: [{ name: 'extra-plugin' }],
    overrides: { server: { port: 1 }, resolve: { alias: { '@data': '/data' } } },
    getOverridesCallback: (env, config) => ({ define: { __EXTRA__: JSON.stringify(`${env.mode}:${config.id}`) } }),
  });
  const viteConfig = await getViteConfig({ command: 'serve', mode: 'development' });
  assert.deepEqual(viteConfig.plugins.map((plugin) => plugin.name), ['kmwc-examples', 'extra-plugin']);
  assert.equal(viteConfig.server.port, 1);
  assert.equal(viteConfig.server.host, '127.0.0.1', 'merged, not replaced');
  assert.equal(viteConfig.resolve.alias['@data'], '/data');
  assert.equal(viteConfig.define.__EXTRA__, '"development:web-playground"');
  assert.equal(viteConfig.define.__VERSION__, JSON.stringify(getPlaygroundConfig().version));
  assert.equal(viteConfig.base, undefined, 'dev serves from the root');
  // The watcher skips Playwright output and the build outputs (a held file there crashed it on Windows).
  for (const ignoredGlob of ['**/test-results*/**', '**/playwright-report*/**', '**/dist-examples/**', '**/dist/**']) {
    assert.ok(viteConfig.server.watch.ignored.includes(ignoredGlob), `watch ignores ${ignoredGlob}`);
  }

  const examplesBuild = await getViteConfig({ command: 'build', mode: 'examples' });
  assert.equal(examplesBuild.base, './', 'the examples site works from any sub-path');
  // Below these targets Vite 8's CSS minifier rewrites light-dark() into variables resolved at :root /
  // :host, and a dark section or dark page keeps light tokens (the built e2e "data-theme" spec bites).
  const libraryBuild = await getViteConfig({ command: 'build', mode: 'production' });
  for (const [label, buildConfig] of [['examples', examplesBuild], ['library', libraryBuild]]) {
    assert.deepEqual(buildConfig.build.cssTarget, ['chrome123', 'edge123', 'firefox128', 'safari18'], `the ${label} build keeps light-dark()`);
  }
});

test('vite: with library: false a plain build refuses to run, the examples build still runs', async () => {
  const { defineComponentConfig } = await import('../src/vite/index.js');
  const getViteConfig = defineComponentConfig({ root: PLAYGROUND_ROOT, library: false });
  await assert.rejects(getViteConfig({ command: 'build', mode: 'production' }), /kmwc\.library is false/);
  const examplesConfig = await getViteConfig({ command: 'build', mode: 'examples' });
  assert.equal(examplesConfig.build.outDir, 'dist-examples');
});
