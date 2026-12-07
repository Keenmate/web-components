# Changelog

## [1.0.0-rc23] - 2026-12-07 [PUBLISHED]

### Added

- **Demo wiring — call arguments from controls.** A `data-kmwc-call` argument can be `#<id>`:
  that control's value at the click (a checkbox: `true` / `false`; a radio: its group's checked
  value; a number or range: a number; else the text), at any depth —
  `scrollToValue('7212', { "block": #scroll-block, "shouldHighlight": #scroll-highlight })`.
  The scroll-to demos (web-multiselect BU06 / TR16 / VS01, web-treeview, web-grid) picked their
  `block` and highlight in a script for each button; now that is markup. A missing control is a
  page error naming the attribute.
- **Demo wiring — a call log.** `data-kmwc-call-output` naming a `.log-panel` adds a line per
  click — the call as it ran (`scrollToIndex(55, {"block":"center"})`) and its result — instead of
  replacing the output's text.
- **Demo wiring — read-outs follow the calls.** A value readout of an element re-reads after a
  `data-kmwc-call` on it (the kit dispatches `kmwc-call-done` on the target), so `search('an')` —
  which fires no event — shows in a `searchTerm` read-out (web-multiselect BU07).
- **Demo wiring — one control, several components.** `data-kmwc-attribute="kb-off, kb-on:presentation"`
  sets the attribute on each and follows each (web-multiselect's preview toggles, its cascading
  selects).

### Changed

- **Demo code is tabbed.** A `<kmwc-demo>`'s code was one block per part, the markup first — with a
  control panel above the component that was a 60-line block under every demo. It's now one panel at a
  time under a tab bar: **HTML** (the component and its wrappers, without the top-level controls),
  **JS** (each shown script — `data-kmwc-show="data"` names its tab **JS · data**; unnamed ones are
  `JS 1`, `JS 2` when there are several). The top-level `.control-panel`s and `.controls`
  rows — the page's own switches, which a reader doesn't copy — stay live but out of the code;
  `<kmwc-demo controls-shown>` adds them as a **Controls** tab where they are the subject (the
  playground's Building blocks page). Arrow keys, Home and End move between tabs (the ARIA tabs pattern).
  **Hide code** on the bar collapses the code of every demo on every page and is remembered
  (`kmwc:examples:demo-code-hidden`), for pages under development; a tab of a hidden demo shows its code.
  `attachDemoCodeTabs()` is exported and mounted by the kit.
- **A radio with `value=""` removes the attribute** (it set an empty one), as an empty text field or
  `<option>` already did, and it is the checked radio while the attribute is absent — an "Auto"
  radio next to "Light" / "Dark".

### Fixed

- **Control panels are remembered across a reload.** `attachControlsPersistence()` kept only the
  inputs inside a `.controls` row, and blocks.md's control panel (2b) puts its switches in
  `.control-row > fieldset.control-group` — so a panel built from the template lost every switch
  on reload. It keeps a `.control-panel`'s controls too.

## [1.0.0-rc22] - 2026-12-07 [PUBLISHED]

### Added

- **Demo wiring — building blocks for example pages, as markup.** Example pages wired the same
  things by hand in every repo (about 430 button click handlers, 340 event listeners and 160
  control-to-attribute handlers across 8 components). The kit now does it from attributes:
  `data-kmwc-call="picker: open(); scrollToIndex(55)"` on a button calls the component (steps in
  order, each awaited; `property = value` too; `data-kmwc-call-output` shows the result),
  `data-kmwc-attribute="picker:display-mode"` on a control sets that attribute at once and on every
  change and follows it back when the component changes it (`data-kmwc-unchecked` for
  `multiple="false"`-style attributes), `data-kmwc-event-log="picker: change, open"` on a
  `.log-panel` logs the events with their `detail`, `data-kmwc-clear` empties an element. A
  mistake is a page error naming the attribute (check-pages and the e2e guard report it).
  `docs/blocks.md` (in the package) is the list of demo templates every example page copies — a
  section, controls, actions, event log, read-out, theming controls, a resize frame;
  a unit test checks each block's attributes, calls and ids against the kit. The playground's
  new "Building blocks" page (BB01–BB06) is their live version; the scaffold's
  BU01 uses the attributes instead of its page script; `docs/examples.md` → "Demo wiring", the
  CLAUDE.md block names them. `attachDemoWiring()` / `parseCallSpec()` in `/examples`.
- **The builder — every component's attributes, generated from its manifest.** web-multiselect's
  Builder page was useful but hand-written: 560 lines, its own tables of names, types, defaults
  and 56 descriptions that drifted from the Custom Elements Manifest, its own CSS, tooltip and
  clipboard code. `attachBuilder(container, config)` in `/examples` builds it from the repo's
  `custom-elements.json` (the plugin serves it as `virtual:kmwc-manifest`, read from
  `package.json#customElements`): a property grid with a control per type (checkbox, select,
  number, text, JSON), the defaults, the descriptions, a filter by words (`pg accent` finds
  `--pg-accent-color`); the live component beside it;
  the markup to copy, with only what differs from the defaults (booleans written as core reflects
  them). The page gives only what a manifest can't — groups, excluded attributes, CSS variables to
  offer, demo data, markup notes — and a name the manifest lacks is refused. The reader can paste
  or load their own data (JSON per data property, a mistake shown, the last good data kept), keep
  presets per component in localStorage (save, delete; export / import as a JSON file, with or
  without the data), and what they build survives a reload. `kmwc new` writes
  `examples-builder.html`; `docs/blocks.md` block 8; the playground's Builder page.
- **A control panel: switches in named columns.** A `.control-row` of `<fieldset class="control-group">`s,
  each a `<legend>` over its checkboxes or radios: the headings sit on one line, the columns wrap to
  rows on a phone, a screen reader announces each group by its legend, and the switches keep the
  text size (only `.control-group > label` / `> legend` get the small heading style now — every
  existing group has its label as a direct child). The panel is framed like a pure-admin card
  without its fill: `.control-panel` with an optional `__header` (`__title`, then a
  `.control-actions` — Reset) and `__footer` (a `.control-actions` — Clear log), hairlines, no
  background. New `data-kmwc-reset`: puts every control of its panel back to its markup value and
  fires `input` / `change`, so the attributes, CSS variables and saved values follow. A
  `.log-panel` after a read-out or a component keeps 0.75rem from it. `docs/blocks.md` block 2b;
  the playground's BB04, BB05 and BB06 (web-multiselect's BU01 rebuilt).
- **GitHub Releases from the release notes.** `kmwc sync` writes `.github/workflows/release.yml` in
  every repo that publishes a package (none of the component repos had a GitHub Release, only
  tags). Pushing a version tag after `npm publish` creates the release: named `<package> vX.Y.Z`,
  its text `release-notes/<version>.md` (else the version's CHANGELOG section; with neither the run
  fails and says so), a pre-release for `-rcN`, with a link to the version on npm. In a monorepo the
  notes come from the package whose `files` ships them (`packages/web-dropzone/release-notes/`). A
  tag pushed before the workflow existed is released by hand: Actions → "GitHub Release" → Run
  workflow, with the tag. Nothing is built or published in CI. A private repo gets no workflow;
  `kmwc.sync.skippedFiles` opts out. Doctor's generated-files check reports a missing or edited one.
  The `/publish` report (the scaffold's, the rulebook's canonical text) ends with "Pushing the tag
  `vX.Y.Z` will create the GitHub Release, if the repo has a GitHub Actions workflow for it" — a
  component's `/publish` without that line fails C-PC-12 until it is copied in.
- **Doctor warns when a component's core range is behind** — the warning the devkit range already
  had. `@keenmate/web-components-core` is read from `peerDependencies`, else `dependencies` (the
  range consumers install against), and a range that starts below core's newest published version
  warns: `^1.0.0-rc26` once `1.0.0` is out, `^1.0.0` once `1.2.0` is. A stable range is never sent
  to an rc; a `file:` link passes. Offline (`--offline`) it isn't asked.
- **`kmwc --version` / `-V`, `kmwc --llm`, and "did you mean".** `--version` prints
  `kmwc v<version>`. `--llm` prints the whole CLI as one plain-text reference for an AI
  assistant: what `package.json#kmwc`, the registry, the rulebook and generated files are, what
  doctor checks, the `KMWC_*` environment variables, every command and flag, and the exit codes.
  A mistyped command or flag one edit away from a single known name is named in the error
  (`unknown option "--ofline" — did you mean --offline?`) and never run. The global help groups
  the commands (create / check / maintain / release), and each command's help lists its
  arguments, flags and examples.

### Changed

- **Vite 8 (BREAKING).** The settled Vite range is `^8.4.1` (was `^7.3.8`): the `vite` peer, the
  range `kmwc new` writes, and the one `kmwc doctor` holds a repo to (C-TE-15) — a repo on Vite 7
  now fails `deps` until it runs `npm i -D vite@^8.4.1`. Vite 8 bundles with Rolldown and minifies
  CSS with Lightning CSS; a component's library build keeps its exports, UMD wrapper and
  `dist/style.css` (checked on web-multiselect: same exports, its e2e green). Vite 8 no longer
  installs esbuild, so the `npm approve-scripts esbuild` step is gone from `kmwc new`'s "Next:".
- **Built CSS targets the first browsers with `light-dark()`** — Chrome / Edge 123, Firefox 128,
  Safari 18 (`build.cssTarget`, library and examples builds). Without it, Vite 8's CSS minifier
  rewrites every `light-dark()` into `--lightningcss-light` / `-dark` variables, which resolve
  where a token is defined (`:root`, `:host`) rather than where it's used: on the examples site a
  `data-theme="dark"` section on a light page kept the light colours.
- **`/examples` exports only the constants a page reads (BREAKING).** `export * from
  './constants.js'` exported every class, selector, id and key the kit uses; a scan of every Keenmate
  repo found 38 of them, and `getControlsStorageKey`, used nowhere outside the devkit. The entry now
  exports `INDEX_PAGE_CLASSES`, `PAGE_FOOTER_CLASSES`, `LOG_LINE_CLASSES`, `LOG_LINE_VARIANT_CLASSES`,
  `THEMES`, `DEFAULT_THEME`, `THEME_ATTRIBUTE`, `THEME_STORAGE_KEY`, `CHAPTER_CODE_PATTERN` and
  `FONT_LINK_LOAD_EVENT`; the kit's own classes, selectors and ids (`SPOTLIGHT_CLASSES`,
  `SECTION_SELECTOR`, `PAGE_CONFIG_GLOBAL`, …) are internal, so the kit can change them in a minor.
- **`kmwc new` depends on core's `latest`, not its `rc`.** Without a sibling core checkout the
  scaffold asked npm for `@keenmate/web-components-core@rc`. Since core 1.0.0 that tag can be
  behind `latest`, or point at the next major's pre-release. It now asks for `latest`, and offline
  it falls back to `^1.0.0` (was `^1.0.0-rc26`).
- **Theming docs name core 1.0.0's forced scheme.** The scaffold's and the playground's
  `docs/theming.md` list `window.components.theme = 'dark' | 'light'` first in the order core
  decides a component's scheme, and `src/css/dark-mode.css` names it where it said
  `setThemeMode` (removed in core 1.0.0; rulebook `color-scheme.md` follows). The devkit's
  `docs/theming.md` says what the kit's theme switch does on a page that forces it: components
  stay forced and only the kit flips. The switch never sets `window.components.theme` itself,
  because that would override every `theme-source` demo on the page.

### Fixed

- **A `.controls` row under a component no longer touches it.** The row only had a bottom margin
  (it was meant to sit above a demo), so buttons placed under a picker sat flush against it
  (web-multiselect BU10). A row — or a `.field-row` of columns — that follows another element now
  keeps 0.75rem from it; the margins collapse with a paragraph's or heading's, so rows after text
  keep their spacing. New `.field-row--align-end`: columns that end with their component line it up
  even when one column's buttons wrap to a second row (two pickers side by side, buttons above).
  `docs/blocks.md` sets the order every demo follows: what the reader presses (switches, buttons)
  goes above the component — a dropdown would cover anything under it — and what they watch (the
  read-out, the log) below.

### Internal

