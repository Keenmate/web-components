# Keenmate Web Components

## What is it

The index of Keenmate's web components **and** the shared tooling that keeps
them in the same shape: `@keenmate/web-components-devkit`.

- **[Catalogue](#catalogue)**: every component, library, showcase and test
  harness, with CSS prefixes, dev ports and links. It's
  generated from [`components.json`](components.json).
- **[Devkit](#demos--docs)**: one Vite preset, one examples kit, one Playwright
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

## What's New in v1.0.0-rc17

Upgrade guide: the [1.0.0-rc17 release notes](release-notes/1.0.0-rc17.md); full list: the
[CHANGELOG 1.0.0-rc17 section](CHANGELOG.md).

- **e2e — one shared test kit for every component suite** — The eight component repos grew their Playwright suites from the same seed and drifted apart: eight copies of the page-error guard, four of the WCAG contrast maths, four page-side "fixture kits", seven ways to wait for a page and about thirty `window.__*` globals. `@keenmate/web-components-devkit/playwright` now exports a base `test` (an automatic page-error guard with an `ignoredPageErrors` option, `consoleMessages`, a `fixedTime` clock) built on the component's own `@playwright/test`. It also exports the spec helpers: `loadFixture` / `waitForFixtureReady`, the event and call readers (`getRecordedTimeline` puts both in one order), `getProperty` / `setProperty` / `setAttribute` / `callMethod`, a clipboard recorder for every engine, `VIEWPORTS` and the contrast helpers (`getRenderedColors` / `getRenderedContrast` measure against the page's real background, dark in dark mode). The getters convert values in the page, so a `Set`, `Map` or `File` no longer arrives as `{}`, and the setters await `whenSettled()`. Before release, the API was checked against all eight suites, so each can migrate without a local workaround.
- **Fixture pages — `/fixtures`, one ready signal and one hooks object** — The new browser-side entry is what `test/*.html` pages import. `markFixtureReady()` sets `<html data-fixture-ready>` once every custom element is defined and every core element has settled. The signal reads the same in Chromium, Firefox and WebKit; a page that never gets there says what it waited for, and `loadFixture` fails with that message instead of a 30-second timeout. `attachEventRecorder` stores each event under `window.fixture.events` with its target, flags and a place in one timeline it shares with `createCallRecorder`. `mapDetail` / `mapArgs` keep big payloads readable, and `logTestId` picks a log on a page with several. A spec can attach the same recorder to an element it created. The rules are the rulebook's new `testing.md` (C-TE-1 … C-TE-12).
- **Playwright preset — three engines, touch projects, standard scripts** — `definePlaywrightConfig()` now runs Chromium, Firefox (at most 2 workers) and WebKit at 1440×1024. `hasTouchProjects` adds a Pixel 7 and an iPhone 14 that run only `*.touch.spec.ts`, and `getDefaultProjects(devices)` returns the list for configs that extend it. `test:e2e` runs Chromium only, for development and the `/publish` gate; `test:e2e:all` runs every engine before a release, and `make test-e2e-all` runs the same. The preset no longer drops to one worker on CI.
- **Dev server — `127.0.0.1`, so Firefox stops getting refused** — Vite's "localhost" can bind IPv6 only, and Firefox then got connection refused under parallel load. web-treeview patched this locally, and web-multiselect forced `--workers=4` to hide it. The Vite preset now binds the dev and preview servers to `127.0.0.1` (`DEV_SERVER_HOST`), and the Playwright preset and `kmwc check-pages` target it. A browser opening `http://localhost:<port>` still reaches the server.
- **Doctor and `kmwc new` — the testing rules are checked** — `kmwc doctor` runs the rulebook's `testing` suite, so an existing suite fails it until it migrates (fixtures.ts → ready signal → `window.fixture` → shared helpers → sleeps). `kmwc new` scaffolds `e2e/fixtures.ts`, `test/COVERAGE.md` and `test/NOTES.md`, and its specs and pages already follow the rules.
- **Spotlight — focus returns in Safari** — WebKit doesn't focus a clicked button, so after opening the spotlight from its trigger and closing it, focus was left on `<body>`. The trigger now focuses itself before it opens the spotlight. Running the playground suite in WebKit for the first time caught it.

## What's New in v1.0.0-rc16

Upgrade guide: the [1.0.0-rc16 release notes](release-notes/1.0.0-rc16.md); full list: the
[CHANGELOG 1.0.0-rc16 section](CHANGELOG.md).

- **Examples kit — CSS-variable controls and value readouts, no page script** — Every component repo wired its theming inputs to CSS variables by hand (`style.setProperty` plus an output label, on 17 pages), and web-multiselect and web-daterangepicker each carried the same ~150-line theming playground. Now an input with `data-kmwc-css-variable` sets that variable on the page, or on the elements `data-kmwc-css-target` selects. The value is applied at load, survives a reload through controls persistence, and shows in an `<output for>`. A radio group applies its checked radio, and `data-kmwc-css-start-is-default` leaves a control alone until it is changed (useful for a colour input that only shows the default). `data-kmwc-css-variables-readout` lists the changed variables as `:root { … }`, `data-kmwc-css-variables-reset` restores them, and `data-kmwc-font-link` loads a Google Font and dispatches `kmwc-font-link-load` so a shadow root can import it. A `<pre data-kmwc-value-readout="<id>">` shows that element's `value` (or `data-kmwc-property`) after every `change` (or `data-kmwc-event`), which replaces the `JSON.stringify(el.selectedValue)` handlers.
- **Examples kit — `.resize-frame` and `.width-readout`** — Four repos each had their own draggable box for container-responsive demos: page CSS, inline styles (one with a hard-coded colour) and a page `ResizeObserver` for the width chip. The kit now provides the frame: a dashed box with a horizontal drag handle that starts at `--kmwc-resize-frame-width` and never gets wider than the screen. It also provides the readout: `data-kmwc-width-readout="<id>"` shows an element's live width, and `data-kmwc-narrow-below` switches it to the warning tone under the component's own breakpoint. Playground WG11 shows both.
- **Examples kit — links and focus rings readable with any accent** — The kit drew links, the page footer, active markers and every keyboard focus ring in the raw repo accent. web-components-core's navy accent is navy on the dark page, so its footer was unreadable and Tab focus was nearly invisible; an amber accent read 1.6:1 on white. The new `--kmwc-accent-text-color` keeps the accent's hue but clamps its lightness (L ≥ 0.75 on dark, ≤ 0.5 on light). Text, lines and `--kmwc-focus-ring` use it, while filled buttons keep the raw accent. An e2e spec measures the footer link (≥ 4.5:1) and the focus ring (≥ 3:1) for five accents in both themes.
- **Docs — the manual moved to `docs/`** — The 700-line README is now a 273-line landing page in the rulebook's shape, and every `readme-structure` check passes. The reference text moved unchanged into `docs/usage.md` (`package.json#kmwc`, presets, the `/examples` API), `docs/cli.md` (every command, doctor, scaffolding) and `docs/examples.md` (the kit). Two pages are new: `docs/theming.md` (tokens, repo colours, dark mode, focus) and `docs/accessibility.md` (the kit controls' keyboard, ARIA, focus and motion). `docs/` ships in the package, and doctor's hints link to it.
- **Link previews, doctor and `kmwc new` — fixes from the rc15 rollout** — Previews showed a literal `&mdash;` because the composer decoded only six HTML entities. The composer, the spotlight index and doctor now share one decoder that also handles every numeric reference. `kmwc social-image` no longer gives a library a `<tag>`; it shows the npm package name. Doctor now skips pages that `excludedPages` keeps out of the build, finds a `vite.config.mts`, and no longer counts `.cms-loader` as a loader class. The registry had web-editor's CSS prefix wrong (it is `we`). `kmwc new` now takes core's `rc` dist-tag from npm instead of a hard-coded rc21. The spotlight's highlighted row also follows the pointer at once instead of fading in.

