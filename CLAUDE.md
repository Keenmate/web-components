# CLAUDE.md

This repo is two things:

1. **The catalogue** of Keenmate web components. `components.json` is the
   registry; the README table between the `kmwc:catalogue` markers is generated
   from it (`npm run readme`). Never hand-edit inside the markers.
2. **`@keenmate/web-components-devkit`**: the shared dev / example-site / build
   tooling every component consumes. The runtime base class and input model are
   in `../web-components-core`, not here. Nothing in this repo ships inside a
   component bundle.

## The rulebook comes first

The rules for components — structure, naming, CSS, theming, README, Custom
Elements Manifest, publishing — live in the BlissFramework rulebook:
`C:\Git\BlissFramework\guidelines\web-components\` (topic triads `.md` /
`.decisions.md` / `.checks.md` + runnable `.checks.sh`), and the JS coding
guidelines in `C:\Git\BlissFramework\web\docs\coding-guidelines-javascript\`.
The devkit **generates** what the rulebook asks for and **runs** its checks; it
never re-states or copies a rule. If a template and the rulebook disagree, the
template is wrong. If the rulebook can't see something core does (e.g. its
scripts grep for `customElements.define` / `new CustomEvent(`), keep the
pattern the scripts recognise and raise the gap — don't patch around it.

This code follows the JS guidelines too: registry verbs (`get` / `load` /
`check` / `ensure` / `map` / `generate` / `render` / `attach` / `mount` /
`handle` …), no abbreviations, `is` / `has` / `should` booleans, `config` (never
`options`) for configuration, `handle*` for internal listeners, TS type
suffixes from the closed set (`Config`, `EventDetail`, `Context`, `Spec`, …),
magic strings in a constants table.

## Why it exists

Every component repo used to carry its own copy of the example helpers, the
shared stylesheet, the Vite/Playwright configs and the deploy files. Each
session "fixed" its own copy and they drifted apart. The rule now: **a shared
concern is fixed here once and every component picks it up.** If you're in a
component repo and find a bug in a shared helper, the fix belongs in this repo.

## Layout

```
components.json          registry: catalogue, CSS prefixes, port blocks
src/index.js            public entry (`.`): getKmwcConfig, generateBuildDefines
src/managers/            config-manager.js: asks the providers, maps package.json#kmwc → the resolved config
src/mappers/             config-mappers.js: the config's defaults and shape (pure)
src/providers/           what kmwc's business is (layers-of-application.md): registry (components.json),
                         rulebook (path, suites, prefix table), component-files (a repo's files),
                         devkit (its package.json, templates), npm, peer-modules, browser (Chromium)
src/constants.js         names several modules share (kinds, ports, file names, URLs) — browser-safe
src/devkit-root.js       DEVKIT_ROOT (Node only)
src/helpers/             side layer: html, text, css, url, file-system, version, template
src/vite/                defineComponentConfig() + createExamplesPlugin()
  page-composer.js         fragment pages → layout, <kmwc-include>, <kmwc-demo> (pure, unit-tested)
src/playwright/          definePlaywrightConfig(), the base test, spec helpers (loadFixture, contrast, …)
src/fixtures/            the browser module e2e fixture pages import (markFixtureReady, recorders) — browser-safe
src/examples/            the kit injected into example pages
  constants.js             every class / selector / storage key the kit emits (side layer)
  auto.js                  side-effect entry (virtual:kmwc-examples)
  kit.js                   mountExamplesKit(): copy-links + chapter nav + badges + theme switch
  sections.js              THE section/slug algorithm (chapter nav + copy-link share it)
  dom.js, storage.js, clipboard.js   kit side layer (buttons, safe localStorage, copy feedback)
  spotlight*.js, keyboard.js, scroll-lock.js, chapter-search.js, search-normalize.js
                           the spotlight and its wcp / core mirrors (see Rules)
  css/                     @layer kmwc design system; tokens.css reads --base-*
src/cli/                 kmwc CLI: kmwc.js (routing, the one catch + exit code), args.js,
                         command-definitions.js (every command + flag: the parser, help and --llm read it),
                         help.js (global / command help, --llm, did-you-mean), and
  features/<feature>/      one folder per command family, layered (docs/bliss-alignment-plan.md):
                           *-commands.js (I/O: flags in, print out), *-manager.js (what to do, in
                           order), *-provider.js (does it); providers never call each other
    components/            kmwc new — intake, scaffold, sync, register
    sync/                  sync-manager.js: the plan = "what sync writes" = "what doctor checks"
    doctor/                doctor-manager.js runs checks/ in order (DOCTOR_STEPS); one check
                           module per area (pure parse*/get* + a step); findings.js is the model
    pages/                 check-pages: serve, load each page × width, report
    variables/ release/ catalogue/ ports/   check-vars; check-release + social-image; readme; ports
templates/               generated-file templates, examples-layout.html, templates/new (rulebook-shaped
                         scaffold) + templates/new-minimal (overlay for --minimal)
playground/              real component made by `kmwc new`, linked via file:.. — the e2e target
test/                    node:test unit tests
scripts/                 maintainer scripts, not shipped (spotlight ↔ web-commandpalette mirror check,
                         migrate-e2e.mjs: the mechanical part of moving a repo's e2e suite onto testing.md)
```

## Rules

- **No build step.** Source is plain ESM JS, with hand-written `.d.ts` next to
  each public entry. Keep the `.d.ts` in sync when you change a signature.
- **Peer deps resolve from the component** (`getPeerModule` / `loadPeerModule` /
  `getPlaywright` in `providers/peer-modules-provider.js`), never via a bare import in devkit code.
  Linked checkouts would otherwise load the devkit's own copy of vite/playwright, or none.
- **A shared concern has one copy.** Before writing a helper, look in `src/helpers/` (and
  `src/examples/dom.js` / `storage.js` / `clipboard.js` for the kit). Anything the kit imports
  must stay browser-safe — no `node:` imports (a unit test walks the kit's import graph).
- **Kit CSS** stays inside `@layer kmwc`; feature files read only `--kmwc-*`
  tokens and colour literals live only in `tokens.css` (a unit test enforces
  it). Kit-generated classes are `kmwc-` prefixed BEM, from `constants.js`. The
  page vocabulary (`.card`, `.controls`, …) is the pages' — add, don't rename.
- **The spotlight mirrors web-commandpalette** (`spotlight.js`, `spotlight-render.js`,
  `chapter-search.js`, `css/spotlight.css`) and the core functions wcp calls (`keyboard.js`,
  `scroll-lock.js`, `search-normalize.js`, parts of `dom.js` and `helpers/html.js`): blocks marked
  `mirrors …` keep the source's structure line for line in devkit naming — no DRY refactor inside
  a mirror. Change one side → port it to the other, and keep `scripts/spotlight-mirror.json`
  current (`npm run check:spotlight-mirror`). Never import wcp or core into the kit.
- **Kit mounting is deferred one task** (see `auto.js`): in builds Vite hoists
  the kit import before the page's inline script.
- **Templates:** `{{UPPER_CASE}}` placeholders only (file names: `__FEATURE__`, `__VERSION__`). The Makefile template uses
  real tabs. Every generated file keeps the `GENERATED by kmwc sync` header.
  `templates/new/.claude/commands/publish.md` takes its `[canonical]` blocks
  from the rulebook spec (`publish-command.md` → "Unified sections"), never from
  a component's copy; C-PC-12 compares them, and the playground's doctor runs it.
  `templates/new/release-notes/__VERSION__.md` is the first release's upgrade
  guide (rulebook `release-notes.md`).
- **Ports & prefixes:** every registry entry owns one `port` block (dev = block,
  preview = +1, image = +10 — `getPortsForBlock()`), numbered by 100 in registry
  order inside its kind's range (`PORT_RANGES` in constants.js: components
  12100–14900, libraries 15000–, showcases/docs 16000–, tests 17000–). Add a repo
  at the end of its kind's group. The unit tests reject gaps, overflow and collisions. No versions/status in the registry —
  they go stale. Each repo's colours are its `accent` pair (example-site accent + `kmwc
  social-image` card); never share a pair (unit test).
- **Changing what a component must look like** (new standard script, new
  legacy file, new doctor check, scaffold change): update the check in `src/cli/features/doctor/checks/`
  (and `DOCTOR_STEPS` in `features/doctor/doctor-manager.js` for a new one), the README,
  `templates/claude-block.md` and the playground together.

## Commands

```
make dev              # playground (the demo site) dev server, http://localhost:17300
npm test              # unit tests
npm run test:e2e      # playground e2e — dev server AND built site (Chromium)
npm run test:e2e:all  # + Firefox and WebKit (after kit focus / keyboard / layout changes, before a release)
npm run test:e2e:coverage   # dev-server e2e + line coverage of src/examples/*.js
npm run readme        # regenerate catalogue (readme:check in CI)
npm run check:contract   # --base-* reads / sets in kit, templates, playground vs the contract
cd playground && npx kmwc doctor --verbose     # every rulebook suite must be green
node src/cli/kmwc.js doctor --root ../web-<x>   # read-only check of a sibling
```

Before finishing a change to the kit or a template: `npm test`, `npm run
test:e2e`, `npm run check:contract` and the playground doctor must pass, and a new kit feature gets a
spec in `playground/e2e/devkit.spec.ts`. `esbuild`'s postinstall may need
`npm approve-scripts esbuild` after a fresh install.

**Releasing:** `/publish rc|release|patch|minor|major` (`.claude/commands/publish.md`)
prepares a release — version, CHANGELOG, gates, package check, commit — and
never runs `npm publish` or pushes. It follows the rulebook's canonical
`/publish` shape: its `[canonical]` blocks are the spec's text
(`publish-command.md`) — run `bash <rulebook>/publish-command.checks.sh .` after
editing it. Every rc, minor and major ships `release-notes/<version>.md` (rulebook
`release-notes.md`; a patch with only Fixed / Internal entries may skip it); the first
one is due with rc13.
