# Usage

The devkit's public surface: `package.json#kmwc` (the one place a component
describes itself), the four entries — `@keenmate/web-components-devkit` (config),
`/vite`, `/playwright`, `/examples` — and the `kmwc` CLI, which has its own page:
[cli.md](cli.md). What the examples kit puts on a page is in
[examples.md](examples.md); its tokens and colours in [theming.md](theming.md).

## `package.json#kmwc`

Every field is optional. Defaults are derived from the package.

```jsonc
"kmwc": {
  "title": "Web MultiSelect",                    // examples index header
  "tagline": "Feature-rich multiselect …",       // default: package.json description
  "tag": "web-multiselect",
  "prefix": "ms",                                // reserved CSS prefix (rulebook base-variables.md)
  "kind": "component",                           // default: the components.json entry's kind
  "library": {                                   // false: no library build (see below)
    "entry": "src/index.ts",                     // default
    "globalName": "MultiSelect",                 // UMD global
    "fileName": "multiselect",                   // → dist/multiselect.js + .umd.js
    "cssFileName": "style",                      // default; keeps dist/style.css (Vite 6+ names it after the package)
    "shouldEmitTypes": true,                     // rolled-up .d.ts (typesPluginConfig to tune)
    "shouldEmitSourcemap": false,
    "external": []
  },
  "ports": { "dev": 12100, "image": 12110 },     // the repo's components.json port block (+10 = image)
  "theme": { "accentColor": "#667eea" },          // rarely: overrides the registry colours (doctor warns)
  "examples": {
    "canonicalOrigin": "https://examples.web-multiselect.keenmate.dev",   // copy-links + link previews
    "socialImage": "social.png",                 // optional link-preview image (~1200×630), a URL or a path on the site
    "staticPaths": ["examples-data", "docs"],    // copied verbatim into the built site
    "excludedPages": [],                         // root *.html that aren't example pages
    "outDir": "dist-examples"
  },
  "analytics": { "plausibleSiteId": "pa-5vUESDVyztHMyzN5gs5A4" },
  "image": {
    "name": "registry.keenmate.dev/web-multiselect-examples:prod",
    "runner": "podman",
    "packageJsonPaths": ["package.json"]         // monorepos: list workspace package.jsons too
  },
  "cssVariables": {                              // false: no variables manifest, no check:vars
    "sources": ["src/css"],                      // dirs (stylesheets) or explicit files (any type); a package
                                                 // path (e.g. a core module's CSS) resolves from node_modules
    "internalVariables": ["ms-input-current-width"], // runtime internals, not theming knobs
    "checkMode": "declared"                      // declared OR read (an input knob may be read, never set);
                                                 // "consumed": var() reads only
  },
  "rulebook": {
    "path": "../BlissFramework/guidelines/web-components", // relative to the component; default: the nearest
                                                 // BlissFramework checkout above it. env KMWC_RULEBOOK_PATH wins
    "skippedChecks": []                          // e.g. ["responsive-overlay"]
  },
  "sync": { "skippedFiles": [] },                // e.g. ["Makefile"] to opt a file out
  "packages": [                                  // monorepos only (npm workspaces): what doctor checks
    { "path": "packages/web-dropzone", "kind": "component" },
    { "path": "packages/web-dropzone-core", "kind": "library" }
  ]
}
```