Earlier releases: the [1.0.0-rc15 release notes](release-notes/1.0.0-rc15.md); the [1.0.0-rc14 release notes](release-notes/1.0.0-rc14.md); the [1.0.0-rc13 release notes](release-notes/1.0.0-rc13.md); [CHANGELOG](CHANGELOG.md).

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


## Demos & docs

- 🚀 [Playground](playground) — a component made by `kmwc new`: the kit and the scaffold as
  every component gets them (`make dev`, http://localhost:17300)
- 📘 [Usage](docs/usage.md) — `package.json#kmwc`, the Vite and Playwright presets, the
  `/examples` API
- 🛠 [CLI](docs/cli.md) — `kmwc sync`, `doctor`, `check-pages`, `check-vars`,
  `check-release`, `social-image`, `new`; scaffolding and migrating a component
- 📚 [Examples kit](docs/examples.md) — fragment pages, `<kmwc-include>`, `<kmwc-demo>`,
  link previews, everything the kit adds to a page
- 🎨 [Theming](docs/theming.md) — tokens over the `--base-*` taxonomy, repo colours, dark mode
- ♿ [Accessibility](docs/accessibility.md) — keyboard, ARIA and focus of the kit's controls

## Install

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

## Quick start

A new component: `npx kmwc new web-colorpicker --prefix cpk --register` scaffolds it in the
rulebook's shape, passing every suite ([cli.md](docs/cli.md#scaffolding-a-component)). An
existing one ([migrating](docs/cli.md#migrating-a-component)) states what's specific to it
once, in `package.json`:

```jsonc
"kmwc": {
  "title": "Web MultiSelect",
  "prefix": "ms",                               // reserved in the rulebook's base-variables.md
  "ports": { "dev": 12100, "image": 12110 },    // its components.json port block
  "examples": { "canonicalOrigin": "https://examples.web-multiselect.keenmate.dev" }
}
```

```ts
// vite.config.ts — the whole file
import { defineComponentConfig } from '@keenmate/web-components-devkit/vite';
export default defineComponentConfig();
```

```
npx kmwc sync      # Dockerfile, nginx.conf, Makefile, .dockerignore, CLAUDE.md block, scripts
npx kmwc doctor    # the devkit's checks + the rulebook's *.checks.sh suites
npm run dev        # the example site on kmwc.ports.dev, with the kit on every page
```

| Piece | Import / command | Replaces |
|---|---|---|
| Vite preset | `@keenmate/web-components-devkit/vite` → `defineComponentConfig()` | per-repo `vite.config.ts`, `vite.examples.config.ts` |
| Examples kit (auto-injected) | shared styles, chapter nav, spotlight, copy-link buttons, theme switch, version badge, page footer, analytics | `examples-shared.css`, `examples-chapter-nav.js`, `examples-copy-link.js`, `plausible-snippet.html`, Dockerfile `sed` |
| Fragment pages | `<meta name="kmwc:title">` pages + `<kmwc-include>` partials + `<kmwc-demo>` (live markup = snippet) | the head / header / container boilerplate copied into every page, hand-copied `.code-block` snippets |
| Examples helpers | `@keenmate/web-components-devkit/examples` → `attachControlsPersistence`, `renderExamplesIndex`, `appendLogLine` | `examples-controls-store.js`, 150 lines of inline index-page CSS |
| Playwright preset | `@keenmate/web-components-devkit/playwright` → `definePlaywrightConfig()` | per-repo `playwright.config.ts` |
| e2e base test + helpers | `/playwright` → `test` (page-error guard, console, fixed clock), `loadFixture`, recorders, contrast, `VIEWPORTS`; `/fixtures` → `markFixtureReady`, `attachEventRecorder` | 8 copies of `e2e/fixtures.ts`, 4 of the contrast maths, 4 page-side fixture kits |
| Generated files | `kmwc sync` | hand-edited `Dockerfile`, `nginx.conf`, `Makefile`, `.dockerignore` |
| Standard check | `kmwc doctor` (devkit checks + the rulebook's `*.checks.sh`) | — |
| Manifest check | `kmwc check-vars` | 3 diverged `check-variable-manifest.mjs` |
| Release gate | `kmwc check-release` (used by `make publish` / `publish-rc`) | — |
| Scaffolder | `kmwc new web-<name> --prefix <p>` | copy-pasting the last repo |

## Developing the devkit

```
npm install
npm test                 # unit tests (config, sync, cli, checks, kit, vite, helpers) + doctor / commands / build
npm run test:e2e         # playground: the kit + scaffold in Chromium, dev server AND built site
npm run test:e2e:all     # + Firefox and WebKit (on Windows: run --project=webkit on its own)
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
  playwright/          public entry (`./playwright`): the Playwright preset, the base test, spec helpers
  fixtures/            public entry (`./fixtures`): the browser module e2e fixture pages import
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
docs/                  usage, cli, examples (the kit), theming, accessibility — published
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

## About

Authored and maintained by [Keenmate s.r.o.](https://keenmate.com/). The devkit is
development tooling: nothing in it ships inside a component's bundle, and each component
stays standalone. The examples kit ships with sensible light/dark defaults; its tokens read
the `--base-*` taxonomy, so on a page that publishes it — [Pure Admin](https://pureadmin.io/),
or any theme from [`@keenmate/theme-designer`](https://www.npmjs.com/package/@keenmate/theme-designer) —
the example site and the component take the same colors, typography and sizing. There is no
dependency on Pure Admin; the integration is opt-in via CSS variables.

## Built with BlissFramework

Follows the [BlissFramework component guidelines](https://blissframework.dev/) — the devkit
generates what they ask for and runs their checks.

## License

MIT — see [LICENSE](./LICENSE).
