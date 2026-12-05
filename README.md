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

## What's New in v1.0.0-rc21

Upgrade guide: the [1.0.0-rc21 release notes](release-notes/1.0.0-rc21.md); full list: the
[CHANGELOG 1.0.0-rc21 section](CHANGELOG.md).

- **e2e — another checkout's dev server is refused** — Playwright reuses any server already listening on the dev port, and a git worktree or a second clone of a repo shares that port, so its pages and code were tested in place of the checkout's with no sign of it. Rolling rc20 out in worktrees, web-daterangepicker's six long-standing "pre-existing" failures turned out to be the main checkout's day-old dev server, not the code. The examples plugin now answers `GET /__kmwc/root` with the root it serves, and the Playwright preset's first global setup compares it with the checkout under test and fails the run naming both paths. A server without the endpoint (an older devkit, a custom server) is used as before.
- **e2e — the console guard, settled across three browsers** — A CSS mask or font on a made-up `*.test` host is a CORS request, and Firefox logs "Cross-Origin Request Blocked" besides the failure; the guard drops that line for a reserved host, as it already ignored the failed request. Firefox also logs "The invalid form control … is not focusable" on every blocked submit of a form-associated host that can't take focus itself, yet still focuses the validity anchor inside — checked with a bare element in Chromium, Firefox and WebKit — so the guard now drops that one line. Chromium's "An invalid form control …" means the anchor itself can't take focus and still counts: it found two real bugs in the rc20 rollout (web-dropzone's card modes and web-multiselect's format error moved focus nowhere on a blocked submit). `expectConsoleErrors` patterns name the component's own words: WebKit prints a logged `Error` as just `Error`, without its message, and Chromium appends the stack.
- **Kit — the spotlight keeps its keyboard promises** — Ctrl/⌘+K no longer toggles the spotlight during an IME composition, as docs/accessibility.md always said; the kit checked a page handler's `preventDefault()` but not `isComposing`, which core's `bindShortcuts` — the mirror source — checks too. The footer's key labels follow the OS like web-commandpalette's through core `formatShortcut`: `Enter` / `Ctrl+Enter` on Windows and Linux, `↩` / `⌘↩` on Apple.
- **Devkit — the feature matrix has no high-risk gap left** — `docs/feature-matrix.md` now marks 425 of 587 promised behaviours with the test that fails when each breaks (337 at the start of the audit), and every high-risk row is closed. New this release: the kit's accessibility contract (chapter nav and spotlight by keyboard, roles, `aria-activedescendant`, focus return into shadow roots, the focus trap, focus rings that are drawn), a fresh scaffold passing every rulebook suite, every command refusing an unknown option, `npm pack` shipping every `exports` target, a CRLF checkout not reading as sync drift. Each test was proven by breaking the code on purpose — the IME bug was found that way.

## What's New in v1.0.0-rc20

Upgrade guide: the [1.0.0-rc20 release notes](release-notes/1.0.0-rc20.md); full list: the
[CHANGELOG 1.0.0-rc20 section](CHANGELOG.md).