- **Every command and flag is defined once** (`src/cli/command-definitions.js`, the shape of
  pure-admin-cli's): the parser takes each command's flags from it, `src/cli/help.js` renders the
  help and `--llm` from it. A unit test checks that every `args.<flag>` a command module reads is
  a flag its definition parses, and that `--llm` names every `KMWC_*` variable the code reads.

## [1.0.0-rc21] - 2026-12-02 [PUBLISHED]

### Added

- **The e2e preset refuses another checkout's dev server** — Playwright reuses any server already
  on the dev port, and a git worktree or a second clone of a repo shares that port: its code was
  tested in place of the checkout's, silently. The examples plugin now answers `GET /__kmwc/root`
  with the root it serves, and the preset's first global setup (before any `globalSetup` of the
  repo's) fails the run when it is another one, naming both paths. No server, or one without the
  endpoint (an older devkit, a custom server), is used as before. Found rolling rc20 out in
  worktrees: web-daterangepicker's six "pre-existing" e2e failures were the main checkout's stale
  dev server, not the code.

### Changed

- **Spotlight footer: key labels per OS**, as web-commandpalette's now do through core
  `formatShortcut`: `Enter` / `Ctrl+Enter` on Windows and Linux, `↩` / `⌘↩` on Apple (were `↵` /
  `Ctrl+↵` everywhere). `getChordKeycap` takes any key, through the mirrored key-label table.

### Fixed

- **A made-up host's CORS request doesn't count in Firefox either.** A CSS mask or font on a
  `*.test` / `*.invalid` host fails like any made-up request, but Firefox also logs "Cross-Origin
  Request Blocked … <url>" as an error, so web-daterangepicker's nine icon-theming specs failed in
  Firefox only. The guard drops that line when its URL is on a reserved host; on a real host it counts.
- **The console guard drops Firefox's "The invalid form control … is not focusable"** about a
  form-associated host that can't take focus itself. Firefox logs it on every blocked submit of such
  a component, yet still focuses the validity anchor inside (checked with a bare element in all three
  browsers), so web-daterangepicker, web-editor and web-dropzone failed their form specs under
  Firefox only. Chromium's "An invalid form control …" — the anchor itself can't take focus, a real
  bug (it found two) — still counts.
- **Ctrl/⌘+K during an IME composition no longer toggles the spotlight.** The documented promise
  (docs/accessibility.md) wasn't kept: the kit checked a page handler's `preventDefault()` but not
  `isComposing`, which core's `bindShortcuts` (the mirror source) checks too.

### Documentation

- `expectConsoleErrors`: name the component's own words only. The browsers print a log line
  differently — Chromium appends the stack, WebKit applies `%c` and prints a logged `Error` as
  just `Error`, without its message — so a pattern that includes the error's message passes in
  one browser and fails in another (docs/usage.md, the `.d.ts`).

### Internal

- **Feature matrix batch 2** (`docs/feature-matrix.md`): the kit's accessibility promises and three
  testing-tool gaps get tests, each proven to bite by breaking the code on purpose:
  - chapter nav by keyboard — Enter / Space open it, `aria-expanded` and `aria-controls` follow,
    Esc closes it and returns focus to the toggle, a click outside closes it;
  - spotlight for a screen reader — dialog, combobox, listbox and option roles, `aria-activedescendant`
    on the one `aria-selected` row, the list scrolled to it, the result count announced, the
    trigger's label naming the shortcut;
  - spotlight focus — returned after Esc, Ctrl+K and a backdrop click, into a shadow root too; Tab
    and Shift+Tab stay in the dialog, from the phone sheet's close chip too;
  - every kit button's focus ring drawn (`outline-style` and width, not just `outline-color`);
  - the page-error guard catches an error thrown while the page loads; `getRenderedColors` walks
    slots and shadow hosts; `loadPeerModule` and `getRunningPlaywright` resolve from the component
    and the runner, not the devkit.
- **Feature matrix batch 3**: the kit's medium gaps — the IME / `preventDefault()` / `isSpotlightEnabled`
  opt-outs of Ctrl+K, a second `mountExamplesKit()`, repeated and page-set section ids, the old
  `chk:` / `val:` persistence ids, storage that throws, `auto` following the OS, the clipboard
  fallback, the canonical origin of a copied link. 12 mutations, all killed (one found the IME bug).
- **Feature matrix: no high-risk row left open**, and batch 4 — a fresh scaffold passes every rulebook
  suite (only the manifest files `npm run build` writes are missing), takes the devkit's tool ranges and
  renders every template; each command refuses an unknown option with exit 2; `parseColor`'s long hex,
  hex alpha and percent channels; the event record's exact flags; a CRLF checkout isn't sync drift;
  `skippedFiles` and the `.gitignore` entries; `readme --check`'s exit codes; `npm pack` ships every
  `exports` target; a `webServer` object merges onto the default. Each proven to bite.

## [1.0.0-rc20] - 2026-12-01 [PUBLISHED]

### Added

- **More helpers the component suites wrote by hand (`/playwright`)** — each replaces copies in two
  or more repos (test audit 2026-11-30):
  - `expectSettled(read, expected, { duration, message })` — poll to the value, then hold it for
    the `expectUnchanged` window (grid had four copies);
  - `pressModChord(page, key)`, `getModKeycap(page, key)`, `checkApplePlatform(page)` — core's `Mod`
    as the page sees it, decided in core's order (core 2aa5627): the page setting `window.components.os`, Client
    Hints, `navigator.platform`, then the user agent — WebKit keeps a Mac user agent on every host
    but reports the host in `platform`, while Playwright's `ControlOrMeta` follows the host. editor
    and commandpalette decided it three ways with two different regexes;
  - `getRecordedSteps(page, { mapEntry })` — the timeline as labels (`['onBeforeOpen', 'open
    event']`; five copies in core) and `getFocusedElement(page)` — focus followed into open shadow
    roots (three copies in core);
  - `foregroundProperty` on `getRenderedColors` / `getRenderedContrast` — the contrast of a focus
    ring or border (`'outline-color'`) against the background behind it, which multiselect and
    commandpalette computed with their own luminance maths;
  - `attachClipboardRecorder(page, { shouldFail: ['writeText'] })` / `setClipboardFailing(page,
    ['writeText'])` — fail only the async API, so a component's `execCommand('copy')` fallback
    runs and records (grid monkey-patched `writeText` for it).

- **`kmwc new` scaffolds what the rulebook asks of every component.** The element has the
  `locale`, `customStyles` and `getCustomStylesCallback` inputs, custom CSS through core
  `createCustomStyles()` (C-CA-38, C-CA-15), and its inputs typed on the class by the
  `<Element>Config` declaration merge (C-CA-16); `registerComponent` takes the class without the
  `as unknown as CustomElementConstructor` cast. The suites come in the `testing.md` layout:
  `e2e/helpers.ts` (re-exported by `fixtures.ts`), `e2e/examples.spec.ts` as the one smoke over the
  example site (C-CA-11), and unit tests on vitest + happy-dom — `vitest.config.ts` (build
  constants from `generateBuildDefines(getKmwcConfig())`, not six copied lines) and
  `test/unit/<feature>.test.ts` through core `/testing` (C-TE-16). `--minimal` gets the same.
- **…and the localization the rulebook asks of every component.** The sample's UI strings (the
  state "On" / "Off", its tooltip, a `toggle-count` counter) go through core `createLabels`, with
  the `labels` and `translateCallback` inputs and a re-render when the page-wide locale changes;
  `examples-localization.html` has the six shared sections (instance labels, page dictionary,
  `translateCallback`, tooltip follow, `locale` formatting, `shouldEscapeLabels`; rulebook C-EP-5),
  each with live components, a readout from the shadow roots and the toggles, and
  `examples.spec.ts` checks every toggle. A `--minimal` repo keeps the six sections with one line
  each on why they don't apply yet.
- **`kmwc sync` adds `test:unit` (`vitest run`) and `test:unit:watch`** when the repo has a
  `vitest.config.*` (rulebook C-TE-8).
- **Kit buttons: `kmwc-native` opts one out** (on it or an ancestor), like the form controls, and
  three classes cover the buttons pages sized by hand: `.btn-ghost` (no fill until hovered),
  `.btn-sm` and `.btn-icon` (a square for one glyph; with `.btn-sm` a small one). daterangepicker,
  core and treeview set `min-height: 0` and their own sizes to get them.
- **A section with `data-theme="dark"` (or `"light"`) gets the kit's colours of that theme** — its
  cards, text and controls, not only the component inside. Pages carried their own
  `color-scheme` rules or literal colours for a dark demo card (core, treeview, multiselect,
  dropzone).
- The base test fails a spec whose page logged a `console.error` (`consoleErrors`, auto — at load
  too, and the browser's own error for a failed request; warnings don't count), like the page-error
  guard: a test that provokes one names it (`expectConsoleErrors`, below), `ignoredConsoleErrors` lets a
  browser's own noise pass. A component that logged an error instead of throwing passed every spec
  (rulebook testing.md).
- `expectConsoleErrors` / `expectPageErrors` (`/playwright`): a test names the errors it provokes;
  each pattern must match one, only the matches are taken out, a catch-all pattern throws. The
  console guard records failed requests itself (`HTTP 404: <url>`, `request failed: <url> (…)`) the
  same in every browser (Firefox logged none; Chromium's line had no URL). A made-up `*.test` /
  `*.invalid` host that doesn't answer never counts; `shouldServeTestHosts` (option, off: a route turns
  the HTTP cache off) makes `*.test` answer 200 with an empty body of its type (rulebook testing.md,
  C-TE-17 … C-TE-19).
- `KMWC_REGISTRY_PATH` points every command at another registry file than the devkit's
  `components.json` (`kmwc new --register` writes there) — tests, or a registry being drafted.

### Changed

- **Breaking (e2e suites):** a test that provokes an error names it with `expectPageErrors` /
  `expectConsoleErrors` instead of emptying the list (`pageErrors.length = 0` — rulebook C-TE-17 fails
  it); a made-up URL takes a `.test` / `.invalid` host, or its failed request now fails the test.
- **A package ships only its current version's release notes (rulebook D-RN-2, C-RN-8).**
  `kmwc new` writes `files: ["release-notes/0.1.0.md"]` instead of the whole `release-notes`
  folder, and the scaffold's `/publish` (step 2, canonical text from `publish-command.md`) moves
  the entry to `release-notes/NEW_VERSION.md` on each release. The devkit's own `files` and
  `/publish` follow the same rule.
