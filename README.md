# Keenmate Web Components

The index of Keenmate's web components **and** the shared tooling that keeps
them in the same shape: `@keenmate/web-components-devkit`.

- **[Catalogue](#catalogue)**: every component, library, showcase and test
  harness, with CSS prefixes, dev ports and links. It's
  generated from [`components.json`](components.json).
- **[Devkit](#the-devkit)**: one Vite preset, one examples kit, one Playwright
  preset and the `kmwc` CLI, instead of a diverged copy of each in every repo.

> **The rules** — component structure, naming, CSS, theming, README, Custom
> Elements Manifest, publishing — live in the BlissFramework rulebook
> (`BlissFramework/guidelines/web-components/`, plus the JS coding guidelines
> in `BlissFramework/web/docs/coding-guidelines-javascript/`). The devkit
> **generates** what the rulebook asks for (`kmwc new`) and **checks** it
> (`kmwc doctor` runs the rulebook's `*.checks.sh` suites). Runtime code shared
> between components (BlissElement, the input table, converters, logging,
> positioning) lives in [`@keenmate/web-components-core`](../web-components-core).
> Nothing here ships inside a component's bundle.

## What's New in v1.0.0-rc15

Upgrade guide: the [1.0.0-rc15 release notes](release-notes/1.0.0-rc15.md); full list: the
[CHANGELOG 1.0.0-rc15 section](CHANGELOG.md).

- **Examples kit — link previews with a card image** — A link to an example site pasted into Slack, Teams or a social network showed only the page title. Every page now carries a description, Open Graph tags, a Twitter card and `<link rel="canonical">`, written by the layout from `kmwc:title`, the new `kmwc:description` (else the subtitle, else `kmwc.tagline`) and `kmwc.examples.canonicalOrigin`. The new `kmwc social-image` command draws `social.png` (1200×630): the component's title, tag and tagline on its colours, with the official Keenmate logo on a translucent dark plate so its red stays visible on every gradient. Commit the file; the config picks it up as `examples.socialImage`, pages get a large-image card, and the examples build copies it next to the pages. Doctor warns when a site's previews would have no URL, no description or no image.
- **Registry — every repo has its own colours** — Five repos shared one purple accent. `components.json` entries now carry an `accent` pair (`[start, end]`), which is both the example site's accent and the preview card's gradient; daterangepicker, commandpalette, dropzone and core got their own, and multiselect and treeview keep theirs. A unit test rejects a pair two repos share and a colour too light for white text (WCAG 3:1). `kmwc.theme` in a component's `package.json` still overrides the registry, but doctor now warns about it, so the colours live in one place.
- **Examples kit — the kit's buttons no longer cover a component's phone sheet** — The chapter nav, theme switch and spotlight trigger had a bare `z-index: 9000`, above core's modal tier (7000) where every phone sheet opens. On web-multiselect's phone sheet they sat over the ✕, and a tap on the chapter nav did nothing. The kit's chrome now sits just under `--base-z-modal-backdrop` (`--kmwc-z-index-chrome`), so every core overlay covers it, and the spotlight dialog takes the modal tier like web-commandpalette.
- **Spotlight — caught up with web-commandpalette and core** — The chapter spotlight mirrors web-commandpalette, which had moved 45 commits ahead, mostly onto core; where wcp now calls a core function, the kit mirrors that function (it still imports neither). Search is core's standard Keenmate search, so accents and case are ignored (`ces` finds `Český`) and the highlight covers the source letters. Closing plays wcp's exit animation, and the phone sheet's header is core's sheet chrome with its 44px round ✕. Ctrl/⌘+K matches exactly like core's `Mod+K`, and the body lock is core rc26's shared `lockBodyScroll`, so closing the spotlight no longer unlocks the page under a component's open sheet.
- **Make — `image-logs`, `image-push` and the new registry** — The generated Makefile gains `make image-logs` (follow the examples container) and `make image-push` (push the image named in `IMAGE_NAME`). The default examples image is now `registry.keenmate.dev/<id>-examples:prod` (was `registry.km8.es`); a repo that sets `kmwc.image.name` keeps its own. Run `kmwc sync` to pick both up.
- **Examples kit — pages with `İ` and renamed options** — The kit never loaded on a page with an `İ` before its last `</body>`: `'İ'` lower-cases to two characters, so the script tag was cut into `</body>` and the page had no kit CSS or JS (web-components-core's search page, since rc07). Controls persistence also left a `<select>` empty when a saved value's option had been renamed, and a stacking table didn't label rows a script wrote after load. All three are fixed.

## What's New in v1.0.0-rc14

Upgrade guide: the [1.0.0-rc14 release notes](release-notes/1.0.0-rc14.md); full list: the
[CHANGELOG 1.0.0-rc14 section](CHANGELOG.md).

- **Examples kit — syntax-highlighted code, no highlighter on the page** — Code blocks were plain grey text: the kit styled `.keyword` / `.string` classes, but nothing added them. `<kmwc-demo>` code is now highlighted by [Shiki](https://shiki.style) when the page is composed (at build time and on each dev request), so pages load no highlighter and the Copy button still copies the exact text. A hand-written `.code-block` opts in with `data-language` (`html`, `js`, `ts`, `css`, `json`, `svelte`, `sh`) and gets the Copy button too; a block without it stays as written, because it may be an output a script fills, and an unknown language fails the page. The colours are the kit's `--kmwc-code-*` tokens, not a Shiki theme, with new `type` and `tag` colours. Shiki is a devkit dependency, so components need no change.
- **Examples kit — API tables stack into cards on a phone** — Below 768 px a `.reference-table` turns every row into a card: the name is its title, and every other cell sits under its column's header. The kit copies the headers onto the cells as `data-label` (a label the page wrote wins) and adds table ARIA roles, which `display: block` would otherwise cost in Safari, so existing pages need no markup change. A table read down its columns (sizes, a comparison grid) keeps the sideways scroll with `.table-scroll`; any other table can opt in with `.table-stack`. Before, a long option name forced a sideways scroll and squeezed the description column to about two words per line.
- **Examples kit — whole names in API tables** — The first-column `<code>` of a `.reference-table` no longer breaks mid-word or at a hyphen, so `before-month-change-callback` stays on one line, and a long name widens its column instead. `<code>` anywhere in a table now breaks only a word that can't fit at all; before, a Default column next to a long name was squeezed to `fals|e`. Pages that carried their own nowrap rule for this (svelte-treeview's SF04) can drop it.
- **Examples kit — code blocks on a phone** — Swiping a long code block sideways used to carry the Copy button away with the code, because the frame itself was the scroll container. Now the `<pre>` inside scrolls and the button stays in the corner. A phone's overlay scrollbar no longer lies on the last line of code or the last row of a scrolling table. "Copied!" was dark green on the dark code surface in light mode (1.4:1) and now has its own code-surface colour. The code comment and keyword colours are a little lighter to pass WCAG AA on that surface.

Earlier releases: the [1.0.0-rc13 release notes](release-notes/1.0.0-rc13.md); [CHANGELOG](CHANGELOG.md).

## Catalogue

<!-- kmwc:catalogue:start — generated by `npm run readme`, do not edit inside -->
### Components

| Component | Package | Prefix | Dev port | Links | Devkit | About |
|---|---|---|---:|---|:---:|---|
| **web-multiselect** | `@keenmate/web-multiselect` | `ms` | 12100 | [repo](https://github.com/keenmate/web-multiselect) · [examples](https://examples.web-multiselect.keenmate.dev) · [docs](https://web-multiselect.keenmate.dev) · `web-multiselect-showcase` · `web-multiselect-docs` | ✅ | Lightweight multiselect web component with typeahead search, rich content support, and excellent keyboard… |
| **web-daterangepicker** | `@keenmate/web-daterangepicker` | `drp` | 12200 | [repo](https://github.com/keenmate/web-daterangepicker) · [docs](https://web-daterangepicker.keenmate.dev) · `web-daterangepicker-showcase` | ✅ | Lightweight date picker web component with excellent keyboard navigation and range selection |
| **web-treeview** | `@keenmate/web-treeview` | `wtv` | 12300 | [repo](https://github.com/keenmate/web-treeview) · `web-treeview-showcase` | ✅ | Lightweight treeview web component with hierarchical data display, search, expand/collapse, drag-drop, and… |
| **web-commandpalette** | `@keenmate/web-commandpalette` | `cp` | 12400 | [repo](https://github.com/keenmate/web-commandpalette) · [examples](https://examples.web-commandpalette.keenmate.dev) | ✅ | Framework-agnostic command-palette web component — modes, multi-step commands, scoped + global search,… |
| **web-dropzone** | `@keenmate/web-dropzone` | `dz` | 12500 | [repo](https://github.com/keenmate/web-dropzone) | ✅ | Lightweight file dropzone web component with drag-drop, previews, validation, and multiple display modes. |
| **web-grid** | `@keenmate/web-grid` | `wg` | 12600 | [repo](https://github.com/keenmate/web-grid) · [docs](https://web-grid.keenmate.com) · [showcase](https://web-grid.keenmate.com) | ✅ | Framework-agnostic data grid web component with sorting, filtering, inline editing, and keyboard navigation |
| **web-editor** | `@keenmate/web-editor` | `we` | 12700 | [examples](https://examples.web-editor.keenmate.dev) | ✅ | Keenmate Web Editor — a framework-agnostic WYSIWYG / Markdown editor built on ProseMirror. |
| **web-switch** | `@keenmate/web-switch` | — | 12800 | [repo](https://github.com/keenmate/web-switch) | — | Framework-agnostic web component wrapper for @keenmate/svelte-switch. Works with React, Vue, Angular, or… |
| **web-timepicker** | — | — | 12900 | — | — | Vanilla-JS prototypes (spiral / slider time pickers); no package yet. |
| **web-wysiwyg** | — | — | 13000 | — | — | ProseMirror exploration; superseded by web-editor. |

### Shared libraries

| Library | Package | Dev port | About |
|---|---|---:|---|
| **web-components-core** | `@keenmate/web-components-core` | 15000 | Runtime foundation: BlissElement, reactive input table, converters, logging, positioning, CEM preset. |
| **web-components** | `@keenmate/web-components-devkit` | 15100 | This repo — dev/demo/build tooling (Vite preset, examples kit, kmwc CLI). |
| **pure-css** | `@keenmate/pure-css` | 15200 | CSS framework mirroring the base-css-variables token contract (demo site + e2e on the dev port). |
| **base-css-variables** | `@keenmate/base-css-variables` | 15300 | The shared --base-* token contract (base-variables.css) + base-contract-check; examples site + e2e on the dev port. |

### Showcases, docs & test harnesses

| Repo | Kind | For | Dev port | About |
|---|---|---|---:|---|
| web-multiselect-showcase | showcase | web-multiselect | 16000 |  |
| web-daterangepicker-showcase | showcase | web-daterangepicker | 16100 |  |
| web-treeview-showcase | showcase | web-treeview | 16200 |  |
| web-grid-showcase | showcase | web-grid | 16300 | [https://web-grid.keenmate.com](https://web-grid.keenmate.com) |
| web-multiselect-docs | docs | web-multiselect | 16400 | Content-only docs (keendocs). |
| web-component-framework-test | test | — | 17000 | Smoke + contrast tests inside CSS host frameworks (plain / Bootstrap / …). |
| web-multiselect-test | test | web-multiselect | 17100 | npm-install vs direct-file consumption checks before publishing. |
| web-multiselect-positioning-demo | test | web-multiselect | 17200 | Single-page positioning repro. |
| web-playground | test | web-components | 17300 | Devkit e2e test bed — a component scaffolded with `kmwc new`, linked to this repo. |

**Ports** — a block of 100 per repo: dev server = **Dev port**, preview = +1, examples image = +10. Each kind numbers its blocks by 100 inside its own range (component 12100–14900 · library 15000–15900 · showcase & docs 16000–16900 · test 17000–17900), so any number of repos run side by side without collisions and a new component lands next to the others. `kmwc doctor` checks a repo against its block; `kmwc new` takes the next free one.
<!-- kmwc:catalogue:end -->

To add or change a row, edit [`components.json`](components.json) and run
`npm run readme`. Descriptions and the Devkit ✅ are read from the
sibling checkouts next to this repo. `npm run readme:check` fails when the
table is stale. Prefixes mirror the reserved-prefix table in the rulebook's
`base-variables.md`, which stays the authority.

---

## The devkit

### Why

Before the devkit, every component repo carried its own copy of
`examples-shared.css` (six copies, six different versions),
`examples-chapter-nav.js` (three versions), `examples-copy-link.js`,
`examples-controls-store.js`, `plausible-snippet.html`,
`check-variable-manifest.mjs`, a `vite.config.ts`, a `Dockerfile`, an
`nginx.conf` and a `Makefile`. A fix made in one repo never reached the others.
web-treeview forked the whole 980-line stylesheet just to change purple to
green. Two components shared a dev port and three shared an image port.

The devkit owns all of that. A component states what's specific to it **once**,
in `package.json#kmwc`, and gets the rest.

### What a component gets

| Piece | Import / command | Replaces |
|---|---|---|
| Vite preset | `@keenmate/web-components-devkit/vite` → `defineComponentConfig()` | per-repo `vite.config.ts`, `vite.examples.config.ts` |
| Examples kit (auto-injected) | shared styles, chapter nav, copy-link buttons, theme switch, version badge, page footer, analytics | `examples-shared.css`, `examples-chapter-nav.js`, `examples-copy-link.js`, `plausible-snippet.html`, Dockerfile `sed` |
| Fragment pages | `<meta name="kmwc:title">` pages + `<kmwc-include>` partials + `<kmwc-demo>` (live markup = snippet) | the head / header / container boilerplate copied into every page, hand-copied `.code-block` snippets |
| Examples helpers | `@keenmate/web-components-devkit/examples` → `attachControlsPersistence`, `renderExamplesIndex`, `mountExamplesKit` | `examples-controls-store.js`, 150 lines of inline index-page CSS |
| Playwright preset | `@keenmate/web-components-devkit/playwright` → `definePlaywrightConfig()` | per-repo `playwright.config.ts` |
| Generated files | `kmwc sync` | hand-edited `Dockerfile`, `nginx.conf`, `Makefile`, `.dockerignore` |
| Standard check | `kmwc doctor` (devkit checks + the rulebook's `*.checks.sh`) | — |
| Manifest check | `kmwc check-vars` | 3 diverged `check-variable-manifest.mjs` |
| Release gate | `kmwc check-release` (used by `make publish` / `publish-rc`) | — |
| Scaffolder | `kmwc new web-<name> --prefix <p>` | copy-pasting the last repo |

### Install

```
npm i -D @keenmate/web-components-devkit vite@^7
```

To develop against a local checkout of this repo, keep the semver range in
`package.json` (Docker builds install from the registry) and link it:

```
cd ../web-components && npm link
cd ../web-<component> && npm link @keenmate/web-components-devkit
```

Peer dependencies (`vite`, `@playwright/test`) are always resolved from the
**component's** `node_modules`, so a linked devkit doesn't load a second copy.

### `package.json#kmwc`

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
    "cssFileName": "style",                      // default; keeps dist/style.css on Vite 7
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
only the rulebook suites that apply to a library (see below).

**A monorepo** (npm workspaces, e.g. web-dropzone: a private root with the example
site, `packages/web-dropzone` + `packages/web-dropzone-core`) lists its published
packages in `kmwc.packages`, each with its kind. The root keeps the devkit's
example site, generated files, ports and registry checks; doctor packs each
package (`npm pack`), runs the rulebook suites for its kind *in* the package
(reported as `rulebook:<suite>@<path>`), and checks the loader class in each
component package. publish-command and example-pages stay repo-wide, at the root.
Without `packages` the root is the one package — doctor warns when npm workspaces
exist but aren't listed, and doesn't pack a private workspace root.

### Vite preset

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

### Examples kit

The plugin injects the kit into every **root-level** `*.html` page. Pages under
`test/` (Playwright fixtures) are left alone, and any page can opt out with
`<html data-kmwc="off">`.

#### Fragment pages — no copied boilerplate

A page without `<html>` is a **fragment**: it carries only its own content,
and the plugin wraps it in the devkit layout (head, entry script, header with
back link / title / subtitle, container). The whole file:

```html
<meta name="kmwc:title" content="Tree of Options">
<meta name="kmwc:subtitle" content="Hierarchical options via a materialized path-member…">
<link rel="stylesheet" href="examples-local.css">   <!-- moved into <head> -->

<kmwc-include src="partials/no-collapse-note.html" title="No collapse"></kmwc-include>

<div class="card">                                   <!-- each h2 = a chapter -->
    <h2>TR01 · Basic tree</h2>
    <kmwc-demo>
        <web-multiselect id="tree" path-member="path"></web-multiselect>
        <script type="module" data-kmwc-show>
            document.getElementById('tree').options = [{ value: 'fruit', label: 'Fruit', path: '1' }];
        </script>
    </kmwc-demo>
</div>

<script type="module">
    import { attachControlsPersistence } from '@keenmate/web-components-devkit/examples';
    attachControlsPersistence('tree');
</script>
```

| Construct | Does |
|---|---|
| `<meta name="kmwc:title">` (required), `kmwc:subtitle`, `kmwc:body-class` | header + `<title>`, body classes |
| `<meta name="kmwc:description">` | the page's link-preview text (default: the subtitle, else `kmwc.tagline`) |
| `<meta name="kmwc:layout" content="bare">` | head only, no header/container (the index page) |
| `<meta name="kmwc:entry" content="none">` | skip the component entry script (default `/<kmwc.library.entry>`, loaded in `<head>` so the element is defined before page scripts run) |
| `<link>` / `<style>` anywhere in a fragment | moved into `<head>` |
| `<kmwc-include src="partials/x.html" some-param="v">inner</kmwc-include>` | the partial with `{{someParam}}` and `{{content}}` filled in; nests; cycles are an error; unknown `{{…}}` stay as written |
| `<kmwc-demo>markup</kmwc-demo>` | the markup live **and** as a code block of exactly that markup (copy button included) — a snippet can't drift from its demo. `<script data-kmwc-show>` inside runs and is shown too. Attributes: `preview-class`, `markup-hidden`, `code-hidden`. The code is syntax-highlighted at build time |
| `<div class="code-block" data-language="svelte"><pre><code>…</code></pre></div>` | a hand-written block highlighted like a demo's code, when its code is plain escaped text: `html`, `js`, `ts`, `css`, `json`, `svelte`, `sh` (and their aliases); another language fails the page. It gets the demo's Copy button too, unless it has a button of its own. Without `data-language` a block stays as written, with no button (it may be an output a script fills) |
| `data-kmwc-snippet` on a hand-written `<details>` / `.code-block` (or its `<pre>`) | a reference snippet that mirrors no demo on purpose (an API listing that happens to name a live id) — doctor's hand-copied-snippet check skips it |

Tags inside HTML comments are never expanded; a comment *inside* a
`<kmwc-demo>` stays in its live markup and shown code. A `<kmwc-demo>` without
its own `</kmwc-demo>` (or nested in another) fails the page. Partials live in the repo's
`partials/` folder (a change reloads the dev server page); shared demo data
belongs in `examples-data/*.js` modules imported by pages. Full documents
(`<html>…`) pass through untouched, so pages migrate one at a time — `kmwc
doctor` lists the ones still repeating the head/header boilerplate, and warns
about every hand-written code block that copies a live demo on its page (wrap
the demo in `<kmwc-demo>` instead).

**Link previews.** Every page — fragment or full document — gets the tags a chat app,
Slack, Teams, X or LinkedIn reads when a link is pasted, so it shows a card instead of a
bare title: `description`, Open Graph (`og:title` = the page title, `og:site_name` =
`kmwc.title`, `og:description`, `og:url`, `og:image`), a Twitter card and
`<link rel="canonical">`. The description is the page's `kmwc:description`, else its
subtitle, else `kmwc.tagline`. URLs need `kmwc.examples.canonicalOrigin` (a preview URL
must be absolute). The image is `social.png` in the repo root, drawn by `kmwc
social-image`: the title, tag and tagline (three lines at most) on the repo's colours with
the official Keenmate logo for dark backgrounds on a translucent dark plate, 1200×630.
Commit it; the config picks it up as `kmwc.examples.socialImage` and the examples build
copies it next to the pages (`socialImage` may also be any URL). A full document that
already has `og:title` keeps its own tags. `kmwc doctor` warns when the origin, the
description or the image is missing; `kmwc new` sets the origin to
`https://examples.<id>.keenmate.dev`.

**Colours.** Each repo's colour pair lives in the devkit `components.json` (`accent`:
`[start, end]`, one per repo, never shared — a unit test checks it and white text on
both ends). It is the example site's accent (`--kmwc-accent-color` / `-end-color`) and
the preview card's gradient. `kmwc.theme` still overrides it, but doctor warns: drop it
and let the registry decide. After a colour, title or tagline change, run `kmwc
social-image` again.

Highlighting is [Shiki](https://shiki.style) at build time (and on each dev
request), so pages load no highlighter. Its colours are the kit's
`--kmwc-code-*` tokens (`keyword`, `string`, `function`, `property`, `type`,
`tag`, `comment`), each at least 4.5:1 on the code surface in both themes.

- **Styles** live in `@layer kmwc`, so any unlayered rule beats them
  regardless of order (and the layered reset can never clobber a component).
  Tokens (`--kmwc-*`) read through the rulebook's `--base-*` taxonomy with
  `light-dark()` fallbacks, so a theme-designer theme restyles the demo page
  together with the component; colour literals live only in `tokens.css`.
  Re-theme a site with `kmwc.theme.accentColor`. The page vocabulary is
  unchanged from the old shared CSS — `.card`, `.example-section`, `.controls`,
  `.demo-area`, `.demo-card`, `.code-block`, `.note(.info|.success|.warning|.danger)`,
  `.grid`/`.card-grid`, `.reference-table` (+ `.table-*` modifiers), `.log-panel`, `.pill`,
  `.status-dot`, `.control-group`, the theming control panel (`.controls-header`, `.control-section`, `.section-desc`), buttons (`.btn-secondary`, `.btn-outline`,
  `.btn-danger`), `<kbd>` keys and `<mark>` search matches (the spotlight's look),
  `.push-end` (to the end of a flex row) — while everything the kit **generates** is prefixed BEM
  (`kmwc-chapter-nav__item--active`, `kmwc-copy-link--copied`, …).
- **Form controls** look the same on every page without a class: text fields,
  selects and list boxes (`multiple` / `size`), textareas, checkboxes, radios,
  switches (`<input type="checkbox" role="switch">`), ranges, colour and file
  inputs, fieldsets — modelled on pure-admin's forms and read through the
  `--base-input-*` / `--base-checkbox-*` / `--base-icon-check` contract. Inputs,
  selects and buttons share `--kmwc-control-height`, so a row of them lines up
  in any container, not only `.controls`. The rules are zero-specificity
  (`:where()`); `kmwc-native` on an element or an ancestor keeps the browser's
  own controls (a light-DOM component that draws its own inputs). A number field
  is 7rem wide; `.w-xs` / `.w-sm` / `.w-md` / `.w-lg` (4 / 6 / 9 / 12rem) size a
  short field without an inline style. The
  playground's `examples-forms.html` shows them all.
- **Tables:** any `<table>` gets a header fill, row lines and a hover tint;
  `.reference-table` is the full-width, fully bordered API table; the `<code>` names
  in its first column don't wrap. Modifiers
  combine — `.table-full`, `.table-bordered`, `.table-striped`, `.table-compact`
  (tighter cells; the controls in it shrink via `--kmwc-control-height`) — plus
  `tr.is-highlight` and a `.num` cell (right-aligned, tabular figures). On a phone
  a `.reference-table` stacks into cards (each cell under its column's header — the
  kit sets the `data-label`s, also on rows a script writes later), `.table-stack` stacks any other table, `.table-scroll`
  keeps a reference table a grid; any other wide table scrolls inside its card. See the playground's `examples-tables.html`.
- **Widgets:** `.log-panel` (light, following the theme; `--dark` for a console
  stream; the legacy `.event-log` / `.event-entry` markup renders the same). Lines keep their indentation; a
  `.log-line` takes one tone — `--ok`, `--info`, `--warn`, `--err`, `--muted`,
  the same five as `.pill` / `.status-dot` — and `--action` marks a "you clicked
  X" line. Timeline cells (`.log-line__seq`, `__time`, `__source`, `__name`)
  turn a line into aligned columns. **Write event-log lines with
  `appendLogLine(panel, { name, detail, variant })`** (`/examples`): one timeline
  line (time, name, detail — anything that isn't text is pretty-printed JSON),
  `variant` = `info` | `success` | `warning` | `danger`. Don't build entries with
  `innerHTML` templates. A `<pre class="log-panel">` is a text-fed
  log; `data-empty` shows while a panel is empty. Also `.mono`, `.check-list`
  (options one per line), `td.is-highlight`, `.display-sliders` and
  `.css-readout`. The playground's `examples-widgets.html` shows them all.
- **Theme switch** (top right) cycles light → dark → auto and sets
  `data-theme` on `<html>` — the same signal components react to via
  `:host-context([data-theme])`, so every example page is a dark-mode smoke
  test. The saved choice is applied before first paint.
- **Chapter nav and copy-link** share one section/slug algorithm, so the
  jump-list hashes and copied links always match. Floating UI is bundled (no
  CDN). At the bottom of a short page, the last chapter gets highlighted.
- **Spotlight (Ctrl/⌘+K)** searches every chapter of every example page: a
  chapter matches when its section code or heading text contains the query
  (`th7` finds `TH07`; uncoded `Summary` / reference sections are found by
  title), results are grouped by page with the current page first, ↑↓ / PgUp
  / PgDn / Home / End pick, Enter jumps, Ctrl/⌘+Enter opens a new tab. The
  Vite plugin builds the index from every page's `<h2>`s (includes resolved)
  as `virtual:kmwc-chapters`; the current page's chapters are read live, so
  script-rendered sections count too. Off with
  `kmwc.examples.isSpotlightEnabled: false` (a component that owns Ctrl+K
  itself; a page handler calling `preventDefault()` also keeps the key). It
  **mirrors** [web-commandpalette](https://github.com/keenmate/web-commandpalette)
  — markup, matching, keyboard map, open/close, CSS — without depending on it;
  see *Developing the devkit*.
- **Short chapter links**: `examples-theming.html#th07` (or `#th7`, or the
  slug of an uncoded heading, `#summary`) scrolls to that chapter on arrival
  — the codes from the rulebook's `example-pages.md` work as URLs.
- **Version badge**: any `[data-kmwc-version]` (or legacy `#version-badge`)
  shows `v1.2.3`, or `v1.2.3 (built …)` in a built site.
- **Landing page**: `renderExamplesIndex({ pages })` renders the header, cards,
  footer and cross-page nav from the registry plus `kmwc` config.
- **Page footer**: every other example page ends with the same line as the
  index footer — Keenmate, the repo's GitHub link, the devkit version — inside
  the layout's container (`.kmwc-page-footer`).
- **Late content**: the kit mounts one task after DOM-ready. Pages that render
  sections after a fetch call `mountExamplesKit()`.
- **Analytics**: the Plausible snippet goes into **built** pages only, and only
  when `kmwc.analytics.plausibleSiteId` is set.

### Playwright preset

```ts
import { definePlaywrightConfig, devices } from '@keenmate/web-components-devkit/playwright';
export default definePlaywrightConfig({
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: ['**/mobile.spec.ts'] },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: ['**/mobile.spec.ts'] },
  ],
});
```

baseURL and the `npm run dev` web server come from `kmwc.ports.dev`.

### CLI

```
kmwc sync [--check]           regenerate Dockerfile, nginx.conf, Makefile, .dockerignore, the
                              CLAUDE.md devkit block, .gitignore entries, missing standard scripts
kmwc doctor [--json]          devkit checks + package contents + the rulebook's *.checks.sh suites
                              (exit 1 on errors). --verbose lists passes, --no-rulebook skips the
                              suites, --no-pack skips the package-contents check
kmwc check-vars [--strict]    component-variables.manifest.json ⇔ CSS
kmwc check-pages [--url u]    every example page in Chromium at 1440 / 390 / 320px: page and console
                              errors, failed requests, never-defined elements, a page wider than the
                              viewport, page CSS that only matches inside a shadow root. Starts the dev server unless --url (e.g. the built site);
                              --widths 1440,390,320
kmwc check-release --tag t    latest ⇔ release version, rc ⇔ -rcN, version not yet on npm
kmwc social-image             draw the link-preview card (social.png, 1200×630) — commit it
kmwc new web-<name>           scaffold a component (--prefix, --title, --tag, --dir, --port, --minimal, --register)
                              --adopt: scaffold an ALREADY registered component (its port/prefix) to migrate into
kmwc readme [--check]         regenerate this README's catalogue (devkit repo only)
kmwc ports                    every registry repo checked out next to the devkit keeps to its port
                              block: kmwc.ports, script flags, vite / playwright configs, Makefile
                              (devkit repo only; doctor checks one repo)
kmwc <command> --help         that command's usage — never runs the command
```

An unknown option is an error (exit 2), never ignored — a typo can't run a
command with its defaults.

Generated files start with a `GENERATED by kmwc sync` header. Repo-specific
make targets go in `Makefile.local`, which the generated Makefile includes at
the end. Per-developer overrides (`DOCKER_RUNNER`, `IMAGE_PORT`) go in
`.makefile.env`. `make publish` / `make publish-rc` run `kmwc check-release`
and the e2e suite before building and publishing.
`make image-build` / `image-run` build and run the examples site's container
image; `make image-logs` follows its logs and `make image-push` pushes it to the
registry in `IMAGE_NAME` (default `registry.keenmate.dev/<id>-examples:prod`; log
in with `$(DOCKER_RUNNER) login <registry>` first).

**`kmwc doctor` and the rulebook.** Doctor runs every suite in the rulebook
(component-structure, naming-conventions, css-structure, theme-container,
base-variables, color-scheme, readme-structure, custom-elements-manifest,
responsive-overlay, publish-command, example-pages) with `bash`, passing `kmwc.prefix`, and
reports each `FAIL` as an error pointing at the matching `.checks.md` entry.
On Windows that is Git for Windows' bash (a bare `bash` may be WSL's, which can't
read `C:/` paths); `KMWC_BASH` overrides it. A suite that exits with anything but 0,
or 1 with `FAIL` lines, never ran — a warning, never a pass.
A `library` runs only naming-conventions, readme-structure, publish-command
and example-pages; the others check what a custom element ships (its CSS,
manifest, overlay).
When the rulebook isn't checked out (or there's no bash) the suites are
skipped with a warning — the rulebook stays the single source of truth; the
devkit never copies its rules. A failure whose check id heads a section of
`VALIDATION-NOTES.md` (`## C-CSS-1 — Lean strategy`, `## C-CST-4 / C-CST-10 — …`)
is an accepted deviation — an architectural decision recorded per the rulebook —
and counts as a pass (`--verbose` lists them).

**What else doctor checks.** Beyond the presets, legacy files, fragment pages and
generated files:

- **Library outputs** — every `./dist/…` target in package.json (`main`,
  `module`, `types`, `style`, `exports`) is a file the library build emits. Before
  the switch to the preset it also compares the old `lib.name` with
  `kmwc.library.globalName` — a renamed UMD global or CSS file breaks consumers
  silently.
- **Ports** — no script pins a `--port` of its own, the repo's configs, Makefile
  and docs stay inside its registry block, and no sibling checkout (a registry
  entry at `../<id>`) listens on a port inside it. A doc that names other repos'
  ports on purpose (a dated plan, a cross-repo review) carries
  `<!-- kmwc-other-ports: why -->` and isn't scanned.
- **Analytics** — no other repo uses the same Plausible site id.
- **Page CSS** — a page `<style>` or `examples-local.css` rule on a kit-owned
  selector (`.kbd`, `kbd`, `mark`, `.pill`, `.card` …) and single-declaration
  inline styles a kit class covers (`width` on a field → `.w-*`,
  `margin-left: auto` → `.push-end`, `margin-top: 1rem` → `.mt-1`) are warnings.
  So is a hard-coded colour (`#hex`, `rgb()`, `white` …) in page CSS or a `style="…"`:
  it stays put when the theme switch flips the kit to dark. `var()` fallbacks and
  `light-dark()` pairs follow the theme. Fixed colours on purpose (a theme gallery, a
  mockup, a test fixture) go in a `<style data-kmwc-fixed-colors>` block, or one rule
  gets a `/* kmwc-fixed-colors: why */` comment right before it. An element whose
  `style="…"` sets them on purpose carries the same attribute — markup a render
  callback draws inside a shadow root can't be reached by page CSS at all.
- **Hand-copied demo snippets** — a `<pre>` in a `<details>` or `.code-block` (or a `pre.code-block`)
  that copies the page's live content is a warning (one per page, with the
  lines): it carries a live element's `id`, reaches one with
  `getElementById('x')` / `querySelector('#x')`, repeats a live tag with ≥ 2 of
  its attribute values, or repeats ≥ 3 non-trivial lines of the page's markup /
  scripts (2 when they're ≥ 30 % of the snippet). Generic reference code (a data
  shape, `el.open()`, an API listing) doesn't match. The fix is `<kmwc-demo>`; a
  reference snippet that trips it on purpose carries `data-kmwc-snippet`.
- **Unhighlighted code blocks** — a `.code-block[data-language]` whose code holds
  markup (hand-made highlight spans, a button, an unescaped `<`) is a warning: the
  composer only highlights plain escaped text, so the block would silently stay plain.
- **Loader class** — the component CSS styles the class the *installed* core gives
  its default loader (`<prefix>__loader` from core 6d6b768 on, `<prefix>-loader`
  before). Renaming the selector on one side of the core bump leaves the loader
  unstyled, and a VALIDATION-NOTES `## C-NC-8` would hide the old class from the
  rulebook. On a core that still draws `<prefix>-loader`, CSS that styles both
  classes has an element of its own called `<prefix>__loader`: a warning, because
  core's loader takes that name (and those rules) with the bump.
- **Variable manifest** — the same verdict as `kmwc check-vars`, which otherwise
  only runs inside `npm run build`: `--base-*` reads and the manifest agree, no
  dead `--<prefix>-*` entries (errors), no undocumented ones (warning). A
  `--base-*` entry marked `"readBy"` (read by a core module, not the component's
  CSS) is not dead. The manifest's `$schema` must be the published schema,
  `https://schemas.keenmate.dev/component-variables/v1.schema.json` (warning).

`kmwc check-pages` is the browser half: it loads every example page and reports
what doctor can't see in the source — a script error, a 404, a fixed width that
pushes a phone sideways, and page CSS that can never apply: a rule (in the page's
`<style>` or `examples-local.css`) whose element exists only inside a component's
shadow root, such as the rows a `renderNodeCallback` draws. Page CSS stops at the
shadow boundary — style those through a CSS variable, `::part` or the component's
styles hook (`getCustomStylesCallback`). An element a demo leaves undefined on
purpose (registered on a button press) carries `data-kmwc-undefined`.

**Package contents.** Doctor runs `npm pack --dry-run` and fails on anything
dev-only that would reach a consumer's `node_modules`: `CLAUDE.md` at any
depth and `.claude/` (AI-assistant guidance, which a directory entry such as
`src/css` in `files` sweeps in), `test/` / `e2e/` / `*.spec.*` / `*.test.*`,
example pages and `partials/`, build/test output, and local make config. Keep
`"!**/CLAUDE.md"` and `"!**/.claude"` at the end of `files`; the scaffold adds them.

### Scaffolding a component

```
npx kmwc new web-colorpicker --prefix cpk --title "Web Color Picker" --register
```

`kmwc new` runs the rulebook intake: the npm name must be free and the CSS
prefix must be 2–4 lowercase letters not reserved in `base-variables.md` or
`components.json` (it's derived only when unambiguous — hyphenated words, or a
short single word — otherwise pass `--prefix`). The result passes every
rulebook suite on its first commit:

- `src/web-component.ts` (`ColorpickerElement`, Element layer, `ATTRIBUTE_TABLE`,
  `change` event with `onChange` twin) · `src/colorpicker.ts` (`WebColorpicker`,
  logic class) · `src/types.ts` · `src/logger.ts` · `src/index.ts`
- `src/css/` — the canonical eight files, `@layer variables, component, overrides`,
  `--cpk-*` ⇢ `--base-*` ⇢ `light-dark()` chains, Strategy-B dark mode, FOUC rule
- Custom Elements Manifest config + package.json `customElements` / `web-types`,
  `component-variables.manifest.json` (exported as `/manifest`)
- README in the canonical shape, `docs/{usage,theming,examples,accessibility}.md`,
  CHANGELOG (`## [0.1.0] - <date>`), LICENSE, `.claude/commands/publish.md`
- a `files` allowlist (dist, docs, manifests, editor-integration JSON) ending in
  `!**/CLAUDE.md` and `!**/.claude`, so AI-assistant guidance never ships
- examples (index, basic, theming), fixtures + smoke and dark-mode e2e specs,
  and the `kmwc sync` files

By default the component is a small working sample (a toggle with `label` /
`active` inputs and a `change` event) to rename or replace. Add `--minimal`
for an empty skeleton instead: the same files and structure, but an empty
`ATTRIBUTE_TABLE`, no events, a root that renders its slotted content, and
stub feature CSS — it passes the same rulebook suites.

Reserve the new prefix in the rulebook's `base-variables.md` afterwards — the
command prints the reminder.

### Migrating a component

`kmwc doctor` lists everything that's left, so run it after each step.

**Repo in a different shape** (a one-package monorepo, a non-standard layout)?
Don't teach the devkit the old shape: back the repo up, run `kmwc new web-<name>
--adopt --dir <scratch>` (same files, with the registered port and prefix, no
registry edits), and move the component's own code into that layout with
`git mv`. web-editor was flattened this way.

1. `npm i -D @keenmate/web-components-devkit vite@^7` (plus `@playwright/test`
   if the repo has e2e tests).
2. Add `package.json#kmwc`. Take the port block (`ports.dev` = block,
   `ports.image` = block + 10) and prefix from
   [`components.json`](components.json), the Plausible id from the old
   `plausible-snippet.html` (`analytics.plausibleSiteId`), the image name and
   runner from the old Makefile, the canonical origin from the old
   `examples-copy-link.js`, and internals from the old
   `check-variable-manifest.mjs` (`cssVariables.internalVariables`).
3. Run `npx kmwc doctor` **before** replacing `vite.config.ts`: it compares the
   old `lib.name` with `kmwc.library.globalName` and package.json's `dist/`
   targets with the preset's outputs — set `library.globalName` / `fileName` /
   `cssFileName` to the published names so nothing gets renamed. Then replace
   `vite.config.ts` (and any `vite.examples.config.ts`) with
   `defineComponentConfig()`. Move genuinely specific bits to `plugins` and
   `overrides`. Do the same for `playwright.config.ts`.
4. Pages: delete the `<link href="examples-shared.css">` and the
   `examples-chapter-nav.js` / `examples-copy-link.js` script tags. Change
   `import { persistControls } from './examples-controls-store.js'` to
   `import { attachControlsPersistence } from '@keenmate/web-components-devkit/examples'`
   (same storage keys — saved demo state survives). Move component-only CSS into
   `examples-local.css`.
5. Swap `index.html` for `renderExamplesIndex({ pages })`, keeping the page
   registry. The inline `<style>` and header markup go away.
6. Delete the legacy files: `examples-chapter-nav.js`, `examples-copy-link.js`,
   `examples-controls-store.js`, `examples-shared.css`,
   `plausible-snippet.html`, `scripts/check-variable-manifest.mjs`.
7. Set `"check:vars": "kmwc check-vars"` and run it.
8. `npx kmwc sync`, then review the diff. Repo-specific Makefile targets move
   to `Makefile.local`.
9. Check it runs: `npm run dev`, `npm run build` (compare `dist/` with the old
   build), `npm run build:examples`, `npm run preview:examples`, the e2e tests,
   `npx kmwc check-pages` (and `--url` on the preview port for the built site),
   and finally `npx kmwc doctor` (devkit + rulebook — rulebook failures are real
   findings to fix, or architectural decisions to record in `VALIDATION-NOTES.md`).

### Developing the devkit

```
npm install
npm test                 # unit tests (config, sync, cli, checks, kit, vite, helpers) + doctor / commands / build
npm run test:e2e         # playground: the kit + scaffold in a real browser, dev server AND built site
npm run test:e2e:coverage   # the same specs on the dev server + line coverage of the kit's browser code
npm run readme           # regenerate the catalogue
npm run check:spotlight-mirror   # what changed in web-commandpalette since the spotlight was aligned
make dev                 # the playground's dev server
```

**Code layout.** Plain ESM with hand-written `.d.ts` next to each public entry, no build step.

```
src/
  config.js            public entry (`.`): package.json#kmwc → the resolved config
  registry.js          components.json: entries, kinds, port ranges and blocks, sibling checkouts
  rulebook.js          where the BlissFramework rulebook is checked out
  constants.js         names several modules share (kinds, file names, URLs) — browser-safe
  devkit-root.js       the devkit's own path (Node only)
  helpers/             side layer: html, text, css, url, file-system, peer-modules, npm, template
  vite/                public entry (`./vite`): the preset, the examples plugin,
                       page-composer.js (layout, includes, demos, link previews),
                       chapter-index.js (the spotlight's index), code-highlighter.js
  playwright/          public entry (`./playwright`): the Playwright preset
  examples/            public entry (`./examples`): the kit injected into every example page
    constants.js         every class, selector and storage key the kit emits
    auto.js, kit.js      the side-effect entry and mountExamplesKit()
    sections.js          the one section / slug algorithm (chapter nav, copy-links, spotlight)
    dom.js, storage.js, clipboard.js       kit side layer
    spotlight*.js, keyboard.js, scroll-lock.js, chapter-search.js, search-normalize.js
                         the spotlight and its web-commandpalette / core mirrors
    css/                 the `@layer kmwc` design system; tokens.css reads --base-*
  cli/
    kmwc.js, args.js     the CLI entry and flag parser
    commands/            one module per command (I/O: read the config, call, print)
    sync-plan.js         what `kmwc sync` writes = what doctor compares
    checks/              doctor's checks, one module per area (pure parse* / get* functions
                         + a doctor step); findings.js is the result model
templates/             generated-file templates, the examples layout, the `kmwc new` scaffold
test/                  unit tests per area (config, sync, cli, checks, kit, vite, helpers) +
                       end-to-end doctor / commands / build tests
playground/            a real component made by `kmwc new`, linked via file:.. — the e2e target
scripts/               maintainer scripts (not published): the spotlight mirror check, e2e coverage
```

A shared concern has one copy: look in `src/helpers/` (the kit: `dom.js`, `storage.js`,
`clipboard.js`) before writing a helper. Whatever the kit imports stays browser-safe — a unit
test walks its import graph for `node:` modules. A new doctor check is a module (or a step) in
`src/cli/checks/`, listed in `DOCTOR_STEPS` in `src/cli/commands/doctor.js`.

**The spotlight mirrors web-commandpalette** — and the core functions wcp calls — without
importing either. `spotlight.js` (open / close, keys, list movement), `spotlight-render.js`
(wcp `render.ts`), `chapter-search.js` (wcp filter and highlight), `keyboard.js`,
`scroll-lock.js`, `search-normalize.js` (core) and `css/spotlight.css` keep the source's
structure block for block (devkit naming), each marked `mirrors <file> <function>`;
[`scripts/spotlight-mirror.json`](scripts/spotlight-mirror.json) lists every pair and the wcp /
core commit they're aligned to. No DRY refactor inside a mirror. A bug fixed in one gets ported
to the other: run `npm run check:spotlight-mirror` (add `-- --diff` for the patches), port what
applies, bump `alignedCommit`.

[`playground/`](playground) is a real component scaffolded with `kmwc new` and
linked to this checkout. It's the reference for "what a component looks like",
the e2e target for every kit feature, and `npx kmwc doctor` inside it must
report every rulebook suite green. When you change the kit or a template, add
a spec there.

Releases are prepared with the `/publish` Claude command
(`.claude/commands/publish.md`, the rulebook's canonical `/publish` with devkit
steps: unit + e2e + playground doctor + catalogue check, entry-point smoke
test, `npm pack` review). It never publishes or pushes. That's yours.
