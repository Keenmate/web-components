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

## What's New in v1.0.0-rc22

Upgrade guide: the [1.0.0-rc22 release notes](release-notes/1.0.0-rc22.md); full list: the
[CHANGELOG 1.0.0-rc22 section](CHANGELOG.md).

- **Tooling — Vite 8** — The settled Vite range is `^8.4.1` (was `^7.3.8`): the devkit's `vite` peer, the range `kmwc new` writes and the one `kmwc doctor` holds a repo to (C-TE-15), so a repo still on Vite 7 now fails `deps` until it runs `npm i -D vite@^8.4.1`. Vite 8 bundles with Rolldown and minifies CSS with Lightning CSS; a component's library build keeps its exports, UMD wrapper and `dist/style.css` (checked on web-multiselect). The preset's builds now target the first browsers with `light-dark()` (Chrome / Edge 123, Firefox 128, Safari 18): below them Lightning CSS rewrites `light-dark()` into variables that resolve where a token is defined, and a `data-theme="dark"` section on a light page kept the light colours. Vite 8 no longer installs esbuild, so `npm approve-scripts esbuild` is gone from `kmwc new`'s next steps.
- **Kit — demo wiring and the building blocks** — Example pages wired the same things by hand in every repo: about 430 button click handlers, 340 event listeners and 160 control-to-attribute handlers across eight components. They are markup now: `data-kmwc-call="picker: open(); scrollToIndex(55)"` calls the component (steps in order, each awaited), `data-kmwc-attribute="picker:display-mode"` sets an attribute and follows it back when the component changes it, `data-kmwc-event-log` logs events with their `detail`, `data-kmwc-clear` empties a log and `data-kmwc-reset` puts a control panel back to its markup values. A mistake is a page error naming the attribute, so `check-pages` and the e2e guard report it. `docs/blocks.md`, shipped in the package, is the list of demo templates every example page copies, with one order: what the reader presses above the component (a dropdown covers whatever is under it), what they watch below.
- **Kit — control panels** — Many switches for one component sit in a `.control-panel`: named columns (`<fieldset class="control-group">` with a `<legend>` each, which wrap to rows on a phone and are announced by their legend), a header with the title and Reset, a footer with Clear log — framed like a pure-admin card without its fill. A `.controls` row under a component no longer touches it, and `.field-row--align-end` lines two components up when one column's buttons wrap. web-multiselect's BU01 and BU10, rebuilt this way, are on the playground's Building blocks page.
- **Kit — the builder** — web-multiselect's Builder page was useful but hand-written: 560 lines, with its own tables of attribute names, types, defaults and 56 descriptions that had drifted from its Custom Elements Manifest. `attachBuilder(container, config)` generates it from the repo's `custom-elements.json`, which the plugin serves as `virtual:kmwc-manifest`: a property grid with a control per type, the defaults and descriptions, a filter by words (`pg accent` finds `--pg-accent-color`), the live component, and the markup to copy with only what differs from the defaults. The page gives only what a manifest can't (groups, excluded attributes, CSS variables, demo data), and a name the manifest lacks is refused. Readers can paste or load their own data to see the component on it before building their project, and keep presets in the browser per component, exported and imported as JSON files. `kmwc new` writes `examples-builder.html`.
- **`kmwc sync` — GitHub Releases from the release notes** — None of the component repos had a GitHub Release, only tags. `kmwc sync` now writes `.github/workflows/release.yml` for every repo that publishes a package: pushing a version tag after `npm publish` creates the release from `release-notes/<version>.md` (else the version's CHANGELOG section), marked as a pre-release for `-rcN`, with a link to npm. A tag pushed before the workflow existed is released from Actions → "GitHub Release" → Run workflow. The `/publish` report's canonical text now ends with that line, so a component's `/publish` fails C-PC-12 until it copies it.
- **`kmwc` CLI — `--llm`, `--version`, did you mean, and the core range** — `kmwc --llm` prints the whole CLI as one plain-text reference for an AI assistant: config, registry, rulebook, generated files, doctor checks, environment variables, every command and flag, exit codes. `--version` prints the version, a mistyped command or flag one edit away from a known one is named and never run, and every command's help lists its arguments, flags and examples. Doctor warns when a component's `@keenmate/web-components-core` range starts below core's newest published version, and `kmwc new` depends on core's `latest` instead of its `rc`.
- **`/examples` — only the constants a page reads (breaking)** — The entry exported every class, selector, id and storage key the kit uses. A scan of every Keenmate repo found ten in use; those stay (`INDEX_PAGE_CLASSES`, `LOG_LINE_CLASSES`, `THEMES`, `THEME_STORAGE_KEY`, `CHAPTER_CODE_PATTERN` and five more), and the kit's own classes and selectors are internal, so they can change in a minor.

## What's New in v1.0.0-rc21

Upgrade guide: the [1.0.0-rc21 release notes](release-notes/1.0.0-rc21.md); full list: the
[CHANGELOG 1.0.0-rc21 section](CHANGELOG.md).

- **e2e — another checkout's dev server is refused** — Playwright reuses any server already listening on the dev port, and a git worktree or a second clone of a repo shares that port, so its pages and code were tested in place of the checkout's with no sign of it. Rolling rc20 out in worktrees, web-daterangepicker's six long-standing "pre-existing" failures turned out to be the main checkout's day-old dev server, not the code. The examples plugin now answers `GET /__kmwc/root` with the root it serves, and the Playwright preset's first global setup compares it with the checkout under test and fails the run naming both paths. A server without the endpoint (an older devkit, a custom server) is used as before.
- **e2e — the console guard, settled across three browsers** — A CSS mask or font on a made-up `*.test` host is a CORS request, and Firefox logs "Cross-Origin Request Blocked" besides the failure; the guard drops that line for a reserved host, as it already ignored the failed request. Firefox also logs "The invalid form control … is not focusable" on every blocked submit of a form-associated host that can't take focus itself, yet still focuses the validity anchor inside — checked with a bare element in Chromium, Firefox and WebKit — so the guard now drops that one line. Chromium's "An invalid form control …" means the anchor itself can't take focus and still counts: it found two real bugs in the rc20 rollout (web-dropzone's card modes and web-multiselect's format error moved focus nowhere on a blocked submit). `expectConsoleErrors` patterns name the component's own words: WebKit prints a logged `Error` as just `Error`, without its message, and Chromium appends the stack.
- **Kit — the spotlight keeps its keyboard promises** — Ctrl/⌘+K no longer toggles the spotlight during an IME composition, as docs/accessibility.md always said; the kit checked a page handler's `preventDefault()` but not `isComposing`, which core's `bindShortcuts` — the mirror source — checks too. The footer's key labels follow the OS like web-commandpalette's through core `formatShortcut`: `Enter` / `Ctrl+Enter` on Windows and Linux, `↩` / `⌘↩` on Apple.
- **Devkit — the feature matrix has no high-risk gap left** — `docs/feature-matrix.md` now marks 425 of 587 promised behaviours with the test that fails when each breaks (337 at the start of the audit), and every high-risk row is closed. New this release: the kit's accessibility contract (chapter nav and spotlight by keyboard, roles, `aria-activedescendant`, focus return into shadow roots, the focus trap, focus rings that are drawn), a fresh scaffold passing every rulebook suite, every command refusing an unknown option, `npm pack` shipping every `exports` target, a CRLF checkout not reading as sync drift. Each test was proven by breaking the code on purpose — the IME bug was found that way.

Earlier releases: the [1.0.0-rc20 release notes](release-notes/1.0.0-rc20.md); the [1.0.0-rc19 release notes](release-notes/1.0.0-rc19.md); the [1.0.0-rc18 release notes](release-notes/1.0.0-rc18.md); the [1.0.0-rc17 release notes](release-notes/1.0.0-rc17.md); the [1.0.0-rc16 release notes](release-notes/1.0.0-rc16.md); the [1.0.0-rc15 release notes](release-notes/1.0.0-rc15.md); the [1.0.0-rc14 release notes](release-notes/1.0.0-rc14.md); the [1.0.0-rc13 release notes](release-notes/1.0.0-rc13.md); [CHANGELOG](CHANGELOG.md).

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
| **web-player** | `@keenmate/web-player` | `wp` | 13100 | [repo](https://github.com/keenmate/web-player) | ✅ | A framework-agnostic video and audio player — HTML5 media, YouTube and Vimeo behind one themeable,… |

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
- 🧱 [Building blocks](docs/blocks.md) — the demo templates every example page copies: a section,
  controls, actions, event log, read-out, theming controls, a resize frame
- 📚 [Examples kit](docs/examples.md) — fragment pages, `<kmwc-include>`, `<kmwc-demo>`,
  link previews, everything the kit adds to a page
- 🎨 [Theming](docs/theming.md) — tokens over the `--base-*` taxonomy, repo colours, dark mode
- ♿ [Accessibility](docs/accessibility.md) — keyboard, ARIA and focus of the kit's controls

## Install

```
npm i -D @keenmate/web-components-devkit vite@^8.4.1
```

The test and build tools (`vite`, `vitest`, `happy-dom`, `jsdom`, `@playwright/test`) and
`engines.node` stay inside the devkit's `peerDependencies` — `kmwc doctor` (`dependencies`) checks it
(rulebook C-TE-15). See [Tool versions](docs/usage.md#tool-versions).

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
npx kmwc sync      # Dockerfile, nginx.conf, Makefile, .dockerignore, release workflow, CLAUDE.md block, scripts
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
| Generated files | `kmwc sync` | hand-edited `Dockerfile`, `nginx.conf`, `Makefile`, `.dockerignore`; GitHub Releases by hand (none existed) |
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
  index.js             public entry (`.`): getKmwcConfig, generateBuildDefines
  managers/            config-manager.js: package.json#kmwc + the providers → the resolved config
  mappers/             config-mappers.js: the config's defaults and shape (pure)
  providers/           registry, rulebook, component-files, devkit, npm, peer-modules, browser
  constants.js         names several modules share (kinds, ports, file names, URLs) — browser-safe
  devkit-root.js       the devkit's own path (Node only)
  helpers/             side layer: html, text, css, url, file-system, version, template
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
    kmwc.js, args.js     the CLI entry (routing, the one catch + exit code) and flag parser
    features/            one folder per command family: *-commands.js (I/O), *-manager.js,
                         *-provider.js — components (kmwc new), sync, doctor (+ checks/, one
                         module per area; findings.js is the result model), pages, variables,
                         release, catalogue, ports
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
`src/cli/features/doctor/checks/`, listed in `DOCTOR_STEPS` in `src/cli/features/doctor/doctor-manager.js`.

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