- **Colours are read on a probe element, not a canvas.** `getRgbaColors(locator, colors)` resolves
  `var(--x)` and `light-dark()` inside the element (its custom properties and color-scheme apply —
  a canvas can't read either), and `getRenderedColors` keeps full precision instead of 8-bit
  rounding. multiselect resolved its focus-ring colours on a probe of its own for this reason.

- **`kmwc doctor` runs the rulebook's `core-adoption` suite** (41 checks, the largest) — it wasn't
  in the list. It found the scaffold failing four of them (now fixed, above); a check the repo
  fails on purpose goes into `VALIDATION-NOTES.md`, as before.
- **Focus marks in the kit draw with the focus colour (base-css-variables 2.3.0), 2px**, as
  web-commandpalette and core do: `--kmwc-focus-color` is `--base-focused-outline-color`, else the
  contract's formula on the accent (moved just far enough for 3:1). The focused field's ring
  continues its border in that colour (was a 3px halo of 5 % accent), the checkbox / radio ring
  too (was 15 % accent), and the spotlight's input, rows and close button follow. The outline width
  default is 2px (was 1px).
- **Doctor checks what the 2026-11-30 audit found it missing** (warnings):
  - the declared devkit range is behind the newest one on npm (`--offline` skips the lookup) —
    four repos sat on rc18 with a stale CLAUDE.md block;
  - a published example site (`canonicalOrigin`) with no Plausible site id (commandpalette, editor
    counted nothing); `"analytics": false` says so on purpose;
  - a `files` entry that is neither on disk nor gitignored — npm skips it silently;
  - `test:e2e` / `test:e2e:all` passing the `--workers` (or, for `:all`, the `--project`) the preset
    owns; a script that differs now says how to fix it;
  - page CSS now also covers every local stylesheet a page links (editor's
    `examples-playground.css`, core's `examples-positioning.css`), a spelled-out monospace stack
    (→ `var(--kmwc-mono-font-family)` / `.mono`), and colours in the CSS a page's scripts hand a
    component — `customStyles`, `getCustomStylesCallback`, `custom-styles="…"` (about 120 in seven
    repos: they never follow dark mode). `<script data-kmwc-fixed-colors>` opts a script out.
- **`make test` runs `test:unit`** (`npm run test:unit --if-present`) — `npm test` meant unit + e2e
  in four repos and didn't exist in treeview, where `make test` failed. Re-run `kmwc sync`.
- **Doctor's check names are whole words:** `[dependencies]`, `[variables]`, `[core-loader]`,
  `[workspace]` and `[package-contents]` (were `deps`, `vars`, `loader`, `packages`, `package`) —
  also the `checkName` in `--json`.
- **`kmwc new --directory`** (was `--dir`).
- **Types:** `ConsoleMessageRecord` is `RecordedConsoleMessage` and `RecordedEventFilter` is
  `RecordedEventSpec`, next to `RecordedEvent`; `RecordedEvent`, `RecordedCall` and
  `ClipboardApiName` are declared once, in `/fixtures`, and `/playwright` re-exports them.
  commandpalette and editor import `ConsoleMessageRecord` — rename on the bump.
- **Controls persistence saves `checkbox:` / `value:` ids** (were `chk:` / `val:`); state saved
  under the old ids is still restored.
- **`kmwc check-pages` reads the stylesheets a page links** too, like doctor.

### Removed

- **The root entry (`@keenmate/web-components-devkit`) exports only `getKmwcConfig` and
  `generateBuildDefines`** — what every component's vitest config imports. The registry, rulebook,
  peer-module, constant and text exports it carried from before they had modules of their own are
  gone (no component imported them); `mapKmwcConfig` is internal. `getKmwcConfig(root, { packageJson,
  registry })` takes a package.json and a registry for tests.

### Fixed

- **"Copied!" on a demo's copy button reads at 4.5:1 again in light mode.** The kit's code success
  colour (`--kmwc-code-success-color`) is `#6ee7b7` (was `#34d399`): on the button's translucent
  tint over the light theme's code surface it measured 4.46:1, 3.6:1 while hovered — the pointer is
  on it right after the click. The playground's hand-written contrast maths compared it with the
  code block instead of the button's own background, so it passed.
- **An unreachable registry no longer reads as "not on npm".** `kmwc check-release` and `kmwc new`
  ask npm whether a version is published / a name is taken; any failure — offline, registry down —
  used to answer "no", so check-release could pass an already-published version and `kmwc new` take
  a name that exists. Now only npm's E404 means "not there"; anything else stops with npm's reason
  and a `--offline` hint.

- **On Windows, `/playwright` now finds the runner's own `@playwright/test`.** The path test for
  `node_modules` only knew `/`, so it fell back to the working directory, which can load a second
  copy in a linked or monorepo run.
- **`hidden` hides a kit-styled element** (a `.pill`, `.controls`, …): the kit's `display` beat the
  browser's `[hidden]` rule, so treeview added `.pill[hidden] { display: none }`. And the last
  `.form-group` in a container leaves no 1.5rem gap below it.
- **Doctor says why npm failed** when `npm pack --dry-run` does (was "failed" with no reason), and
  `/playwright` says "@playwright/test is not installed" only when it isn't — a broken install
  keeps its own error.
- **`kmwc new` on a component the rulebook already planned** (found scaffolding web-player): the
  prefix base-variables.md reserves for that package is its own — it was refused as "already
  reserved" — and becomes the default; a different `--prefix` is an error, and the "reserve the
  prefix" step is left out. A devkit version that isn't on npm yet (an rc in development) is
  written as a `file:` link to the checkout instead of a `^version` npm can't install, and the next
  steps include `npm approve-scripts esbuild`.
- **`--register` keeps components.json as it is written** — it used to spread every `accent` pair
  over four lines.
- **A page that doesn't compose is named, not silently left out of the chapter search** — Vite warns
  `kmwc: <page> left out of the chapter search — it doesn't compose: <reason>` (a missing partial, an
  include cycle). `generateChapterIndex()` returns `{ chapters, failedPages }`.
- **A copy button's result is announced to screen readers** through one polite live region
  (`role="status"`): a button's own text change ("Copied!") isn't reliably read out.
- **An index card doesn't lift on hover with reduced motion** — only its shadow deepens.
- Docs: `mountPageFooter()` returns its element, not a handle; a broken sentence on persisted
  CSS-variable controls; `mountExamplesKit()` lists every part it mounts; the kit stylesheet's
  header named `kmwc.theme` for the accent (the registry's `accent` is).
- Types: `window.fixture.isClipboardFailing` takes a list of APIs too, `renderLogLine`'s detail is
  `unknown`, and `KmwcConfig.kind` names the five kinds.
- docs/accessibility.md said copy-link has no live announcement; it announces "Copied to the
  clipboard" (or the failure) in a polite live region.
- **The dev server no longer watches the build outputs** (`dist-examples`, `dist`): the e2e run
  builds the examples site while the dev server runs, and on Windows a `social.png` held mid-copy
  made the watcher throw `EBUSY` and the server exit under the other project's tests.

### Internal

- The devkit's own suites follow the rules they ship: `devkit.spec.ts` measures contrast with
  `getRenderedContrast` / `getRenderedColors` (five in-page copies of the WCAG maths are gone —
  one hid the bug above), the six tests on `test/*.html` pages moved to `kit-fixtures.spec.ts`
  (the built-site project ignores it; no more skips), and literal viewports became `VIEWPORTS` or
  two named sizes under test.
- Unit tests share `withTemporaryDirectory`, `writeFiles`, `withEnvironment`,
  `withWorkingDirectory`, `runQuietly` and `getFindingLines` (`test/fixtures.js`) instead of eleven
  temp-folder blocks, two console captures and hand-restored environment variables. The build test
  runs Vite's CLI with node instead of `npx`: `npm test` takes about 8 s (was about 35 s cold).
- Dropped two browser tests that tested something else: `getFixtureUrl` (a pure function — its
  cases moved to the unit test) and "VIEWPORTS are the shared presets" (it read back the size
  Playwright had just set).
- Named by the get / fetch / load convention (BlissFramework JS naming, 2026-12-01): the raw
  `npm view` call is `fetchNpmViewField` (was `getNpmViewField`); the async Apple-platform verdict
  is `checkApplePlatform`, since a predicate is never async.
- The spotlight is aligned with web-commandpalette 2a9d9ef and core 2aa5627 again (the focus
  marks above, and `isApple` reads `window.components.os`, then Client Hints before `navigator.platform`, like core; the other
  upstream changes — option renames, `KeyChord` flags, text-input, docs — touch nothing the kit
  mirrors). The devkit builds on `@keenmate/base-css-variables ^2.3.0`, so
  `check:contract` knows `--base-focused-outline-color`.
- The playground follows the scaffold (the same element, e2e and unit-test files, vitest +
  happy-dom) and records its one accepted deviation: `devkit.spec.ts` opens example pages because
  the kit lives there (`VALIDATION-NOTES.md`, C-CA-11). New specs: the focus marks at 3:1 for four
  accents in both themes, a dark section on a light page, the button opt-out and sizes, `hidden`.
- `vite-plugin-dts` stays a bare import (a comment says why): it's the devkit's own dependency,
  not a peer.
- Code standards (audit group 5): check names in one `CHECK_NAMES` table; `getSuiteRuns` returns
  data instead of adding findings; `applyControl` → `reconcileControlVariable`; one ancestor walker
  (`getNearestAncestorPath`: the rulebook, a hoisted core) and one JSON reader; core's checkout found
  through its registry entry, not a hard-coded sibling path; `getRgbaColors` and `getRenderedColors`
  share one in-page colour probe (they had two copies that already rounded differently); log lines
  format their detail with `renderValueText`; `migrate-e2e.mjs` uses the shared text helpers; named
  constants for the core package, author / license defaults, the default dev port, dist-tags,
  sync item kinds, Playwright timeouts and devices, the frame count, the page modes, the chapter
  nav's texts and the stacked-table label attribute; 23 exports only their own module used are
  internal now.
- Bliss alignment of the CLI started (`docs/bliss-alignment-plan.md`, not published). Phase 2, "let it
  crash": every `catch` takes only the error it is for (`MODULE_NOT_FOUND`, `URIError`, a selector
  `SyntaxError`, a storage `DOMException`, a `JSON.stringify` `TypeError`) and rethrows the rest; the
  `execCommand` fallback removes its textarea even when the command throws. Phase 3, providers:
  `src/providers/` (registry, rulebook, component-files, devkit, npm, peer-modules, browser — none
  calls another), `src/mappers/config-mappers.js` (the config, pure), `src/managers/config-manager.js`
  (asks the providers), `helpers/version-helpers.js`; the port numbers are constants. Phase 4, managers
  and feature folders (`src/cli/features/`): `components` (`kmwc new`: manager, scaffold provider,
  package.json mapper — it no longer calls `sync`'s `run()`), `sync` (the plan and
  `syncComponentFiles`), `pages` (check-pages: manager, page-reports and dev-server providers),
  `doctor` (manager + checks; a finding keeps its message — it is data). The checks read a
  repo's files through the component-files provider; `npm pack` is the npm provider's. Phase 5:
  every command is a feature folder (`variables`, `release`, `catalogue`, `ports` too) and reads and
  writes only through providers; `src/cli/commands/` is gone.
- Feature test-coverage matrix (`docs/feature-matrix.md`, not published): 581 promised
  behaviours, each with the test that fails when it breaks. Batch 1 closed the CLI, doctor and
  build gaps, each new test proven to bite (the code broken on purpose, the test failing): the
  kmwc binary's exit codes, the npm gates (`check-release` "already published", `kmwc new` name
  check and devkit range) against a stand-in npm, `check-vars --strict`, `check-pages` on a broken
  page, doctor exiting 0 on warnings, `--no-rulebook` / `--no-pack`, the prefix reaching the
  rulebook suites, the chapter-index warning, `staticPaths`, the preset's overrides, the build
  defines, `window.__KMWC__`, each Playwright project's engine.

## [1.0.0-rc19] - 2026-11-30 [PUBLISHED]

### Added

- **`waitForFrames(page, count = 2)` (`/playwright`)** — waits for animation frames in the page,
  for work a component defers to `requestAnimationFrame` that leaves no state to wait for. Six
  suites wrote the same double-rAF promise inside `page.evaluate` (grid alone 29 times, plus three
  copies of a `nextFrames` helper).

### Fixed

- **The page-error guard now fails a `test.fail()` test whose page threw.** It ran only when the
  test's status matched its expected status, so an expected-to-fail test whose body passed never
  reached it, and nothing proved the guard could fail a test at all. It now runs whenever the test
  otherwise passed.

### Changed

- **Video is recorded only on the first retry** (`video: 'on-first-retry'`, like the trace). It was
  `retain-on-failure`: every test recorded a video and deleted it on a pass — CPU on every local run
  of ~5000 component tests for nothing. Local runs don't retry, so they record nothing; CI retries
  twice and keeps the video of the retry.

- **Tool versions are settled here (rulebook C-TE-15).** `peerDependencies` now name every test
  and build tool a component uses: `vite ^7.3.8`, `@playwright/test ^1.65.0`, and as optional peers
  `vitest ^5.1.0`, `happy-dom ^21.0.4`, `jsdom ^31.0.1`. `engines.node` is `^22.22.2 || >=24.15`
  (vitest 5 and jsdom 31 need it; Node 20 is out of support). On 2026-11-30 seven repos ran three
  vitest majors and two happy-dom majors, four of them happy-dom 15 with a critical sandbox-escape
  advisory — each repo had kept what it was created with. Vite 8 is a separate step: it changes
  the bundler under every component build.
- **`kmwc doctor` `deps` checks those ranges** in the root and every workspace package: a declared
  tool with another major, or a minimum below the devkit's, is an error, and so is an
  `engines.node` that isn't the devkit's. It replaces the bare "vite is ^7" check.
- **`kmwc new` writes the settled ranges and `engines.node`** from the devkit's `package.json`
  instead of a second list in the scaffold code.
- **The CLAUDE.md block** names the unit-test rule (happy-dom by default, jsdom per file with a
  reason, never assert a fake of the API under test, setup / teardown / waits / stubs from
  `@keenmate/web-components-core/testing` — rulebook C-TE-16) and where tool versions are bumped.

### Internal

- Unit tests for `definePlaywrightConfig()`'s defaults (127.0.0.1 on the dev port, the dev server,
  retries / `.only` / server reuse on CI, the three engines, Firefox's two workers, the touch
  projects, overrides) — the playground overrides projects and webServer, so its e2e run never
  covered them. The `.d.ts` check runs both ways: a declared value the module no longer exports
  fails too. Playground specs prove the page-error guard fails a test and `waitForFrames` spans
  the frames it says (each checked by breaking the code).
- Playground on `@playwright/test ^1.65.0` and `vite ^7.3.8`, with `engines.node`.
- doctor tests: `isInsideSettledRange`, and the `deps` findings for a root tool, a workspace
  package's tool and a missing `engines.node`. The healthy fixture reads the settled ranges, so
  a bump keeps it healthy.

## [1.0.0-rc18] - 2026-11-29 [PUBLISHED]

### Added

- **Waits that replace fixed sleeps (`/playwright`).** `waitForAnimations(locator)` waits for every
  finite CSS transition / animation on the element, its light-DOM subtree and its shadow trees
  (endless spinners are skipped). `expectUnchanged(read, { duration, message })` reads a value,
  keeps reading it for `UNCHANGED_DURATION` (300 ms, exported) and fails on the first change with
  expect's diff; it returns the value. Migrating web-multiselect left six commented
  `waitForTimeout`s proving an absence, each with its own guess at "long enough" — the rulebook's
  C-TE-6 now rejects every fixed sleep, so these two (and `page.clock`) are the replacements.
- **`attachFixtureInitScript(page, (hooks, arg) => …, arg)` (`/playwright`)** — runs before the
  page's scripts with `window.fixture` already made, for a hook a test needs before load (a spy on
  a prototype and the list it fills). A bare `page.addInitScript` writing `window.fixture.x` threw
  inside the init script (nothing existed yet) and the test failed later on an undefined list.
- **Recorders from the spec, completed (`/playwright`).** `attachCallRecorder(locator, 'onOpen', {
  returnValue, mapArgs })` sets a callback property to a call recorder (calls land in the timeline
  with events); the spec-side `attachEventRecorder` takes `mapDetail` too. Both functions are sent as
  their source, like an init script. `getRecordedEvents(page, filter)` also takes `{ name,
  currentTarget, target }` (`'#id'`, `'<tag#id>'` or `'[#document]'`) — one recorder's records
  when a page and a spec both listen. Found moving web-multiselect's hand-written logs onto the
  recorders: an `open` detail's `controller` is non-enumerable and vanished from the recorded
  detail, and three specs grouped records by element by hand.
- **`renderLogLine(name, detail)` on the page recorder (`/fixtures`)** — writes the log line
  itself; web-treeview's 57 log assertions read `type:summary` (no space), so its `logEvents()`
  moved onto the recorder without rewriting them.