- **e2e — console errors and failed requests fail a spec** — The base test failed a spec only on an uncaught page error, so a component that logged `console.error` instead of throwing passed every test. The new `consoleErrors` guard fails a test whose page logged an error or whose request failed, at load too; warnings don't count. Failed requests are recorded by the guard itself as `HTTP 404: <url>` or `request failed: <url> (…)`, the same in every browser — Firefox logged nothing for a missing asset and Chromium's line carried no URL. A sweep of six component suites found 37 tests that would fail: errors the tests provoke on purpose, fake URLs, and five "invalid form control is not focusable" errors that look like a real form-validation bug.
- **e2e — a provoked error is named, a made-up URL uses a reserved host** — Emptying the error list (`pageErrors.length = 0`) muted every error of the test, an unrelated real one too. `expectConsoleErrors(consoleErrors, [/…/])` and `expectPageErrors` wait until each pattern has matched, take out only the matches and refuse a catch-all pattern, so the test also proves the component still logs what it should. A request to a made-up `*.test` or `*.invalid` host (RFC 6761 names) that fails never counts; any other failed request does. `shouldServeTestHosts` makes `*.test` answer 200 where a load has to succeed — it is off by default because a Playwright route turns the page's HTTP cache off. The rulebook enforces the rest: C-TE-17 (no emptied lists), C-TE-18 (an `ignored*Errors` entry needs a comment and can't name the component's own log), C-TE-19 (specs and fixture pages request only local addresses or reserved hosts).
- **e2e — the helpers suites still wrote by hand** — `expectSettled` (poll to a value, then hold it), `pressModChord` / `getModKeycap` / `checkApplePlatform` (core's `Mod` as the page sees it, in core's order: `window.components.os`, Client Hints, `navigator.platform`, the user agent), `getRecordedSteps` and `getFocusedElement` (focus followed into shadow roots), `foregroundProperty` for the contrast of a focus ring or border, and `shouldFail: ['writeText']` to fail only the async clipboard API so a component's fallback runs. Each replaces copies in two or more repos — grid had four `expectSettled`s, core five step lists, and editor and commandpalette decided the Mod key three different ways. Colours are now read on a probe element inside the component, so `var(--x)` and `light-dark()` resolve with its own custom properties and colour scheme.
- **`kmwc new` — what the rulebook asks of every component** — The scaffold's element has the `locale`, `customStyles` and `getCustomStylesCallback` inputs, typed on the class through the `<Element>Config` declaration merge, and its UI strings go through core `createLabels` with `labels` and `translateCallback`. `examples-localization.html` has the six shared sections with live components and readouts, and `examples.spec.ts` checks every toggle. Unit tests come on vitest + happy-dom through core `/testing`, and `kmwc sync` adds `test:unit` when a repo has a vitest config. A component the rulebook already planned keeps its reserved prefix, and a devkit rc that isn't on npm yet is written as a `file:` link (both found scaffolding web-player).
- **`kmwc doctor` — the checks the audit found missing** — Doctor now runs the rulebook's `core-adoption` suite (41 checks, the largest), which wasn't in its list. New warnings: a devkit range behind the newest on npm, a published example site without a Plausible id (`"analytics": false` opts out), a `files` entry that is neither on disk nor gitignored, `test:e2e` scripts passing flags the preset owns, and hard-coded colours in linked stylesheets and in the CSS a page's scripts hand a component (about 120 in seven repos — they never follow dark mode). Check names are whole words (`[dependencies]`, `[variables]`, `[core-loader]`, `[package-contents]`). `kmwc check-release` and `kmwc new` no longer read an unreachable registry as "not on npm": only npm's E404 does.
- **Kit — focus marks, dark sections, buttons** — Focus marks draw in the focus colour at 2px, as commandpalette and core do: `--base-focused-outline-color`, else a colour derived from the accent with at least 3:1 contrast. A section with `data-theme="dark"` (or `"light"`) gets that theme's cards, text and controls, which four repos re-coloured by hand. Kit buttons take `kmwc-native` to opt out and `.btn-ghost`, `.btn-sm` and `.btn-icon` for the sizes pages set by hand. `hidden` hides kit-styled elements again, a copy button's result is announced in a live region, and "Copied!" reads at 4.5:1 in light mode.
- **Devkit — restructured, and every promise has a test** — The CLI follows the Bliss layers: one feature folder per command family with its commands, manager and providers, providers that never call each other, and `catch` blocks that take only the error they are for (`docs/bliss-alignment-plan.md`). The root entry exports only `getKmwcConfig` and `generateBuildDefines`, what component vitest configs import. A feature matrix (`docs/feature-matrix.md`, in the repo, not the package) lists 584 promised behaviours with the test that fails when each breaks; the gaps closed so far were each proven by breaking the code on purpose. One fix came out of it: the dev server no longer watches the build outputs, which crashed it with `EBUSY` mid-run on Windows.

Earlier releases: the [1.0.0-rc19 release notes](release-notes/1.0.0-rc19.md); the [1.0.0-rc18 release notes](release-notes/1.0.0-rc18.md); the [1.0.0-rc17 release notes](release-notes/1.0.0-rc17.md); the [1.0.0-rc16 release notes](release-notes/1.0.0-rc16.md); the [1.0.0-rc15 release notes](release-notes/1.0.0-rc15.md); the [1.0.0-rc14 release notes](release-notes/1.0.0-rc14.md); the [1.0.0-rc13 release notes](release-notes/1.0.0-rc13.md); [CHANGELOG](CHANGELOG.md).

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