**A library** (registry `kind: "library"`, e.g. web-components-core) builds its
package itself (`tsc`) or ships none. `"library": false` (or `{ "shouldBuild":
false, "entry": … }` to keep the pages' entry script) makes plain `vite build`
refuse to run — it is the devkit's library mode and would empty `dist/` — while
`vite build --mode examples` still builds the site, and `kmwc sync` no longer
proposes a `build: vite build` script. `"cssVariables": false` turns off the
manifest check (no `check:vars` script, `kmwc check-vars` skips), for variables
the checker can't see, such as names built by string interpolation. Doctor runs
only the rulebook suites that apply to a library (see [cli.md](cli.md)).

**A monorepo** (npm workspaces, e.g. web-dropzone: a private root with the example
site, `packages/web-dropzone` + `packages/web-dropzone-core`) lists its published
packages in `kmwc.packages`, each with its kind. The root keeps the devkit's
example site, generated files, ports and registry checks; doctor packs each
package (`npm pack`), runs the rulebook suites for its kind *in* the package
(reported as `rulebook:<suite>@<path>`), and checks the loader class in each
component package. publish-command and example-pages stay repo-wide, at the root.
Without `packages` the root is the one package — doctor warns when npm workspaces
exist but aren't listed, and doesn't pack a private workspace root.

## Vite preset

```ts
// vite.config.ts
import { defineComponentConfig } from '@keenmate/web-components-devkit/vite';
export default defineComponentConfig();

// with repo-specific bits
export default defineComponentConfig({
  plugins: [shadowCssPlugin()],
  overrides: { optimizeDeps: { entries: ['index.html', 'examples-*.html'] } },
  getOverridesCallback: (env, config) => ({ /* env-dependent bits */ }),
});
```

| Command | Result |
|---|---|
| `vite` | dev server on `kmwc.ports.dev` (strict, never hops ports) |
| `vite build` | library: `dist/<fileName>.js`, `.umd.js`, `style.css`, rolled-up `.d.ts` |
| `vite build --mode examples` | static examples site → `dist-examples/` (every root `*.html` is a page) |
| `vite preview --mode examples` | serves the built site on the preview port (`ports.dev + 1`) |

The preset defines `__VERSION__`, `__PACKAGE_NAME__`, `__AUTHOR__`,
`__LICENSE__`, `__REPOSITORY__` and `__HOMEPAGE__`. For a hand-assembled config
(monorepos, showcases), use the plugin on its own: `createExamplesPlugin()`.

## e2e suites — `/playwright` and `/fixtures`

The shape of a suite is the rulebook's `testing.md` (C-TE checks, run by `kmwc doctor`);
these two entries implement it. Types: `src/playwright/index.d.ts`, `src/fixtures/index.d.ts`.

### The preset

```ts
// playwright.config.ts
import { definePlaywrightConfig } from '@keenmate/web-components-devkit/playwright';
export default definePlaywrightConfig();                       // chromium, firefox, webkit
export default definePlaywrightConfig({ hasTouchProjects: true }); // + touch-chromium, touch-webkit
```

baseURL (`http://127.0.0.1:<port>` — the Vite preset binds IPv4, because "localhost" can resolve
to ::1 only and Firefox then gets connection refused) and the `npm run dev` web server come from
`kmwc.ports.dev`; workers are Playwright's default (half the cores), on CI too. Trace and video
only on the first retry (CI retries twice; local runs don't retry, so they record nothing),
screenshots on failure. The default projects are
Chromium, Firefox (at most 2 workers) and WebKit at 1440×1024; `hasTouchProjects` adds a
Pixel 7 and an iPhone 14 that run only `*.touch.spec.ts` (the desktop projects skip them).
`projects` replaces the list — `getDefaultProjects(devices)` gives you the defaults to extend.
Scripts: `test:e2e` = `--project=chromium` (development, the `/publish` gate), `test:e2e:all` =
every project. Neither passes `--workers`, and `test:e2e:all` no `--project` — the preset owns
both (doctor warns). On Windows, run WebKit on its own (`--project=webkit`). With a `vitest.config.*`,
`kmwc sync` adds `test:unit` (`vitest run`) and `test:unit:watch`; the scaffold's config takes the
build constants from `generateBuildDefines(getKmwcConfig())`, so `src/index.ts` imports under vitest.
`make test` runs `test:unit` (nothing in a repo without unit tests).

Playwright reuses a server already on the dev port. Before any test runs, the preset asks it which
checkout it serves (`GET /__kmwc/root`, answered by the examples plugin) and fails the run when it
is another one — a git worktree or a second clone of the repo shares the port, and its code would be
tested in place of yours. Stop that server, or give the run another `kmwc.ports.dev`. A server
without the endpoint (an older devkit, a custom server) is used as before.

### The base test

```ts
// e2e/fixtures.ts — specs import test / expect (and the helpers) from here
import { test as base } from '@keenmate/web-components-devkit/playwright';
export * from '@keenmate/web-components-devkit/playwright';
export * from './helpers';
export const test = base.extend<{ /* the repo's own fixtures */ }>({});
```

| Fixture | Does |
|---|---|
| `pageErrors` (auto) | fails a test whose page threw an uncaught error — when the test otherwise passed (a `test.fail()` test too); a test that provokes one names it with `expectPageErrors` |
| `consoleErrors` (auto) | fails a test whose page logged a `console.error` or whose request failed — `HTTP 404: <url>` / `request failed: <url> (…)`, the same in every browser; at load too — when the test otherwise passed. Not counted: warnings, a cancelled request, favicon.ico, a made-up `*.test` / `*.invalid` host that doesn't answer and Firefox's "Cross-Origin Request Blocked" line about it (a CSS mask, a font) — an error status still counts. Nor Firefox's "The invalid form control … is not focusable" about a form-associated host that can't take focus itself: it still focuses the validity anchor (Chromium's "An invalid form control …" — the anchor can't take focus — counts). A test that provokes one names it with `expectConsoleErrors` |
| `shouldServeTestHosts` (option) | `test.use({ shouldServeTestHosts: true })`: `https://<any>.test/…` answers 200 with an empty body of its extension's type (1×1 PNG / SVG, `{}`, empty CSS / JS, readable cross-origin) — for a test that needs the load to succeed. Off by default: a route turns the page's HTTP cache off. A test's own `page.route` wins. `*.invalid` always fails |
| `consoleMessages` | the page's console as `{ type, text }` |
| `fixedTime` (option) | `test.use({ fixedTime: '2026-01-15T10:00:00Z' })` fixes every page's clock (`Date`); timers keep running, `page.clock.install()` + `runFor` still work after it |
| `ignoredPageErrors` (option) | RegExps the guard lets pass — a browser's own noise (WebKit's `ResizeObserver loop …`), with a comment why |
| `ignoredConsoleErrors` (option) | RegExps the console guard lets pass — a browser's own noise, with a comment why; never the component's own errors |

Options go in `test.use(…)`, `base.extend({ fixedTime: ['…', { option: true }] })` or the
config's `use`.

It extends the runner's own `@playwright/test` (resolved from the component), so a linked
devkit never loads a second copy.

### Spec helpers (`/playwright`)

| Export | Does |
|---|---|
| `loadFixture(page, 'area')` | opens `/test/area.html` and waits for its ready signal; fails with the page's message when it timed out |
| `waitForFixtureReady(page)` | the same wait after a `page.reload()` |
| `getRecordedEvents(page, name \| { name, currentTarget, target }?)`, `getRecordedCalls(page, name?)` | what the recorders stored; `currentTarget: '#single'` keeps one recorder's records (`'[#document]'` the spec-side document recorder's) |
| `getRecordedTimeline(page)` | events and calls in one order (`kind: 'event' \| 'call'`) — "callback, then event" |
| `getRecordedSteps(page, { mapEntry? })` | the timeline as labels: `['onBeforeOpen', 'open event']`; `mapEntry` writes your own |
| `getFocusedElement(page)` | `{ tagName, id, className, text }` of the element that really has focus — `activeElement` followed into open shadow roots — or null |
| `clearRecordings(page)` | forget events and calls, empty the logs |
| `attachEventRecorder(locator \| page, names)` | record from the spec — an element a test creates, `document` for a Page |
| `attachCallRecorder(locator, 'onOpen', { returnValue? })` | the same for a callback property: the element's `onOpen` records its calls (`getRecordedCalls`, in the timeline with events) |
| `getLogLines(page, 'area')` | lines of `<pre data-testid="area-log">` |
| `getProperty` / `callMethod(locator, …)` | a property / a method's awaited result, made serializable in the page (a `Set` arrives as an array, a `File` as `{ name, size, type }` — `page.evaluate` alone gives `{}`) |
| `setProperty` / `setAttribute(locator, …)` | then await the element's `whenSettled()` when it has one; `setAttribute(…, null)` removes |
| `attachClipboardRecorder(page, { shouldFail? })`, `setClipboardFailing(page, bool \| apis)`, `getClipboardText(page)` | `writeText`, `readText` and the `execCommand('copy')` fallback in every engine (no permissions, no OS clipboard); `shouldFail` for the "copy failed" path — `['writeText']` fails only the async API, so a component's fallback runs |
| `pressModChord(page, 'k')`, `getModKeycap(page, 'k')`, `checkApplePlatform(page)` | core's `Mod`: ⌘ when the page sees an Apple platform, Ctrl elsewhere — decided in core's order (`window.components.os`, Client Hints, `navigator.platform`, the user agent: WebKit keeps a Mac user agent on every host), while Playwright's `ControlOrMeta` follows the host, not the page; the keycap is `⌘K` / `Ctrl+K` |
| `VIEWPORTS.phonePortrait` / `.phoneLandscape` / `.tabletPortrait` / `.desktop` | shared sizes |
| `waitForAnimations(locator)` | waits for every finite CSS transition / animation on the element, its subtree and its shadow trees — after a hover, a theme switch, an opening panel |
| `waitForFrames(page, count = 2)` | waits for animation frames in the page — for work a component defers to `requestAnimationFrame` that leaves no state to wait for (wait for the state when there is one) |
| `expectSettled(read, expected, { duration?, message? })` | polls until `read()` equals `expected`, then holds it for the `expectUnchanged` window — "closes and stays closed" |
| `expectUnchanged(read, { duration?, message? })` | reads a value, keeps reading it for `UNCHANGED_DURATION` (300 ms) and fails on the first change; returns it — "stays open", "no second event": `expect(await expectUnchanged(() => isOpen(picker))).toBe(true)` |
| `expectConsoleErrors(consoleErrors, [/…/])`, `expectPageErrors(pageErrors, [/…/])` | the test provoked these errors: waits until each pattern matched one, then takes out only the matches — an unrelated error still fails the test. A pattern matching any text (or with `g` / `y`) throws. Name the component's own words only: the browsers print a log line differently — Chromium appends the stack, WebKit applies `%c` and prints a logged `Error` as just `Error`, without its message |
| `attachFixtureInitScript(page, (hooks, arg) => …, arg)` | runs before the page's scripts with `window.fixture` already made — a spy on a prototype, a list it fills; pass spec values in `arg` (it is sent as source) |
| `getRenderedColors(locator, { canvasColor?, foregroundProperty? })` | `{ foreground, background }` — the text colour and the opaque background behind it (own + ancestors' backgrounds in the flat tree, over the page canvas: white in light mode, dark in dark mode) |
| `getRenderedContrast(locator, { canvasColor?, foregroundProperty? })` | the WCAG ratio of those two; `foregroundProperty: 'outline-color'` measures a focus ring (or a border) against the same background |
| `getContrastRatio`, `parseColor`, `getCompositeColor`, `getRelativeLuminance`, `getRgbaColors` | the parts (`getRgbaColors(locator, colors)` resolves `oklch()` / `color-mix()` / `var(--x)` / `light-dark()` inside the element, so its custom properties and color-scheme apply) |

### Fixture pages (`/fixtures`, browser-side)

```html
<script type="module">
  import '/src/index.ts';
  import '@keenmate/web-components-devkit/fixtures/style.css';
  import { attachEventRecorder, createCallRecorder, ensureFixtureHooks, markFixtureReady } from '@keenmate/web-components-devkit/fixtures';
  const picker = document.getElementById('single');
  attachEventRecorder(picker, ['change']);            // → window.fixture.events (+ the page's -log <pre>)
  picker.onBeforeOpen = createCallRecorder('onBeforeOpen', () => true); // → window.fixture.calls
  ensureFixtureHooks().pump = (count) => { /* … */ };  // the page's own hooks, under window.fixture
  markFixtureReady();                                 // <html data-fixture-ready> once defined + settled
</script>
```

- **`markFixtureReady({ shouldAwaitDefinitions, shouldAwaitSettled, timeout })`** — waits for every
  custom element to be defined, then for `whenSettled()` of every element that has one (core
  elements; a `defer`red one is skipped — it settles only once released), then two frames. Call it
  after the page's own setup (data fetched, options set). After `timeout` (10 s) it sets
  `<html data-fixture-error="…">` naming what it waited for, and `loadFixture` fails with that.
  Async work the page starts itself (a fetch, an index built in batches) is the page's to await
  before the call — the module only knows definitions and `whenSettled()`.
- **Reserved keys:** `window.fixture.events`, `.calls`, `.clipboard` and `.kit` are the devkit's.
  A page that puts its own value there (a log keyed by event name) gets an error naming the key
  instead of the ready signal. A classic script that runs before the module writes
  `(window.fixture ??= {}).x = …`, never `window.fixture = { … }`.
- **An event record** is `{ name, target, currentTarget, detail, bubbles, composed, order }`:
  `target` dispatched it, `currentTarget` is where the recorder listens (`[#document]` on
  `document`), `order` is its place in the page's one timeline of events and calls.
- **`attachEventRecorder(element, names, { mapDetail, logTestId, renderLogLine })`** — `mapDetail(detail, event)`
  replaces what is recorded and printed (a projection of a big detail, or a fact only true at
  dispatch time: `() => picker.selectedValue`); a string prints as is (`change: on`).
  `logTestId` picks the log on a page with several; `renderLogLine(name, detail)` writes the line
  itself, for a suite whose specs read an older format (`` (name, detail) => `${name}:${detail}` ``). `createCallRecorder(name, impl, { mapArgs })`
  does the same for arguments (a file name instead of the `File`).
- **`mapToSerializable`** (what every recorder stores): `Set` → array, `Map` → object,
  `File` / `Blob` → `{ name, size, type }`, `Error` → `{ name, message }`, `AbortSignal` →
  `{ aborted, reason }`, element → `<tag#id>`, function → `[function name]`, deeper than 6
  levels → `[…]`.
- A page that creates `window.fixture` itself (a classic script, an init script) keeps it —
  `ensureFixtureHooks()` only adds the missing lists.

## Tool versions

The devkit's `package.json` is the one place the test and build tool versions are set: its
`peerDependencies` (`vite`, `vitest`, `happy-dom`, `jsdom`, `@playwright/test`) and
`engines.node`. A component declares each tool it uses inside that range — same major, a minimum
no lower than the devkit's — and the same `engines.node`; `kmwc doctor` reports anything else
under `deps` (rulebook `testing.md` → "Tool versions", C-TE-15), in workspace packages too. A new
major is a devkit release first, then a bump in each repo. `kmwc new` writes the current ranges.

Built CSS (the library and the examples site) targets Chrome / Edge 123, Firefox 128 and Safari 18
(`build.cssTarget`): the first browsers with `light-dark()`. Below them Vite 8's CSS minifier rewrites
`light-dark()` into variables that resolve where a token is defined, so a `data-theme="dark"`
section would keep light tokens.

Unit tests: happy-dom is the default environment, jsdom per file where happy-dom lacks the API
(`attachInternals`, adopted stylesheets, strict CSS values) — rulebook `testing.md` → "Unit tests".

## `/examples` — what a page script can import

The kit mounts itself on every example page (see [examples.md](examples.md)); a page
imports from `@keenmate/web-components-devkit/examples` only for the opt-in parts or to
drive a part by hand. Types: `src/examples/index.d.ts`.

| Export | Does |
|---|---|
| `attachControlsPersistence(pageId, root?)` | saves the inputs / selects of `.controls` rows and `.control-panel`s to localStorage and restores them on reload through the page's own listeners; returns `{ clear() }` |
| `renderExamplesIndex({ pages, title?, tagline?, links?, containerElement? })` | the landing page: header, cards, footer, cross-page chapter nav |
| `appendLogLine(panel, { name, detail?, variant?, time? })` | one `.log-line` in a `.log-panel`; `variant` = `info` \| `success` \| `warning` \| `danger` |
| `mapToEscapedHtml(value)` | escape `& < > " '` — whenever a page builds markup from data |
| `mountExamplesKit()` | remount the page-level parts after sections were rendered late (after a fetch) |
| `mountChapterNav(navConfig?)`, `mountSpotlight()`, `mountThemeSwitch()`, `mountPageFooter()` | one part on its own; the nav, spotlight and theme switch return a handle with `unmount()` (null when they render nothing), the footer its element (null on the index page, which draws its own) |
| `attachChapterLinks()`, `scrollToChapterHash(hash?)` | short chapter links (`#th07`, `#th7`, a heading slug) |
| `attachCopyLinks()`, `copyText(text)`, `getSectionUrl(sectionId, canonicalOrigin?)` | the copy-link buttons and the clipboard they use |
| `attachDemoCopyButtons(root?)`, `attachStackedTables(root?)`, `renderVersionBadges(root?)` | Copy buttons, phone-stacked tables, version badges |
| `attachCssVariableControls(root?)`, `renderCssVariablesText()` | the `data-kmwc-css-variable` controls, their readout, reset and font link (mounted automatically) |
| `attachValueReadouts(root?)`, `renderValueText(value)` | `<pre data-kmwc-value-readout>` kept on an element's property (mounted automatically) |
| `attachDemoWiring(root?)`, `parseCallSpec(text)` | `data-kmwc-call` buttons, `data-kmwc-attribute` controls, `data-kmwc-event-log` panels, `data-kmwc-clear` and `data-kmwc-reset` buttons (mounted automatically; call it for controls and logs added later — call and clear buttons work anywhere) |
| `attachWidthReadouts(root?)` | keep every `.width-readout[data-kmwc-width-readout]` on the live width of what it measures (mounted automatically; call it for readouts added later) |
| `setTheme(theme)`, `getSavedTheme()` | `light` \| `dark` \| `auto` on `<html data-theme>`, remembered |
| `searchChapters(chapters, query)`, `hasMatchingField(fields, needle)`, `renderHighlightedText(text, needle)` | the spotlight's search (core's standard search: accents and case ignored) |
| `ensureSectionAnchors()`, `generateSlug()`, `getHeadingLabel()`, `getChapterCode()`, `mapToCodeKey()`, `findSectionByHash()` | the one section / slug algorithm the nav, copy-links and spotlight share |
| `getPageConfig()`, `attachDomReadyHandler(handler)` | the injected page config (with defaults off the plugin); run once the DOM is parsed |
| `INDEX_PAGE_CLASSES`, `PAGE_FOOTER_CLASSES`, `LOG_LINE_CLASSES`, `LOG_LINE_VARIANT_CLASSES` | the classes a hand-built index, footer or log panel uses |
| `THEMES`, `DEFAULT_THEME`, `THEME_ATTRIBUTE`, `THEME_STORAGE_KEY` | the theme names, `data-theme` and the saved choice's localStorage key |
| `CHAPTER_CODE_PATTERN`, `FONT_LINK_LOAD_EVENT` | `TH07 · Title` → the code; the `document` event after a font link loads |