- **`shouldPrintToLog: false` on every recorder** (page `attachEventRecorder` / `createCallRecorder`,
  spec `attachEventRecorder` / `attachCallRecorder`) — records without printing. web-dropzone's
  upload-handler call recorder would otherwise add lines to logs its specs read line by line.
- **`scripts/migrate-e2e.mjs`** (maintainer script, not shipped) — the mechanical part of moving a
  component's suite onto `testing.md`: `markFixtureReady()` / `ensureFixtureHooks()` wiring in
  every fixture page, `window.__x` → `window.fixture.x`, `/test/` navigations → `loadFixture`; then
  it lists what needs a person (reserved keys, hooks written before `window.fixture` exists,
  hand-written event logs, fixed sleeps, local helper copies). Never touches CHANGELOG or docs.

### Changed

- **`window.fixture.events` / `.calls` / `.clipboard` / `.kit` are reserved.** `ensureFixtureHooks()`
  throws when one holds the page's own value (an event log keyed by name, a call counter), and
  `markFixtureReady()` turns that into the page's `data-fixture-error`, so `loadFixture` names the
  key. Three web-multiselect pages had replaced the recorder's `events` list with their own object
  and nothing noticed.

### Fixed

- The dev server no longer watches Playwright output (`test-results*/`, `playwright-report*/`,
  `blob-report*/`): a run with its own `--output` folder left a `video.webm` a browser still held, the
  watcher threw `EBUSY` on Windows and the server exited under every other run sharing it.
- `waitForAnimations` waits for transitions inside shadow trees: it read `document.getAnimations()`,
  which leaves them out, so on a shadow host (core's menu sheet) it returned while the sheet still slid.
  It now asks the element's own root and every open shadow root inside it.

### Internal

- Playground: `fixture-kit` covers the reserved keys, the init script, `expectUnchanged` and
  `waitForAnimations` (light DOM, shadow tree, an endless spinner); `devkit.spec.ts` drops its last
  two sleeps and its in-page WCAG maths for `waitForAnimations` / `getRenderedContrast`.

## [1.0.0-rc17] - 2026-11-28 [PUBLISHED]

### Added

- **e2e suites — one shape, devkit-backed (rulebook `testing.md`, C-TE-1 … C-TE-12).** Eight
  component repos had grown their own suites from the same seed: eight copies of the page-error
  guard, four of the WCAG contrast maths, four page-side "fixture kits", seven ways to wait for a
  page and about thirty `window.__*` globals. `/playwright` now also exports the **base test**
  (`pageErrors` auto guard, `consoleMessages`, `fixedTime` option — built on the runner's own
  `@playwright/test`) and the spec helpers: `loadFixture`, `getRecordedEvents` /
  `getRecordedCalls` / `getRecordedTimeline` / `clearRecordings`, `waitForFixtureReady` (after a
  reload), a spec-side `attachEventRecorder(locator | page, names)`, `getLogLines`, `getProperty`
  / `callMethod` (results made serializable in the page — `page.evaluate` alone turns a `Set`,
  `Map` or `File` into `{}`), `setProperty` / `setAttribute` (both await the element's
  `whenSettled()`), `attachClipboardRecorder` / `setClipboardFailing` / `getClipboardText`
  (`writeText`, `readText` and the `execCommand('copy')` fallback; `shouldFail` for the error
  path), `VIEWPORTS`, the `ignoredPageErrors` option, and the contrast helpers
  (`getRenderedColors` → `{ foreground, background }` over the page's real canvas — dark in dark
  mode, `getRenderedContrast`, `getContrastRatio`, `parseColor`, `getCompositeColor`,
  `getRelativeLuminance`, `getRgbaColors` — `oklch()` / `color-mix()` included). The new
  browser-side **`/fixtures`** entry is what fixture pages import: `markFixtureReady()` (sets
  `<html data-fixture-ready>` once every custom element is defined and every core element has
  settled — the same in Chromium, Firefox and WebKit; a page that never gets there sets
  `data-fixture-error` after 10 s and `loadFixture` fails with what it waited for),
  `attachEventRecorder` (records `target` / `currentTarget` / `bubbles` / `composed` and an
  `order` shared with the call recorders; `mapDetail` and `logTestId` options),
  `createCallRecorder` (`mapArgs`), `ensureFixtureHooks` (`window.fixture`; a hooks object the
  page made itself gets the missing lists), `mapToSerializable` (`File`, `Error`,
  `AbortSignal`, `Set`, `Map`) and `fixtures/style.css`. The API was checked against all eight
  component suites before release, so each can migrate without a local workaround.
- **`kmwc doctor` runs the rulebook's `testing` suite** (repo-wide). Existing suites fail it until
  they migrate (D-TE-4 order: fixtures.ts → ready signal → `window.fixture` → shared helpers →
  sleeps).

### Changed

- **The Playwright preset runs Chromium, Firefox and WebKit** by default (Firefox at most 2
  workers), at 1440×1024; `hasTouchProjects` adds `touch-chromium` / `touch-webkit` for
  `*.touch.spec.ts`. `getDefaultProjects(devices)` returns the list for configs that extend it.
- **Standard scripts:** `test:e2e` = `playwright test --project=chromium` (development and the
  `/publish` gate), new `test:e2e:all` = every project, `test:e2e:install` installs all three
  browsers; the Makefile gets `test-e2e-all`. `kmwc sync` only adds missing scripts — an existing
  `test:e2e` is updated by hand (C-TE-8 reports it).
- **The dev and preview servers bind `127.0.0.1`** (`DEV_SERVER_HOST`), and the Playwright preset
  and `kmwc check-pages` target it. "localhost" could resolve to ::1 only, and Firefox then got
  connection refused under parallel load (web-treeview patched it locally; web-multiselect forced
  `--workers=4`). A browser opening `http://localhost:<port>` still reaches the server.
- **The Playwright preset no longer drops to 1 worker on CI** — Playwright's default (half the
  cores) everywhere; Firefox stays at 2.
- **`kmwc new`** scaffolds `e2e/fixtures.ts`, `test/COVERAGE.md` and `test/NOTES.md`, and its
  specs and fixture pages use `loadFixture` / `markFixtureReady` / the event recorder.

### Fixed

- **Spotlight — focus returns to the Search button in Safari.** WebKit doesn't focus a clicked
  button, so closing the spotlight opened from the trigger left focus on `<body>`. The trigger now
  focuses itself before opening.

### Internal

- The playground suite follows `testing.md` (fixtures.ts on the devkit base, fixture pages ready
  via `markFixtureReady`, a `fixture-kit` spec for every helper) and passes in Chromium, Firefox
  and WebKit; `npm run test:e2e:all` runs the three. Its projects are now `chromium` / `firefox` /
  `webkit` (dev server) and `built`.

## [1.0.0-rc16] - 2026-11-27 [PUBLISHED]

### Added

- **Examples kit — CSS-variable controls and value readouts, no page script.** All eight
  component repos wired inputs to CSS variables by hand (`style.setProperty` plus an output label,
  17 pages), and web-multiselect and web-daterangepicker each carried the same ~150-line theming
  playground (apply, list as `:root { … }`, reset, Google Fonts loader). An input with
  `data-kmwc-css-variable` (`-unit`, `-target`; a radio group: the checked radio; `-start-is-default` for a
  colour input that only shows the default) now sets its variable — start value on load,
  persisted value on reload — with `<output for>`, `data-kmwc-css-variables-readout`,
  `data-kmwc-css-variables-reset` and `data-kmwc-font-link` (which dispatches
  `kmwc-font-link-load` for a shadow root that imports the font). A
  `<pre data-kmwc-value-readout="<id>">` replaces the `JSON.stringify(el.selectedValue)` on
  every change. Playground WG04 / WG12 and a fixture page cover them in e2e.
- **Examples kit — `.resize-frame` and `.width-readout`.** Four repos had their own draggable
  box for container-responsive demos (web-multiselect, web-treeview, web-components-core,
  web-daterangepicker): page CSS, inline styles (one with a hard-coded colour) and a page
  `ResizeObserver` for the width chip. The kit now has the frame — a dashed box with a
  horizontal drag handle, starting at `--kmwc-resize-frame-width` and never wider than the
  screen — and the readout: `data-kmwc-width-readout="<id>"` shows that element's live width,
  `data-kmwc-narrow-below` turns it to the warning tone. `attachWidthReadouts()` is mounted with
  the kit; playground WG11 shows both.

- **`docs/` — the devkit's manual, out of the README.** The 700-line README is now a 273-line
  landing page in the rulebook's shape (What is it, What's New, Catalogue, Demos & docs,
  Install, Quick start, Developing the devkit — with the code layout —, About, Built with
  BlissFramework, License), and every `readme-structure` auto check passes. The reference moved
  verbatim into `docs/usage.md` (`package.json#kmwc`, the presets, the `/examples` API),
  `docs/cli.md` (every command, doctor, scaffolding, migrating) and `docs/examples.md` (the
  kit); `docs/theming.md` (tokens over `--base-*`, repo colours, dark mode, code colours, focus
  and layers) and `docs/accessibility.md` (keyboard, ARIA, focus and motion of the kit's
  controls) are new. `docs/` is published, and doctor's hints point at these pages.

### Changed

- **`renderExamplesIndex({ containerElement })`.** The option that places the index page was
  `containerEl`; the naming rules spell out `Element`. `containerEl` is still read.
- **`checkMatchesAny()` is now `hasMatchingField()`** (`/examples`). A predicate is `is*` / `has*`;
  `check*` returns a verdict. No component calls it (the spotlight is its only user), so there is
  no alias.

### Fixed

- **The registry still gave web-editor the CSS prefix `km`.** The editor renamed its prefix to `we`
  (its `refactor(css)!` commit), so its doctor failed with `[registry] kmwc.prefix "we" ≠ registry
  prefix "km"`. `components.json` and the README catalogue now say `we`.
- **`kmwc social-image` drew a library as an element.** The card's tag line is `<tag>`, and a
  library has no tag, so web-components-core's card read `<web-components-core>`. A component
  still shows its `<tag>`; a library, showcase or docs repo shows its npm package name.
- **Links and focus rings vanished with a dark accent in dark mode (and a pale one in light).**
  The kit drew links, the page footer, active markers, `<mark>` text, input borders and every
  keyboard focus ring in the raw repo accent. web-components-core's Keenmate navy (`#041e42`)
  is navy on the navy-slate dark page — the footer was unreadable and Tab focus almost
  invisible — and an amber accent read 1.6:1 on white. A new `--kmwc-accent-text-color` keeps
  the accent's hue but clamps its lightness (≥ L 0.75 on dark, ≤ L 0.5 on light); text, lines
  and `--kmwc-focus-ring` use it, while fills with on-accent text keep the raw accent. An e2e
  spec measures a footer link (≥ 4.5:1) and the focus ring (≥ 3:1) for five accents in both
  themes. The contract's `--base-primary-text-color` formula fails the same way for navy
  (under 2:1), so the kit derives its own.
- **The spotlight's highlighted row lagged behind the pointer.** Rows faded their background
  over 0.15 s (wcp's own fade), so the highlight trailed the mouse and the arrow keys. The row
  now changes at once — a deliberate difference from wcp, marked in `spotlight.css`.
- **Link previews showed `&mdash;` as text.** The composer decoded only six entities, so a
  subtitle like `drag &mdash; a full editing workbench` (web-treeview) reached `og:description`
  as `&amp;mdash;`, and LinkedIn / Slack showed the literal entity. The spotlight's index had the
  same gap with other entities (`&copy;`). The composer, the chapter index and the doctor now share
  one decoder (`src/helpers/html.js`) that knows the typography pages write and every numeric
  reference.
- **Doctor checked pages the build skips, and missed `vite.config.mts`.** Doctor listed every root
  `*.html`, ignoring `kmwc.examples.excludedPages`; it now checks the pages the examples build
  builds. Its own list of Vite config names lacked `.mts` (a repo using it got "no vite.config.*");
  doctor, `check-pages`, `sync` and the port scan now share one list in Vite's lookup order.
- **`kmwc new` pinned core `1.0.0-rc21` without a core checkout.** The fallback was a version
  written into the code months ago. It now takes core's `rc` dist-tag from npm (the sibling
  checkout still wins; the hard-coded fallback is only for `--offline`).
- **`attachControlsPersistence().clear()` threw where storage is blocked.** Every other storage
  call already degraded to "nothing saved"; `clear()` now does too.
- **Doctor's loader-class check matched the wrong classes.** Its pattern was built in a template
  literal, so `\.` and `\w` lost their backslashes: any character before the prefix counted
  (`.cms-loader` read as prefix `ms`'s) and `.ms__loaders` counted as the loader.

### Internal

- **Shared helpers instead of copies.** `src/helpers/` holds the side layer the CLI, the Vite
  preset and the kit share: `html` (one escaper, one decoder, start tags and attributes), `text`
  (case mapping, dedent, line endings, line numbers, marked blocks), `css`, `url` (paths and
  origins), `file-system` (JSON that keeps its indentation, recursive file lists), `peer-modules`,
  `npm` and `template`. The kit gained `dom`, `storage` and `clipboard`. They replace four HTML
  escapers, three entity decoders, three npm spawns with different shell settings, two recursive
  directory walks and the copy-button feedback written twice; `src/constants.js` holds the file
  names and URLs several modules used to spell out. The composer and doctor now share one rule
  for which `.code-block[data-language]` blocks can be highlighted.
- **`config.js` split.** The registry (components.json, kinds, port blocks, sibling checkouts,
  `--register`) is `src/registry.js`, the rulebook lookup `src/rulebook.js`, the devkit's own path
  `src/devkit-root.js`; `config.js` maps package.json#kmwc and re-exports what it used to export.
  `mapKmwcConfig()` takes a `registry` (it said "pure" but read components.json). The kinds are one
  table (`REGISTRY_KINDS`) instead of ~20 string literals, and one `PORT_BLOCK_SIZE` replaces the
  copy doctor kept. A unit test walks the kit's import graph: nothing the browser loads may import
  a Node built-in.
- **Doctor split into checks.** `src/cli/repo-checks.js` (560 lines, eight concerns) and doctor's
  240-line `checkComponent` became one module per area under `src/cli/checks/` (repo setup, page
  CSS, page code, ports, library output, workspace, core loader, variable manifest, analytics,
  package contents, rulebook suites, validation notes), each with its pure `parse*` / `get*`
  functions and its doctor step. Doctor is the manager: it reads every page once (it read each
  five times), runs the steps and prints. A findings model replaces the `{ addPass, addWarning,
  addError }` triple, and an accepted rulebook deviation carries `isAcceptedDeviation` instead of
  being recognised by its message text. `kmwc check-vars` and doctor share the manifest verdict
  from `checks/variable-manifest.js` (doctor imported it from the other command). Synchronous
  file reads are `get*` (they were `load*`, the rulebook's async verb); their pure text halves
  are `parse*`. Doctor's findings on web-multiselect, web-grid, web-components-core and
  web-treeview are identical before and after.
- **The spotlight's mirrors, one file per source.** `spotlight.js` held the dialog, its markup,
  core's body scroll lock and core's keyboard helpers; `chapter-search.js` held core's search
  normalization. They are now `spotlight.js` (open / close, keys, list movement),
  `spotlight-render.js` (wcp `render.ts`), `keyboard.js` (core `isApple`, `matchesShortcut`,
  `isImeEnter`; wcp `chordKeycap`), `scroll-lock.js` (core `scroll-lock.ts`) and
  `search-normalize.js` (core `normalize.ts`), so `spotlight-mirror.json` maps sources to files
  one to one. The kit's mirrored `isTypingTarget` is gone: wcp gates only its `g <letter>`
  sequences on it, which the kit doesn't mirror, and nothing called it.
- **Names follow the verb registry.** Predicates are `is*` / `has*` (`isFragment`,
  `isHelpRequested`, `isPortInRange`, `isHardcodedColor`, `isApple`, `isModChord`, `isImeEnter`;
  `checkIs*` mixed the verb and the predicate). Verbs outside the registry are gone:
  `composePage` → `renderPage`, `resolveIncludes` → `renderIncludes`, `getPageMeta` →
  `parsePageMeta`, `inspectPage` → `getPageLayout`, `activateChapter` → `setActiveChapter`,
  `labelStackedTable` → `reconcileStackedTableLabels`, `openChapter` → `commitChapter`,
  `writeScaffoldFiles` → `generateScaffoldFiles`; the spotlight's mirrored wcp names
  (`animateClose`, `completeClosingNow`) stay until wcp renames them. Abbreviations in the flag
  parser are spelled out, values say what they hold (`logicClassName`, not `logicClass`), and the
  kit's buttons share one `--kmwc-focus-ring` token.
- **Unit tests per area.** The 1,200-line `test/devkit.test.js` is `config`, `sync`, `cli`,
  `checks`, `kit`, `vite` and `helpers` `.test.js`, with the shared fixtures in `test/fixtures.js`;
  the same 63 tests, now beside what they cover.

## [1.0.0-rc15] - 2026-11-27 [PUBLISHED]

### Added

- **Link previews for every example page.** A pasted link to an example site showed only the page
  title. The layout now writes `description`, Open Graph (`og:title`, `og:site_name`,
  `og:description`, `og:url`, `og:image`), a Twitter card and `<link rel="canonical">` into every
  page; a full document gets them too unless it has its own `og:title`. Text comes from
  `kmwc:title`, the new `kmwc:description` (else the subtitle, else `kmwc.tagline`); URLs from
  `kmwc.examples.canonicalOrigin`; the optional new `kmwc.examples.socialImage` adds an image (large
  card). `kmwc doctor` warns when a preview would have no URL or no description, and `kmwc new` sets
  `canonicalOrigin` to `https://examples.<id>.keenmate.dev`. Run `kmwc sync` for the CLAUDE.md block.

- **`kmwc social-image` — the link-preview card.** Draws `social.png` (1200×630) into the repo
  root: the component's title, tag and tagline (three lines at most) on its colours, the site
  address and the official Keenmate logo for dark backgrounds on a translucent dark plate (the
  logo's red stays visible on every colour). Commit it: the config picks it up as
  `examples.socialImage`, pages get `og:image` / `twitter:image` and a large card, and the examples
  build copies it next to the pages. Doctor warns when a site has no preview image.

- **Each repo's colours live in the registry.** `components.json` entries carry an `accent` pair
  (`[start, end]`); it is the example site's accent and the preview card's gradient. Five repos
  shared one purple — daterangepicker, commandpalette, dropzone and core now have their own
  (multiselect keeps `#667eea → #764ba2`, treeview its green). A unit test rejects a shared pair or
  a colour too light for white text. `kmwc.theme` still overrides the registry, but doctor warns;
  a registered component with no `accent` is a warning too.

- **Doctor warns about a `data-language` code block it can't highlight.** The composer only
  highlights a block whose code is plain escaped text; one holding markup — leftover
  highlight spans, a button, an unescaped `<` like `Promise<false>` — stayed plain without a
  word. `[pages]` now lists those blocks with their lines.

- **Doctor's hand-copied-snippet check reads the legacy `<pre class="code-block">`** too; it saw
  only a `<pre>` inside a `<details>` or a `div.code-block`, so excerpts of a live script in that
  form passed unnoticed (found in web-dropzone's sweep).

- **`make image-logs` and `make image-push`.** The generated Makefile follows the examples
  container's logs and pushes the image to the registry in `IMAGE_NAME`. Run `kmwc sync` to
  pick them up.

### Changed

- **The default examples image moved to `registry.keenmate.dev/<id>-examples:prod`** (was
  `registry.km8.es/…`). A component that sets `kmwc.image.name` keeps its own; otherwise
  `kmwc sync` rewrites `IMAGE_NAME` in the Makefile, and a `.makefile.env` override still wins.
- **The spotlight shares core's scroll lock** (core rc26 `lockBodyScroll`, ported): it pins `<body>`
  instead of only setting `overflow: hidden` (which iOS Safari ignores for touch scrolling), gives
  the scroll position back on close, and counts on `globalThis[Symbol.for('km-scroll-lock')]` like
  every copy of core, so closing the spotlight no longer unlocks the page under a component's open
  sheet.
- **Scaffold docs name core rc26's `setProperties()`** (was `setAttributes()`) in `docs/usage.md`.
- **`applyTheme()` → `setTheme()`** (`@keenmate/web-components-devkit/examples`; naming: `apply` is never
  a method name). No alias: no component calls it; the theme switch is the kit's own.
- **The spotlight caught up with web-commandpalette** (45 wcp commits; where wcp now calls core,
  the kit mirrors that core function — it still imports neither):
  - Search is core's standard Keenmate search at its defaults: accents and case are ignored (`ces`
    finds `Český`, `lodz` finds `Łódź`), and the highlight covers the source letters.
  - Closing plays wcp's exit animation (backdrop fade, dialog slide-up). Re-opening mid-close
    cancels it; reduced motion and the phone sheet close at once.
  - The phone sheet's header is core's sheet chrome at its defaults: a 56px bar, an ellipsised
    title, and a 44px round ✕ whose tap area reaches into the corner. It now matches every
    component's phone sheet. The landscape side insets are respected.
  - Ctrl/⌘+K is matched exactly, like core `matchesShortcut('Mod+K')`: ⌘ on Apple, Ctrl
    elsewhere, no other modifier. It also works on a non-Latin layout (physical key).
    The keycap reads `Ctrl+K`.
  - IME keys are ignored in Safari too (keyCode 229). The active row scrolls the list only,
    never the page. The results list is no longer a tab stop. Clicking a row keeps focus in the
    input, and titles are `<bdi>`.
  - Not ported (they need core): page `inert` while open, the phone Back gesture, keyboard-inset
    fitting, and the shared page-wide live region.

### Fixed

- **The kit's buttons sat above a component's phone sheet.** The chapter nav, theme switch and
  spotlight trigger had a bare `z-index: 9000`, above core's modal tier (`--base-z-modal`, 7000)
  where a phone sheet opens, so they covered the sheet's close button and a tap on the chapter
  nav did nothing (web-multiselect on a phone). The chrome now sits just under
  `--base-z-modal-backdrop` (`--kmwc-z-index-chrome`), so every overlay covers it; the spotlight
  dialog uses the modal tier like web-commandpalette (`--kmwc-z-index-spotlight`).
- **Controls persistence left a select empty after an option was renamed.** A saved value no
  option offers any more (e.g. `multi` after it became `multiple`) was assigned anyway, so the
  select showed nothing and the page's own `change` handler received `''`. Such a value is now
  skipped and the page's default stays (found in web-treeview / svelte-treeview's interaction
  page).

- **The kit never loaded on a page with `İ` in it.** The kit script went in before the
  page's last `</body>`, found in `html.toLowerCase()` — but `'İ'` lower-cases to two
  characters, so every `İ` earlier in the page moved the cut one character left and the build
  wrote `</<script …>body>`: no kit CSS or JS, and a parse5 warning. Found on
  web-components-core's search page (since rc07). The tag is now found in the original text.
- **The spotlight's match highlight slid off the match** after an `İ` in a chapter title,
  for the same reason (`İzmir, S<mark>myrna</mark>`). Mirrors web-commandpalette's
  `highlight()`, fixed there too.
- **Rows a page script writes into a stacking table after load had no labels** on a phone (a
  live readout filled with `innerHTML`). The kit now watches each stacking table and labels
  rows as they arrive; calling `attachStackedTables()` again is no longer needed.

### Internal

- `npm run check:spotlight-mirror` flags a mirrored source that moved or was deleted upstream;
  wcp's `src/filter.ts` had moved to `src/helpers/` and the check stayed green. The mirror map
  lists the core functions the kit now mirrors, and both repos are aligned at their HEAD.

## [1.0.0-rc14] - 2026-11-13 [PUBLISHED]

### Added

- **Syntax-highlighted code.** `<kmwc-demo>` code is highlighted at build time (and on each
  dev request) with [Shiki](https://shiki.style), so pages load no highlighter and the Copy
  button still copies the exact text. A hand-written `.code-block` opts in with
  `data-language="html|js|ts|css|json|svelte|sh"` when its code is plain escaped text, and
  gets the demo's Copy button too (unless it has a button of its own); an unknown language
  fails the page, and a block without the attribute stays as written, with no button.
  Colours come from the `--kmwc-code-*` tokens, now with `--kmwc-code-type-color` and
  `--kmwc-code-tag-color`. Shiki is a devkit dependency: components need no change.

- **On a phone a `.reference-table` stacks into cards.** Below 768 px every row becomes a
  card: the first cell its title, every other cell under its column's header. The kit copies
  the headers onto the cells as `data-label` (a label the page wrote wins) and adds table ARIA
  roles, which `display: block` would otherwise cost in Safari, so pages need no markup
  change. A grid read down its columns keeps the sideways scroll with `.table-scroll`; any
  other table stacks with `.table-stack`. `attachStackedTables()` re-labels tables a page
  renders late (or call `mountExamplesKit()` again).

### Changed

- **The code comment and keyword colours are lighter** (`#a0a8b4`, `#d38fe6`): the old ones
  were 3.9:1 and 4.1:1 on the light-mode code surface, under WCAG AA. Nothing coloured code
  with them until now.

- **A `.reference-table` keeps the names in its first column whole.** Its first-column
  `<code>` is `white-space: nowrap`, so an option name like `selectionMode` no longer breaks
  mid-word (inline `code` elsewhere still breaks anywhere so it can't widen the page). A very
  long name widens the column. Pages that carried their own nowrap rule for this can drop it.

### Fixed

- **"Copied!" on a code block reads in light mode.** It took the page's success colour, dark
  green on a light page, on the code surface that stays dark in both themes (1.4:1). It now
  takes the new `--kmwc-code-success-color`, a code-surface tone like the other
  `--kmwc-code-*` colours (above 4.5:1 in both themes).
- **A code block's copy button stays put when the code is scrolled sideways.** The block
  itself was the scroll container, so its absolutely positioned button (the `<kmwc-demo>`
  Copy button, a page's `.copy-button`) scrolled away with the code on a phone. Now the
  `<pre>` (or a bare `<code>`) inside it scrolls and the button stays at the frame's corner.
- **A phone's scrollbar no longer lies on a scrolling table's last row** (or a code block's
  last line): the scrolling box keeps 0.5rem free at its bottom for the overlay bar. Code
  blocks keep their height.
- **`<code>` in a table no longer splits mid-word to squeeze a column** (`fals|e` in a
  Default column next to a long name). In tables it takes `overflow-wrap: break-word`, which
  sizes the columns by whole words and still breaks a word that can't fit at all.

## [1.0.0-rc13] - 2026-11-12 [PUBLISHED]

### Added

- **Release notes (rulebook `release-notes.md`, 2026-11-10).** Every rc, minor and major
  ships `release-notes/<version>.md`, the upgrade guide (a patch with only Fixed / Internal
  entries may skip it; the scaffold's `/publish` asks). Doctor runs the rulebook's
  `release-notes` suite for every published package (components and libraries). `kmwc new`
  scaffolds the first release's guide (`release-notes/0.1.0.md`; the template file is
  `__VERSION__.md`, named like `__FEATURE__`), lists `release-notes` in `files`, and opens
  What's New with the "Upgrade guide:" line; `--minimal` gets its own text.

### Changed

- **The scaffold's `/publish` follows the rulebook spec, not web-multiselect's copy.** Its
  canonical sections now carry the release-notes wiring (Step 1 drafts the notes, Step 4 keeps
  the upgrade-guide links, Step 5 validates them, Step 10 stages them; Step 9 ships
  `release-notes/`). "Or `make publish`." left the Report's canonical text — the spec doesn't
  have it — and became an extra bullet after it. The rulebook's new C-PC-12 compares every
  canonical section with `publish-command.md` itself, and the playground's doctor runs it, so
  the template can't drift from the spec again. The devkit's own `/publish` got the same
  changes; its first release notes are due with this version.
- **The scaffold follows core's theme model (rulebook color-scheme.md, 2026-11-10).**
  `dark-mode.css` is now the canonical block: `:host([data-context-theme="dark"|"light"])`,
  which core mirrors from the page or a `theme-source`, then `:host([data-theme=…])` per
  instance, declared last so it wins. The `:host-context()` rules for `[data-theme]`,
  `[data-bs-theme]` and `.dark` / `.light` are gone (Firefox doesn't support `:host-context`,
  Safari only partly), and with them the C-CS-3 / C-CS-11 failures every `kmwc new` started
  with. The dark-mode fixture and spec test the new paths: a live page class on `<html>`, a
  `theme-source` that isn't an ancestor (only `data-context-theme` can reach it, so the old CSS
  fails it), and a per-instance `data-theme="light"` beating a dark page. `docs/theming.md`
  describes the signals core reads. The core fallback for a devkit without a core checkout
  beside it is `1.0.0-rc21` (it was rc12; core mirrors `data-context-theme` from rc13).

### Internal

- **The devkit ships its own release notes.** `release-notes/` is in `files`;
  `1.0.0-rc13.md` is the first.

## [1.0.0-rc12] - 2026-11-09 [PUBLISHED]

### Added

- **Doctor flags hand-copied snippets of a live demo.** The README and every component's CLAUDE.md
  say "never hand-copy a demo into a `.code-block`", but doctor didn't check it, so older pages
  still carry dozens of `<details><summary>Show code</summary><pre>…` and
  `<div class="code-block"><pre>…` copies that drift from the demo next to them. Doctor now reads
  each page's hand-written code blocks (a `<pre>` in a `<details>` or a `.code-block`, outside
  comments), decodes them and warns under `pages` when one copies the page's live content: a tag
  carrying a live element's `id`, code that reaches a live id (`getElementById('x')` /
  `querySelector('#x')`), a tag whose ≥ 2 valued attributes all sit on a live tag of the same
  name, or ≥ 3 non-trivial lines repeated from the page's markup / scripts (2 when they are ≥ 30 %
  of the snippet). One warning per page lists the lines; the fix is `<kmwc-demo>`. A reference
  snippet that mirrors no demo on purpose carries `data-kmwc-snippet` on the block (or its
  `<pre>`). A warning, not an error: pages migrate one at a time. First runs: web-daterangepicker
  17, web-dropzone 23, web-treeview 13, web-components-core 3 copies; generic API listings and
  data shapes stay quiet.
- **`kmwc ports` — the port check across the whole registry.** Doctor checks one repo: its own
  configs, and siblings that sit inside its block. A repo that was never migrated was only seen
  when the repo it collided with ran doctor. `kmwc ports` (run in the devkit checkout) reads every
  `components.json` entry checked out next to it — kmwc.ports, script `--port` flags, vite /
  playwright configs, Makefiles — and lists every port outside the entry's block, naming the
  entry whose block it lands in. Exit 1 on any. A repo may use the blocks of entries inside it
  (the devkit's Makefile runs the playground). First run: web-grid's docs on 12400
  (web-commandpalette's block), web-component-framework-test on 12300 (web-treeview's),
  web-switch on 21112, and the four showcases on Vite's defaults and 8080.
- **The variable manifest points at the published schema.** `kmwc new`, both scaffold templates
  and the playground write `"$schema": "https://schemas.keenmate.dev/component-variables/v1.schema.json"`
  (`MANIFEST_SCHEMA_URL`), served from the KeenMate/schemas repo. The old raw-GitHub URL never
  resolved, so no editor ever validated a manifest. Doctor warns under `vars` when a manifest has
  no `$schema` or a different one — today every component still carries the old URL.
- **`readBy` base entries.** A `--base-*` read by a core module the component renders, not by its
  own CSS (core's menu reads `--base-dropdown-*`), carries `"readBy": "@keenmate/web-components-core"`
  in the manifest; `check-vars` and doctor no longer call it dead. The rulebook's matching
  `"input": true` for unset-by-design component variables needed no change here — check-vars
  already counts a read as present.
- **`appendLogLine(panel, { name, detail, variant })` — event-log lines from the kit.** The kit
  styled log panels and `.log-line` timelines, but had no way to write a line, so about 20 pages
  across daterangepicker, multiselect, web-components-core and dropzone each built entries with
  their own `innerHTML` template and hard-coded colours. The new function in `/examples` appends
  one timeline line — time, name, then the detail (text as-is, anything else pretty-printed JSON)
  — and keeps it in view. `variant` takes the contract's role names (`info` | `success` |
  `warning` | `danger`, rulebook D-NC-23) and maps onto the existing `.log-line--info|ok|warn|err`;
  an unknown one throws. Playground WG09 shows it.
- **The theming control panel is kit CSS.** multiselect, dropzone and daterangepicker each carried
  the same ~30-line `<style>` block on their theming page (daterangepicker's with hard-coded greys,
  dropzone's without the section rule). `.controls-header`, `.control-section` (+ `h3`) and
  `.section-desc` now live in the kit next to `.control-row` / `.control-group`, under the names the
  pages already use, so the three copies can go. Playground FC13.
- **`mapToEscapedHtml(value)` is exported from `/examples`.** Pages that build markup from data
  wrote their own `esc` / `escapeHtml` 14 times (web-components-core 8, dropzone 3, multiselect,
  treeview); the kit had the function (the spotlight's) but kept it private, plus two more private
  copies in the index page and the footer, which now import it.

### Changed

- **BREAKING (example pages): `.note.error` is `.note.danger`.** The note variants are now the
  contract's role names — `.info`, `.success`, `.warning`, `.danger` — like the message `variant`
  (rulebook D-NC-23). No alias. One page uses the old name: web-treeview `examples-tree-editor.html`.
  Playground WG10 shows the four.

### Fixed

- **An event-log entry built from an indented template showed the template's whitespace.** The
  kit kept line breaks (`white-space: pre-wrap`) on every child of a log panel, meant for text
  lines. A page that wrote a structured entry from an indented `innerHTML` template
  (daterangepicker's events page) got the template's own newlines and indentation as visible
  gaps: the time indented, the name on its own line, the payload far below. Line breaks are now
  kept on `.log-line` / `.event-entry` lines and on elements holding only text (a JSON detail),
  not on a container of other elements.

- **`<kmwc-demo>` with an HTML comment inside it was never expanded.** The composer split the page
  at comments before matching demos (the way includes skip commented-out tags), so a `<!-- … -->`
  inside a demo left its opening and closing tags in different pieces. The page kept the raw
  `<kmwc-demo>` with no code block, and nothing reported it (three agents hit it in one day while
  converting web-multiselect). The composer now scans once, left to right, and consumes a comment
  or a whole demo, whichever comes first. A comment inside a demo stays in its live markup and in
  the shown code (a `</kmwc-demo>` written inside that comment doesn't close the demo); a demo that
  is itself commented out is still ignored. A `<kmwc-demo` left outside comments and scripts after
  rendering (no closing tag, or a demo nested in a demo) is now an error that names the page, like
  the include errors.

## [1.0.0-rc11] - 2026-11-06 [PUBLISHED]

### Added

- **Doctor understands monorepos: `kmwc.packages`.** Doctor assumed the repo root was the package.
  In web-dropzone (npm workspaces: a private root holding the example site,
  `packages/web-dropzone` the component, `packages/web-dropzone-core` a headless library) that gave
  113 errors that said little: `npm pack` on the private root "leaked" 101 files npm never publishes,
  six rulebook suites couldn't find a component at the root, the overlay suite scanned
  `node_modules`, and the loader check silently skipped — while the component's real findings
  (129 non-BEM classes, no Custom Elements Manifest setup …) never showed. `"packages": [{ "path",
  "kind": "component" | "library" }]` lists what the repo publishes: doctor packs each package, runs
  the rulebook suites for its kind inside it (`rulebook:<suite>@<path>`; publish-command and
  example-pages stay repo-wide at the root), and checks the loader class per component package.
  Doctor warns when npm workspaces aren't all listed, errors on a listed path without a
  package.json, and never packs a private workspace root. Without `packages` a repo is one package
  at its root, as before.
- **Every example page gets the footer.** Only the index had one ("Created by Keenmate s.r.o. |
  GitHub | web-components-devkit vX"); the other pages just ended. The kit now appends the same
  line to every page but the index (`mountPageFooter()`, `.kmwc-page-footer`), inside the layout's
  container. The index and the page footer render it from one function (`renderFooterLineHtml()`),
  so they can't drift.

## [1.0.0-rc10] - 2026-11-05 [PUBLISHED]

### Added

- **Doctor runs the variable-manifest check.** `kmwc check-vars` only ran inside `npm run build`, so a
  red manifest went unseen until a build: web-treeview's `check:vars` failed on core's
  non-contract `--base-accent-color` while doctor passed. Doctor now reports the same verdict
  (`vars`): missing / dead `--base-*` and dead `--<prefix>-*` entries are errors, undocumented
  `--<prefix>-*` a warning. `loadManifestVerdict()` is shared by both.
- **Opt-outs for markup that is right on purpose:**
  - an element whose own `style="…"` sets fixed colours carries `data-kmwc-fixed-colors` (doctor's
    colour check). Markup a render callback draws inside a shadow root can't be styled by page CSS,
    so inline is the only way there (web-treeview's context-menu role chips);
  - `data-kmwc-undefined` on an element a demo leaves undefined on purpose — check-pages no longer
    reports it (core's PG01 registers its element on a button press). The "never defined" problem
    names the attribute;
  - `<!-- kmwc-other-ports: why -->` in a doc that names other repos' ports on purpose (a dated
    plan, a cross-repo review) — doctor's port scan skips it.

### Changed

- **Doctor: the loader check tells a collision from a rename.** On a core that still draws
  `<prefix>-loader`, CSS that styles both classes has its own element called `<prefix>__loader`
  (web-multiselect's loading-state row). That was reported as a rename done too early (error); it is
  now a warning that core's loader takes the name — and those rules — with the bump, so rename the
  component's element in the same change.

### Fixed

- **Fragment pages: `<link>` / `<style>` text inside an attribute value stayed put.** The composer
  moved a `<link>` it found in a tooltip (`title="…the <link> in <head>"`) into `<head>` as an empty
  element, and the tooltip lost its text (web-multiselect). It now reads whole start tags, quoted
  attribute values included, and moves only real `<link>` / `<style>` elements.
- **Inline code in light mode** read at ~3.3:1 — the raw accent on the pale chip. The text keeps the
  accent hue at most 0.5 lightness (≥ 4.5:1 for every accent the spec tries, light and dark).
- **Doctor: a rulebook suite that never ran counted as a pass.** Only exit 2 was read as "could
  not run"; any other exit without `FAIL` lines passed. On Windows a bare `bash` can be WSL's, which
  can't read `C:/…` paths — every suite exited 127 and doctor reported the rulebook green (found when
  `make publish-rc` ran the tests from PowerShell). Doctor now runs Git for Windows' bash (from PATH
  or the install root; `KMWC_BASH` overrides) and warns on any exit but 0, or 1 with `FAIL` lines.

### Internal

- **Tests on the critical paths.** Doctor end to end on fixture repos (a healthy repo is clean, each
  broken one gets its finding; `doctor.js` 26% → 98% of lines); a real `vite build` of the playground
  must emit exactly what doctor checks package.json against, with the UMD global and every export
  `index.d.ts` declares; `kmwc new` (full and `--minimal`) scaffolds a repo doctor finds clean;
  `kmwc sync` rewrites only what it owns and `--check` writes nothing; `check-release` keeps an rc off
  `latest`. Composer cases for single-quoted values, `<style>` text and a `>` inside an attribute.
- **`npm run test:e2e:coverage`** (maintainer) — the dev-server e2e run with line coverage of the
  kit's browser code (`src/examples/*.js`, 84%), snapshot before every navigation.
- **README:** a sentence about `data-kmwc-undefined` had landed inside the rc09 What's New bullet;
  it's back in the check-pages docs.

## [1.0.0-rc09] - 2026-11-04 [PUBLISHED]

### Added

- **check-pages: page CSS that only matches inside a shadow root.** A page's own rules (its `<style>`
  blocks and `examples-local.css`) are matched against the loaded page. A rule whose element (the last
  compound, pseudo-classes dropped) exists nowhere in the document but inside a component's shadow root
  never applies — page CSS stops at the shadow boundary. web-treeview styled the rows its
  `renderNodeCallback` draws that way (custom-layout: `.file-icon`, `.node-badge`, `.badge-new` …;
  responsive: `.isco-row`, `.dev-badge` …, 18 rules); against its pre-fix pages the check reports
  exactly those. Checked once per page (first width).

### Fixed

- **The grey secondary button in dark mode** (`button.secondary` / `.btn-secondary`) had white text on
  `#9ca3af` at 2.54:1. That grey sits just under the on-colour formula's 0.34 luminance switch, so the
  formula picked white. It showed on 9 web-treeview pages ("Clear", "Reset", "Move up" …) and on every
  other site's grey buttons. The button now has its own fill, `--kmwc-neutral-fill-color`
  (`#6b7280` light / `#4b5563` dark, white text ≥ 4.5:1 in both, hovered too), and
  `--kmwc-neutral-fill-color-hover`. Muted dots and pills keep the light `--kmwc-neutral-color`.

## [1.0.0-rc08] - 2026-11-04 [PUBLISHED]

### Added

- **Doctor: hard-coded colours in page CSS** (warning). A colour literal (`#hex`, `rgb()` / `hsl()` /
  `oklch()`, a named colour) on a colour property in a page `<style>`, a `style="…"` or
  `examples-local.css` stays the same when the theme switch flips the kit to dark. web-treeview's
  migration kept 10 pages' own `<style>` blocks, and 8 of them had search bars, status bars, badges and
  panels that didn't follow dark mode. rc07 only flagged rules that restyle a kit class, so nothing
  reported them. `var()` fallbacks and `light-dark()` pairs pass. A block that shows fixed colours on
  purpose (a theme gallery, an iOS mockup) opts out with `<style data-kmwc-fixed-colors>`, or one
  rule with a `/* kmwc-fixed-colors: why */` comment before it (the playground's e2e fixture red).
- **Doctor: the loader class matches the installed core** (error). Core 6d6b768 renamed the default
  loader's class from `<prefix>-loader` to `<prefix>__loader`, with no release that emits both. A
  component that renames its selector before the core bump, or forgets to after it, ships an unstyled
  loader. No rulebook check sees that, and a VALIDATION-NOTES `## C-NC-8` hides a leftover `.x-loader`
  (drp has one for other classes). Doctor reads which class the installed core's `render-loader.js`
  draws and fails on a `src/**/*.css` selector for the other one.

### Fixed

- **Inline `<code>` in dark mode** was the accent colour on a neutral `#2b2b2b` chip: about 3:1, and
  web-treeview's `#059669` green read dim in prose and tables. The chip is now a step up from the main
  surface (`oklch(from --kmwc-main-bg calc(l + 0.07) …)`, slate on slate), and the text is a new
  `--kmwc-inline-code-color`: the accent hue at a lightness of at least 0.8 in dark, the accent as-is in
  light. An e2e spec checks 4.5:1 for the default, green, navy and amber accents.

## [1.0.0-rc07] - 2026-11-03 [PUBLISHED]

Found migrating web-treeview — each item is something doctor missed or got wrong there.

### Added

- **`kmwc check-pages`** — loads every example page in Chromium at 1440 / 390 / 320px and
  reports page and console errors, failed requests, custom elements that never get defined and a
  page wider than the viewport (with the widest elements named). treeview's iOS-Files mockup
  (`width: 420px`) and theme gallery (`minmax(500px, 1fr)`) pushed a phone sideways and only a
  browser could tell. Starts the repo's dev server, or `--url` for one already running (the built
  site on the preview port); `--widths`. It looks inside shadow roots and at text (a long word
  sticking out of a box that fits), and skips what can't widen the page (code blocks and other
  scrolling boxes, hidden or fixed layers such as a closed chapter-nav panel). `kmwc sync` adds a
  `check:pages` script and a `make check-pages` target.
- **Doctor: accepted deviations** — a rulebook failure whose id heads a section of
  `VALIDATION-NOTES.md` (`## C-CST-4 / C-CST-10 — …`) is an architectural decision recorded per the
  rulebook and counts as a pass (`--verbose` lists them). treeview's documented C-CST-4 / C-CSS-1 /
  C-NC-6 showed as errors.
- **Doctor: library outputs** — every `./dist/…` target in package.json (`main`, `module`, `types`,
  `style`, `exports`) must be a file the library build emits, and before the switch the old
  `lib.name` must equal `kmwc.library.globalName`. The preset's defaults would have renamed
  treeview's UMD global (`WebTreeView` → `WebTreeview`) and its CSS (`web-treeview.css` →
  `style.css`) without a word.
- **Doctor: ports** — a script that pins its own `--port`, a config / Makefile / doc port outside the
  repo's registry block, and a sibling checkout listening inside it are reported. treeview ran on
  21111 (docs too), and web-daterangepicker hardcoded treeview's 12300; the check also finds
  web-multiselect and web-dropzone on 12200 and web-component-framework-test on 12300.
- **Doctor: analytics** — a Plausible site id another repo also uses is an error (treeview's
  snippet borrowed web-multiselect's, so its traffic was counted as multiselect's).
- **Doctor: page CSS the kit covers** — page `<style>` / `examples-local.css` rules on kit-owned
  selectors (`.kbd`, `kbd`, `mark`, `.pill` …) and one-declaration inline styles a kit class covers
  (`width` on a field → `.w-*`, `margin-left: auto` → `.push-end`, `margin-top: 1rem` → `.mt-1`)
  are warnings.

### Changed

- **check-vars: input variables** — in the default mode a component variable is present when it is
  declared **or** read. A knob that is read but never declared is an input, unset by design:
  treeview forwards `--wtv-context-menu-*` to core's private `--_km-menu-*` so a page-wide
  `--km-menu-*` still applies, and declaring them would break that chain — check-vars called all 26
  dead. A read-with-fallback that isn't in the manifest is now reported as undocumented.
  `cssVariables.sources` also takes a package path (`@keenmate/web-components-core/dist/menu/styles.js`)
  for the `--base-*` reads of a core module the component renders.

### Fixed

- **The text "&lt;head&gt;" / "&lt;/body&gt;" on a page no longer receives the injected snippets** —
  the plugin put the theme / page-config / analytics block after the first `<head…>` match,
  which also matched `<header>` (a page without `<head>`), and the kit's module script before
  the first `</body>`, which can be text inside a page's inline script (the kit then landed
  in that script and broke it). Now: the first real `<head>` tag outside HTML comments, and
  the last `</body>`. Same failure as web-multiselect's live action-buttons page, where its
  own Dockerfile's `sed '/<head>/r …'` put the Plausible snippet (an HTML comment) into the
  page's module script, so no picker got its options.
- **Headings break instead of widening a phone** — a chapter heading naming an API outside
  `<code>` (drp's `EV05 · getMonthDataCallback & beforeMonthChangeCallback`) and the examples index
  title ("Web DateRangePicker" at 2.5rem) had no break opportunity at 320px. `h1`–`h4` get
  `overflow-wrap: anywhere`; the index title is 2rem on a phone.
- **A 250px widget fits a 320px phone** — body + card padding left 240px, so an inline calendar
  widened the page. Below 400px the body pads 0.75rem, cards and example sections 1rem, demo cards
  and demo areas 0.75rem (264px inside a card).
- **`mark` no longer splits a word** — the 2px side padding cut a match inside a word apart
  (core's Search page: "Town send"); `padding: 0`, and a match that wraps keeps its look on both
  lines (`box-decoration-break: clone`).

## [1.0.0-rc06] - 2026-11-01 [PUBLISHED]

### Added

- **`<kbd>` and `<mark>`** — every component documents a keyboard map and most highlight
  search matches, and pages either left them in the browser's look (core's Interaction page:
  18 bare `<kbd>`s) or styled them locally (core's Search page). A `<kbd>` now looks like the
  spotlight's key hints and a `<mark>` like its match highlight. Widgets page WG08.
- **Field widths** — a native field is ~20 characters wide, so pages set inline widths (core:
  14). A number field is now 7rem (six digits and the spin buttons; a `.form-group` still
  stretches it), and `.w-xs` / `.w-sm` / `.w-md` / `.w-lg` (4 / 6 / 9 / 12rem) size a short
  field. `.push-end` moves an item to the end of a `.controls` row. Form controls page FC12.
- **`kmwc.library: false`** — for a repo that builds its package itself (core: `tsc`) or ships
  none. Plain `vite build`, the devkit's library mode, refuses to run instead of emptying
  `dist/`; `vite build --mode examples` still builds the site, and sync no longer proposes a
  `build: vite build` script. `{ "shouldBuild": false, "entry": … }` keeps the pages' entry.
- **`kmwc.cssVariables: false`** (or `checkMode: "off"`) — sync stopped re-adding `check:vars`
  only when there was no manifest; now it can be switched off (core builds its variable names
  by interpolation, which the checker can't see). `kmwc check-vars` then skips.
- **Doctor knows libraries** — a repo whose registry entry (or `kmwc.kind`) is `library` runs
  only the rulebook suites that apply to it: naming-conventions, readme-structure,
  publish-command, example-pages. The CSS, Custom Elements Manifest, overlay and
  component-structure suites check what a custom element ships; on core they gave 12 errors
  and 4 "suite could not run" warnings. No prefix warning for a library.

### Fixed

- **`kmwc <command> --help` ran the command** — only a top-level `--help` was handled and
  unknown flags were ignored, so `kmwc sync --help` did a full sync (it overwrote core's
  Makefile). `--help` / `-h` after any command now prints that command's usage and exits 0,
  and an unknown option is an error (exit 2). Every command declares its flags; a boolean
  flag no longer swallows the next word as its value.
- **Inline `<code>` widened a phone page** — a long identifier has no break opportunity, so
  `resolvePresentation(mode, env, map)` in a heading made core's page 350px wide at 320px.
  Inline code now breaks anywhere; code in a `<pre>` keeps its lines.
- **Muted log text failed contrast on the light panel** — `--muted` lines, the seq / time /
  source cells and the empty placeholder used `--kmwc-text-color-3`: 2.83:1 on the light
  `.log-panel` in the light theme (WCAG AA wants 4.5:1). They now use `--kmwc-text-color-2`.
  A spec checks every tone on both panels in both themes.
- **`.css-readout` sat on the demo above it** — it had no top margin (core carried 8 inline
  margins); it now has 0.75rem.

- **Timeline log lines on a phone** — the cells (`.log-line__seq`, `__time`, `__source`,
  `__name`) never shrink and the row never wrapped, so on a narrow panel, or with a long
  source name, the detail got the few pixels left over: one letter per line. The row now
  wraps, and the detail wants ~14rem beside the cells; with less room it drops under them at
  full width. Wide panels are unchanged. A cell is capped at the panel width.

## [1.0.0-rc05] - 2026-11-01 [PUBLISHED]

### Changed

- **`.event-log` is now the same panel as `.log-panel--dark`** — the legacy console differed
  in small ways (grey base text, 0.8rem, 200px cap, no columns), so old and new logs looked
  slightly different. It now renders exactly as `.log-panel--dark` (light base text,
  0.85rem, `--log-max-height`, default 220px), and an `.event-entry` holding `.event-time`
  / `.event-name` is a timeline row: aligned time column, the detail wrapping in its own
  column, tones via `.log-line--*`. Other `.event-log` markup (lines without
  `.event-entry`, page-own classes) just gets the panel look.

### Added

- **Log lines: one tone set, timeline columns, text logs, empty placeholder** —
  web-components-core's pages each coloured their log lines (four schemes mixing severity
  with "what happened"). A `.log-line` now takes one of the pill tones — `--ok`, `--info`,
  `--warn`, `--err`, `--muted` — and `--action` marks a "you clicked X" line. On
  `.log-panel--dark` and `.event-log` the tones switch to fixed light tints
  (`--kmwc-console-ok|info|warn|err-color`), so they stay readable on the console in both
  themes. Every line in a log keeps its line breaks and indentation. The cells
  `.log-line__seq`, `__time`, `__source`, `__name` turn a line into aligned columns, with
  the detail wrapping in its own column. `<pre class="log-panel">` is a log fed by
  `textContent`; `data-empty` is shown while a panel is empty.
- **`.pill--info` / `--muted` and `.status-dot--info` / `--muted`**, so pills, dots and log
  lines share the same five tones.
- **`.mono`** (monospace text without the code chip; `textarea.mono` for a JSON editor),
  **`td.is-highlight`** (one highlighted cell) and **`.check-list`** (checkbox / radio
  options one per line, a long label wrapping beside its box).
- Playground: WG01 and WG03 show the tones, new WG05 (timeline), WG06 (text log, empty
  placeholder), WG07 (`.mono`), FC11 (check list), TB06 (highlighted cell); e2e specs.

## [1.0.0-rc04] - 2026-11-01 [PUBLISHED]

### Fixed

- **A wide `<pre>` or table in a `.grid` / `.grid-2` / `.card-grid` item no longer widens the
  page on a phone** — grid items kept `min-width: auto` (their min-content), so the single
  `1fr` column grew past the screen instead of letting the content scroll. Items now get
  `min-width: 0`. Reported from web-components-core's page migration.
- **Long `<code>` in a `.controls` button wraps** — rc03 only wrapped code inside
  `.controls` labels; it now covers any `.controls code`, and a `.controls` button is
  capped at the row width.
- **The playground's form-controls page now links `examples-local.css`** — FC08's
  `.fc-player` row was unstyled; the e2e spec now checks it.

### Added

- **Playground: a Widgets page** (`examples-widgets.html`, WG01–WG04) showing the kit's
  opt-in helpers as they are today — light and dark `.log-panel`, the legacy `.event-log`,
  `.pill` / `.status-dot` tones, `.display-sliders` with a live `.css-readout` — the base for
  the coming log-tone work. With an e2e spec.

## [1.0.0-rc03] - 2026-11-01 [PUBLISHED]

### Fixed

- **Example pages no longer widen the page on a phone** — on screens ≤ 768 px a
  `.reference-table` scrolls inside its card, a long `.controls` label (or `<code>` in it)
  wraps and a `.controls` select is capped at the row, instead of overflowing. Besides the sideways scroll, an over-wide page made mobile
  browsers grow the layout viewport (a 390 px phone reporting ~600 px), so pages that
  demo device / breakpoint detection showed the wrong class.
- **The scaffold's component CSS no longer sets `box-sizing` on the host page** — the
  `*, *::before, *::after { box-sizing: inherit }` reset in `templates/new/src/css/base.css`
  (also in the `--minimal` scaffold and the playground) reached the page through the light-DOM stylesheet, in a layer that beats
  `@layer kmwc`, so every page control rendered content-box (the spotlight input overflowed, a
  36 px input came out 38 px). It is scoped to `:host *` now; components scaffolded with an
  earlier devkit should make the same one-line change. A unit test now rejects any universal or
  bare-element selector in the scaffold CSS.

### Added

- **Form controls: one look for native inputs on every example page** — text fields, selects
  and list boxes, textareas, checkboxes (incl. indeterminate), radios, switches
  (`<input type="checkbox" role="switch">`), ranges, colour and file inputs and fieldsets are
  styled without a class, modelled on pure-admin's forms: inputs, selects and buttons share
  `--kmwc-control-height`, so a row of them lines up in any container (not only `.controls`);
  the focus border and halo, placeholder, disabled tone, the checkbox size and the
  `--base-icon-check` / `-indeterminate` tick read the `--base-*` contract. Rules are
  zero-specificity (`:where()`); `kmwc-native` on an element or an ancestor keeps the
  browser's own controls. Outline buttons are as tall as filled ones now (transparent border).
  The playground's new `examples-forms.html` shows them all.
- **Tables: every `<table>` on an example page is styled** — a header fill, row lines, hover
  tint, caption and footer, as pure-admin's `.pa-table`. `.reference-table` looks as before;
  new modifiers combine with it or a bare table: `.table-full`, `.table-bordered`,
  `.table-striped`, `.table-compact` (tighter cells, and the inputs / selects / buttons in it
  shrink with them via `--kmwc-control-height`), plus `tr.is-highlight` on any table and a
  `.num` cell (right-aligned, tabular figures). Every table, not only `.reference-table`,
  scrolls inside its card on a phone. Pages no longer need their own table CSS with fixed light
  colours (core's `.rs-table`, which breaks in dark mode). New playground page
  `examples-tables.html`.
- **Spotlight: Ctrl/⌘+K chapter search across every example page** — matches a chapter whose
  section code or heading text contains the query (`th7` finds `TH07`; uncoded `Summary` /
  reference sections by title), grouped by page with the current page first; Enter jumps,
  Ctrl/⌘+Enter opens a new tab. The Vite plugin builds the index (`virtual:kmwc-chapters`)
  from every page's `<h2>`s; `kmwc.examples.isSpotlightEnabled: false` turns it off. It mirrors
  web-commandpalette's markup, matching, keyboard map, open/close and CSS without depending on
  it — `npm run check:spotlight-mirror` lists what changed there since the last alignment.
  New page tokens `--kmwc-overlay-bg` and `--kmwc-focused-bg` / `-text-color` / `-outline`
  read the same `--base-*` hooks as wcp, so both look alike under a theme.
- **Short chapter links** — `#th07`, `#th7` or the slug of an uncoded heading scroll to that
  chapter on arrival.
- **`make dev` (and `kill-port`, `build-examples`, `preview-examples`) at the repo root** — the
  standard targets, run against the playground; `make playground` is gone.
- **`kmwc doctor` runs the rulebook's new `example-pages` suite** — every example `<h2>`
  carries a permanent section code (`TH07 · Title`), a prefix belongs to one page, no code
  is used twice. The generated CLAUDE.md block points at the rule. The convention was
  already in the scaffold and the playground but written down nowhere, so sessions
  building new pages didn't know it.

### Known issues

- **Opening the spotlight shifts the page sideways** on systems with classic scrollbars: the
  mirrored core `lockBodyScroll()` only sets `overflow: hidden`, so the scrollbar disappears
  (wcp has the same jump). pure-admin / pure-css avoid it with a `position: fixed` lock and
  width compensation; the proposal to bring that into core is in web-commandpalette's CLAUDE.md.

## [1.0.0-rc02] - 2026-10-31 [PUBLISHED]

### Added

- **`kmwc new --adopt`** for migrating a component that is already in the registry:
  the same scaffold, with the entry's port block and prefix (or `--prefix` when the
  entry has none), no npm-name check (the package may exist) and no registry edit.
  Scaffold into a scratch `--dir`, then move the component's code into it — how
  web-editor's one-package monorepo was flattened.

- **`npm run check:contract`** — `base-contract-check` (from `@keenmate/base-css-variables`,
  a devDependency) over the kit, the scaffold templates and the playground: every `--base-*`
  read or set exists in the contract, input fallbacks equal its defaults, derived ones are its
  formulas. Deliberate differences go in `contract-check.json` (the scaffolds' `inherit` font).

### Fixed

- **Kit and scaffolds read the 2.0 `--base-*` names.** `--base-accent-color*`,
  `--base-text-color-on-accent` and `--base-input-color` were removed in base-css-variables
  2.0.0, so a theme's primary never reached the example pages or a new component. Now
  `--base-primary-color` / `-hover` / `-active`, `--base-primary-bg-subtle(-hover)`,
  `--base-on-primary-text-color` and `--base-input-text-color`; the theming pages and docs set
  `--base-primary-color`. Fallbacks are the contract's: example pages default to the blue-500
  primary (was purple `#667eea`; the header gradient end now follows the accent), slate surfaces
  (dark main `#1e293b`, page `#f8f9fa` / `#0f172a`) and the contract text, border, hover, shadow
  and font values. The kit's status colours read `--base-<role>-text-color`; the danger button
  fills with `--base-danger-color` and its text is `--base-on-danger-text-color`. The secondary
  button and the index "new" badge compute their text from their own fill, so a light primary
  no longer turns them black.
- **`kmwc doctor` skipped every rulebook suite once the devkit came from npm.** The
  rulebook was looked up at a fixed path from the devkit (`<devkit>/../../BlissFramework`),
  which lands inside `node_modules` for an installed package. It is now the nearest
  `BlissFramework/guidelines/web-components` above the component (then above the
  devkit); `kmwc.rulebook.path` resolves against the component root.
- **Fragment pages: a `<style>` or `<link>` inside a `<script>` stays put.** Shadow-DOM
  styles and an SVG's own `<style>` written into a script were moved into `<head>`; they
  are strings there, not page elements.

### Migrated

- **web-editor** — flattened from a one-package npm-workspaces monorepo; registry entry
  now carries its prefix (`km`) and no longer says monorepo.
- **pure-css** (library, 15200) and **base-css-variables** (library, 15300) added to the
  registry.

### Internal

- **Root `Makefile`** for the devkit's own tasks: test, readme / contract checks, and
  `publish` / `publish-rc` gated on `kmwc check-release`.

## [1.0.0-rc01] - 2026-10-12 [PUBLISHED]

First release of `@keenmate/web-components-devkit`, plus the component catalogue.

### Added

- **Catalogue**: `components.json` registry (ids, CSS prefixes, port blocks, links);
  the README tables (components, libraries, showcases/tests — with each repo's
  dev port, no versions/status that would go stale) are generated by
  `npm run readme`. Port blocks of 100 per repo (dev = block, preview = +1,
  examples image = +10), numbered by 100 inside a range per kind with headroom —
  components 12100–14900, libraries 15000–15900, showcases/docs 16000–16900,
  tests 17000–17900 — so repos run side by side without collisions and new
  components land next to the existing ones.
- **Vite preset** `defineComponentConfig()` (Vite 7): dev server on a strict
  registry port, library build (es + umd + `style.css` + rolled-up d.ts), and
  `--mode examples` multi-page static build with relative asset URLs.
- **Examples kit**, injected into every root page: `@layer kmwc` design system
  merged from six diverged `examples-shared.css` copies, with `--kmwc-*` tokens
  read through the rulebook's `--base-*` taxonomy (`light-dark()` fallbacks) and
  a light / dark / auto theme switch that drives `data-theme` on `<html>`;
  kit-generated DOM is `kmwc-` prefixed BEM. Chapter nav (bundled Floating UI,
  shared slug logic, last-chapter highlight at page bottom), copy-link, version
  badge with build stamp, build-only Plausible. Helpers:
  `attachControlsPersistence`, `renderExamplesIndex` (its footer links the
  devkit version that built the site), `mountExamplesKit`.
- **Playwright preset** `definePlaywrightConfig()`.
- **CLI** `kmwc`: `sync` (Dockerfile, nginx.conf with immutable `/assets/`
  caching, Makefile + `Makefile.local`, .dockerignore, CLAUDE.md block, scripts),
  `doctor` (devkit checks + the BlissFramework rulebook's `*.checks.sh` suites),
  `check-vars` (declared/consumed modes; replaces three script copies),
  `check-release` (dist-tag ⇔ version, not yet on npm — gates `make publish*`),
  `new` (rulebook-shaped scaffold with intake: npm availability, reserved-prefix
  check, next free block in the component port range — a taken or misaligned
  `--port` is refused), `readme`.
- **Fragment pages**: a page without `<html>` gets the devkit layout (head, entry
  script, header, container) from `<meta name="kmwc:…">` tags; `<kmwc-include>` pulls
  shared partials (parameters, nesting, cycle detection); `<kmwc-demo>` renders live
  markup plus a code block of exactly that markup (and `<script data-kmwc-show>`), so
  snippets can't drift from demos. `kmwc doctor` lists pages still repeating the boilerplate.
- **Scaffold** (`kmwc new`): Element / Logic / types / logger layers, the
  canonical eight-file CSS set, Strategy-B dark mode, Custom Elements Manifest,
  README + `docs/`, CHANGELOG, LICENSE, `.claude/commands/publish.md`, examples,
  smoke + dark-mode e2e specs — example pages are fragments. `--minimal` gives an
  empty skeleton instead of the sample toggle. A fresh scaffold passes every rulebook suite.
- **Playground** (`playground/`): a component scaffolded with `kmwc new`, linked to
  the devkit and registered in the catalogue (port 17300) — the e2e test bed for
  the kit, the presets and the scaffold, in dev and in the built site.

- **Package-contents check** in `kmwc doctor`: `npm pack --dry-run` must not ship
  `CLAUDE.md` / `.claude/` (at any depth), tests and specs, example pages,
  partials, build/test output or local make config (`--no-pack` skips it).
  `kmwc new` ends `files` with `!**/CLAUDE.md` and `!**/.claude`.

- **`/publish` command** (`.claude/commands/publish.md`) for the devkit itself, in
  the rulebook's canonical shape (passes `publish-command.checks.sh`): gates are the
  unit tests, the playground e2e (dev + built), the playground doctor, `sync --check`
  and `readme:check`; "build" is an entry-point smoke test, since `src/` ships as-is.

### Fixed

- **Flash of unstyled page on every reload in dev** (FOUC): the kit stylesheet was
  imported from the kit's module script, which Vite dev applies only after the script
  runs. The plugin now loads it render-blocking: a `<link>` in `<head>` in dev, a CSS
  import (extracted to a `<head>` `<link>`) in builds. `auto.js` no longer imports
  it. An e2e spec loads a page with JavaScript off and checks it is styled.
- **Fragment detection** (`checkIsFragment`): a page is a full document only when it
  *starts* with `<!DOCTYPE` / `<html>` (after a BOM, whitespace or comments). A fragment
  whose script or code sample mentions `<html>` was passed through without the layout
  (found migrating web-commandpalette's playground page).

### Migrated

- **web-commandpalette** (1.0.0-rc02) — the first component on the devkit.
