# Feature test-coverage matrix

Every behaviour the devkit promises (in the code, the README and `docs/`), one row each, with the
test that would fail if it broke. Built 2026-12-01 against 1.0.0-rc20 (05c5733) by reading the
assertions, not by running a coverage tool. Not published (`package.json#files`).

**The rule:** a row is covered only if a named assertion fails when the behaviour breaks. A test
that runs the code and would still pass with the feature deleted is 👟, not ✅. "The playground's
doctor is clean" and "the e2e suite is green" prove no false positives, never that a check or guard
catches its case — that needs a test that feeds it the broken input.

| Status | Meaning |
|---|---|
| ✅ asserted | a named assertion fails if the behaviour breaks |
| ⚠ partial | some cases asserted, others not; or only weakly (only the pass path, a substring broken output would match too) |
| 👟 runs only | the code runs in a test, nothing fails if it breaks |
| ❌ none | no test reaches it |

Risk: **high** = breaks every component (or a publish) silently; medium; low.

## Totals

Audit 2026-12-01 → after batch 1 (CLI, doctor and build gaps) → after batch 2 (kit accessibility, the guard at load, contrast through shadow roots, peer resolution) → after batch 3 (the kit's medium gaps; one bug fixed); every new test proven to bite:

| Area | Rows | ✅ | ⚠ | 👟 | ❌ |
|---|---|---|---|---|---|
| [CLI commands](#cli-commands) | 101 | 43 → 64 → 72 | 18 → 14 → 11 | 6 → 1 | 34 → 22 → 17 |
| [Doctor](#doctor) | 121 | 88 → 93 | 13 → 12 | 4 → 3 | 16 → 13 |
| [Build and config](#build-and-config) | 116 | 67 → 80 | 19 → 17 | 2 → 0 | 28 → 19 |
| [Examples kit](#examples-kit) | 132 | 66 → 80 → 91 | 19 → 17 → 15 | 2 → 1 | 45 → 34 → 25 |
| [Testing tooling](#testing-tooling) | 117¹ | 73 → 78 → 89 | 14 → 13 → 9 | 6 → 5 | 17 → 16 → 14 |
| **All** | **587** | **337 → 381 → 400 → 425** | **83 → 75 → 71 → 64** | **20 → 12 → 10** | **140 → 116 → 104 → 88** |

¹ Includes 4 "crash-asserted" ✅ rows (the suite errors out if they break). PW-32 was a missing
feature — no `console.error` guard; the base test has one since (rulebook testing.md, 2026-12-01).

## Patterns behind the gaps

1. **Only the happy path is exercised.** `check-pages` has only seen clean pages, doctor has never
   exited 0 *with* a warning, the chapter-index warning is never printed, the "already on npm" gate
   always runs `--offline`. A check that always passed would go unnoticed.
2. **Commands are called in-process.** Most CLI tests call a command module directly, skipping
   `kmwc.js` routing, the per-command flag tables and the process exit code — the thing
   `make publish` and every `check:*` script gate on.
3. **The a11y contract is untested.** The specs find kit elements by class, never by role or ARIA
   state: the spotlight focus trap, `aria-activedescendant`, focus return, chapter-nav Esc and the
   focus ring are promised in `docs/accessibility.md` and asserted nowhere.
4. **Flags whose effect is invisible in the fixture.** `--minimal`, `--no-pack`, `--no-rulebook`,
   `check-vars --strict`: the test passes the flag but would pass without it too.
5. **Chromium only in the gate.** The Safari / iOS / WebKit-specific kit paths run only in the
   manual `test:e2e:all`.

## Top gaps across areas (high risk)

✅ = closed in batch 1 or 2 (the row below names the test).

| # | Row | Gap | Test idea |
|---|---|---|---|
| 1 ✅ | DOC-EXIT-3 | doctor with warnings but no errors exits 0 — never tested | fixture with one warning → exit 0 and `✓ 0 error(s), 1 warning(s)` |
| 2 ✅ | CLI-ROUTE-6 | exit code 1 reaching the process is never seen | spawn `check-release --tag latest --offline` on an `-rc` repo → status 1 |
| 3 ✅ | CLI-REL-3, CLI-PROV-4 | "version already on npm" gate and npm 404 → null never run | stub the npm provider; assert exit 1 "already published", null on 404 |
| 4 ✅ | CLI-VARS-2/3 | `check-vars` command and `--strict` untested (every build runs `check:vars --strict`) | spawn on a manifest with one undocumented variable: exit 0 / exit 1 with `--strict` |
| 5 ✅ | CLI-PAGES-3/5/6/9 | `check-pages` detection never seen firing | broken fixture page: page error, 404, undefined element, overflow → each line + exit 1 |
| 6 ✅ | VITE-35 | the plugin's chapter-index warning never runs | run the plugin's `load()` with a broken page, assert the warning |
| 7 ✅ | VITE-38 | `examples.staticPaths` never copied in a test | playground static folder fetched by a page in the `built` project |
| 8 ✅ | DOC-RB-11 | `kmwc.prefix` reaching the prefixed rulebook suites unchecked | stand-in suite echoes its prefix argument; assert it |
| 9 ✅ | PW-17 | default projects' browser engine unasserted (firefox/webkit could silently run Chromium) | assert `use.defaultBrowserType` per project |
| 10 ✅ | KIT-A11Y-SPOT | spotlight focus trap, `aria-activedescendant` / `aria-selected`, focus return on desktop and through shadow roots | Tab / Shift+Tab stay in the dialog; read the ARIA attributes; `document.activeElement` after Esc |
| 11 ✅ | KIT-A11Y-NAV | chapter nav Esc → focus to the toggle, `aria-expanded` | toggle, Esc, assert focus and the attribute |
| 12 ✅ | KIT-A11Y-FOCUS | focus-ring test reads `outline-color` only (passes with `outline: none`) | assert `outline-style` ≠ none and width > 0 on every kit button |
| 13 ✅ | VITE-17 | preset `plugins` / `overrides` / `getOverridesCallback` untested | unit: `defineComponentConfig` merges each into the returned config |
| 14 ✅ | CFG-24, VITE-6, VITE-21 | build define *values* and `window.__KMWC__` fields / `<` escaping unchecked | unit: generated defines equal package.json values; a `</script>` title stays inert |
| 15 ✅ | PW-72 | contrast walk never measured through a slot / shadow host | fixture with shadow text on a coloured host |
| 16 ✅ | PW-27 | page-error guard never shown catching an error thrown during load | `test.fail()` fixture that throws at module load |
| 17 ✅ | PEER-5/6 | peers resolving from the component, not the devkit, unproven | resolve from a temp root whose vite differs from the devkit's |
| 18 ✅ | CLI-NEW-20/22/23 | `--register` insertion, the online npm-name check, the `file:` vs `^version` devkit range | injectable npm + registry path; assert each |

## Keeping it current

- A new feature, flag, check or documented promise gets a row; a fixed gap flips to ✅ with the
  test's `file:line` and a note that it was proven to bite (break the code, see the test fail).
- Re-run the audit before a major release; rows are only as true as the last read.


## CLI commands

Scope: `src/cli/kmwc.js`, `src/cli/args.js`, `src/cli/features/{components,sync,pages,variables,release,catalogue,ports}`, and the providers they use (registry, rulebook, npm, devkit, scaffold).
Sources: `test/cli.test.js`, `test/commands.test.js`, `test/sync.test.js`, `test/config.test.js`, `test/helpers.test.js`, `test/checks.test.js`, `test/doctor.test.js`, `playground/e2e/devkit.spec.ts`. Promises come from the header of `kmwc.js`, `docs/cli.md`, `docs/usage.md` and `README.md`.
Rule: a feature counts as covered only if an assertion would fail when the behaviour broke. Most command tests call `run()` in-process, which skips `kmwc.js` routing and the per-command flag tables.

Legend: ✅ asserted · ⚠ partial / indirect · 👟 runs only · ❌ none

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| CLI-ARGS-1 | `--key value`, `--key=value`, booleans and positionals parse into `{ _, flag }` | ✅ | medium | cli.test.js:87-94, deepEqual of the parsed object, including a boolean that does not take the next word |
| CLI-ARGS-2 | An unknown `--flag` or a short `-x` throws `unknown option` | ✅ | high | cli.test.js:95-96, assert.throws with /unknown option "--chek"/ and /"-x"/ |
| CLI-ARGS-3 | A value flag with no value throws `needs a value` | ⚠ | low | cli.test.js:97 covers only a flag at the end of the args. `--title --register` (the next arg is a flag) is not tested |
| CLI-ARGS-4 | A boolean flag given a value (`--register=yes`) throws `takes no value` | ✅ | low | cli.test.js:98 |
| CLI-ARGS-5 | `--root` is a value flag for every command | ✅ | medium | cli.test.js:94, the parsed object contains `root: '../y'` |
| CLI-ARGS-6 | A lone `-` is a positional, not an option | ❌ | low | not tested |
| CLI-ROUTE-1 | `kmwc <cmd> --help` / `-h` prints that command's usage, exits 0 and never runs the command | ✅ | high | cli.test.js "<command> --help" (sync) + cli-process.test.js "a name taken on npm…" (`new --register --help` writes nothing, exit 0). The guard runs before any command loads |
| CLI-ROUTE-2 | An unknown option exits 2 with a message, prints usage and writes nothing | ✅ | high | cli.test.js ("every command"): each command from `kmwc --help` (so a new one is covered) — `--no-such-flag` exits 2 with "kmwc <command>: unknown option" and that command's usage, `--help` exits 0, nothing is written. Proven to bite (exit 1, the general usage, one command parsing loosely) |
| CLI-ROUTE-3 | Each command's flag table accepts its documented flags (`new`: title/tagline/tag/prefix/directory/port/register/minimal/adopt/offline; `check-release`: tag/offline; `check-vars`: strict; `sync`: check) | ⚠ | medium | through the real process now: `new` --prefix/--directory/--register/--minimal/--title/--tagline/--tag, `check-release` --tag/--offline, `check-vars` --strict (cli-process.test.js). Not yet: `new` --port/--adopt/--offline, `sync --check` |
| CLI-ROUTE-4 | No command, `help` or `--help` prints the global usage and exits 0; `help <cmd>` prints one command | ⚠ | low | cli-process.test.js: `--help` exits 0. The global help's content: cli.test.js "help" (every command under its group). `help <cmd>` not tested |
| CLI-ROUTE-9 | `--version` / `-V` prints `kmwc v<package.json version>` | ✅ | low | cli.test.js "<command> --help" spawns `--version` |
| CLI-ROUTE-10 | `--llm` names every command, every flag (global too) and every `KMWC_*` variable the code reads | ✅ | medium | cli.test.js "help": the env names are collected from src, so a new variable fails it until documented. Bites (KMWC_BASH renamed in the reference) |
| CLI-ROUTE-11 | A typo one edit from a single known command / flag (the command's own or global) is named, never run | ✅ | low | cli.test.js "did you mean"; the spawned `sync --chek` names `--check`. Bites (distance 2 suggests `snyc`) |
| CLI-ROUTE-12 | Every flag a command module reads (`args.x`) is one its definition parses; every command has a module | ✅ | high | cli.test.js "the definitions are what the commands read" — per command, from kmwc.js's routing table. Bites (doctor's `--offline` removed) |
| CLI-ROUTE-5 | An unknown command exits 2 with `unknown command "x"` | ✅ | medium | cli-process.test.js "an unknown command exits 2": status 2, stderr names it, usage printed. Bites (exit 1 instead of 2 fails) |
| CLI-ROUTE-6 | A non-zero return from `run()` becomes the process exit code (what `make publish` gates on) | ✅ | high | cli-process.test.js check-release / check-vars / new: exit 1 asserted on the spawned process. Bites (dropping the command's return code fails) |
| CLI-ROUTE-7 | A thrown error prints `kmwc: <message>` and exits 1 (KMWC_DEBUG adds the stack) | ✅ | medium | cli-process.test.js "check-release" unreachable registry: stderr `kmwc: …`, status 1. Bites (exit 0 on a thrown error fails). KMWC_DEBUG not tested |
| CLI-ROUTE-8 | `--root <dir>` makes a command act on that directory | ✅ | medium | devkit.spec.ts:1125-1127 runs check-pages with `--root playground` and asserts `✓ examples-widgets.html`, a playground-only page |
| CLI-NEW-1 | The default scaffold has no doctor errors and only the expected 3 warnings | ✅ | high | commands.test.js:181-200 (`checkComponent`: errors `[]`, exact warning list, passes for vite/pages/sync/variables/package-contents). The rulebook suites are off (`shouldRunRulebook: false`) |
| CLI-NEW-2 | `--minimal` lays the empty-skeleton overlay on top (empty ATTRIBUTE_TABLE, no events, stub CSS) | ✅ | medium | cli-process.test.js "a devkit not on npm…": --minimal → src/types.ts has no DEFAULT_LABELS; the full scaffold has them. Bites (flag ignored fails) |
| CLI-NEW-3 | `--prefix` is written to kmwc.prefix and used in the files | ✅ | high | commands.test.js:203, packageJson.kmwc.prefix === 'zqx'. The doctor run also passes |
| CLI-NEW-4 | A prefix is derived from hyphenated words or a short single word; an ambiguous name is refused | ✅ | medium | cli.test.js:51-53 (`generatePrefix`). commands.test.js:225 (web-colorpicker is refused with "cannot derive"). No test scaffolds with a derived prefix end to end |
| CLI-NEW-5 | A prefix that is not 2–4 lowercase letters, or is already reserved (registry, rulebook table, kmwc/base), is refused | ✅ | high | cli.test.js:55-60, commands.test.js:221-222 |
| CLI-NEW-6 | A prefix the rulebook reserved for this package is its own: accepted, and no "reserve the prefix" step is printed | ⚠ | low | cli.test.js:63-71 covers `getReservedPrefixes` and `getRulebookPrefix`. The `--prefix X ≠ rulebook prefix` error and the dropped next step are not tested |
| CLI-NEW-7 | `--title` sets kmwc.title, README and pages; the default is a Pascal-case name with a space | ✅ | medium | cli-process.test.js "--register…": kmwc.title === 'Zz Fixture'. Bites. The default title is not asserted |
| CLI-NEW-8 | `--tagline` sets the description and kmwc.tagline; the default is "<title> — a framework-agnostic web component." | ✅ | low | cli-process.test.js "--register…": description and kmwc.tagline. Bites. The default tagline is not asserted |
| CLI-NEW-9 | `--tag` sets the element tag and class names; an invalid tag (no dash) is refused | ⚠ | medium | cli-process.test.js "--register…": --tag reaches kmwc.tag and `customElements.define('web-zzq'`. Bites. The no-dash refusal is still untested |
| CLI-NEW-10 | Name normalisation: `@keenmate/x` or `x` becomes `web-x`, `@keenmate/web-x` | ❌ | low | not tested |
| CLI-NEW-11 | `--directory` is the target folder; the default is `../<id>` next to the devkit | ⚠ | medium | `--directory` is used and asserted (commands.test.js:184-189). The default path is not tested |
| CLI-NEW-12 | A non-empty target directory is refused and its files are untouched | ✅ | high | commands.test.js:226-229, rejects /exists and is not empty/ and keep.txt still reads 'mine' |
| CLI-NEW-13 | Without `--port`, the next free component port block is used and written to kmwc.ports.dev/image | ✅ | medium | cli-process.test.js "--register…": kmwc.ports.dev = the last component's block + 100, same as the registry entry |
| CLI-NEW-14 | `--port` is refused when it is not a multiple of 100 or belongs to another repo | ✅ | medium | commands.test.js:223-224 |
| CLI-NEW-15 | A valid `--port` is used as the block | ❌ | low | not tested |
| CLI-NEW-16 | A name already in components.json is refused without `--adopt` | ✅ | high | commands.test.js:219 |
| CLI-NEW-17 | `--adopt` on an unregistered id is refused | ✅ | medium | commands.test.js:220 |
| CLI-NEW-18 | `--adopt` success: takes the registered port and prefix, skips the npm-name check, leaves the registry alone, prints the missing-prefix hint | ❌ | medium | the success path is never run |
| CLI-NEW-19 | `--adopt` refuses `--register`, a `--prefix` or `--port` that differs from the entry | ❌ | low | not tested |
| CLI-NEW-20 | `--register` inserts the entry after the last entry of its kind in components.json, in the hand-kept format | ✅ | high | cli-process.test.js "--register…" (registry copy via KMWC_REGISTRY_PATH): the entry right after the last component, its exact fields, every other entry unchanged. Bites (appending at the end fails; --register ignored fails) |
| CLI-NEW-21 | Without `--register`, the registry entry JSON is printed for manual addition | ✅ | low | cli-process.test.js "a devkit not on npm…": the "Add it to the devkit registry" hint, registry file byte-identical |
| CLI-NEW-22 | Online intake: a package name already on npm is refused (`npm view`) | ✅ | high | cli-process.test.js "a name taken on npm…": stand-in npm knows the name → exit 1 "already exists on npm", nothing written; unreachable npm → exit 1. Bites |
| CLI-NEW-23 | Devkit dependency is `^<version>` when that version is on npm, else a `file:` link to the checkout (with an info line) | ✅ | high | cli-process.test.js: devkit version on npm → `^<version>`; not on npm → `file:` resolving to the devkit root + the info line. Bites both ways |
| CLI-NEW-24 | Core version comes from the sibling checkout, else npm `@rc`, else the fallback | ❌ | medium | not tested |
| CLI-NEW-25 | package.json: main, globalName, files exclusions, the release-notes entry | ✅ | high | commands.test.js:203-207. checks.test.js:45-46 asserts every PACKAGE_FILES_EXCLUSIONS entry |
| CLI-NEW-26 | package.json tool ranges and engines.node come from the devkit's peerDependencies and engines | ✅ | high | commands.test.js ("the scaffold passes doctor", full and --minimal): `@playwright/test`, happy-dom, vite, vitest and `engines.node` equal the devkit's `peerDependencies` / `engines`. Proven to bite (a hard-coded vitest range, a hard-coded engines) |
| CLI-NEW-27 | Template rendering: no unresolved `{{…}}`; `__FEATURE__` / `__VERSION__` file names; `_gitignore` becomes `.gitignore` | ✅ | high | commands.test.js (same test): no `{{…}}` in any scaffolded file, no `__…__` file name, `.gitignore` written and no `_gitignore`. Proven to bite (a placeholder in a template, `_gitignore` not renamed, `__FEATURE__` kept) |
| CLI-NEW-28 | The first-release upgrade guide exists and README links it | ✅ | medium | commands.test.js:207-211 |
| CLI-NEW-29 | `new` runs sync, so the generated files exist after scaffolding | ✅ | high | commands.test.js:199 has a pass for `sync` (the doctor diff against the sync plan) |
| CLI-NEW-30 | Scaffold CSS never selects the host page | ✅ | high | sync.test.js:370-391 checks every selector in templates/new and new-minimal CSS |
| CLI-NEW-31 | The scaffold passes the rulebook suites ("passes every rulebook suite on its first commit") | ✅ | high | commands.test.js ("the scaffold passes every rulebook suite", full and --minimal): the rulebook suites run on a fresh scaffold; the only findings allowed are C-CEM-3 … 6, the manifest files `npm run build` writes. Skipped when the rulebook isn't checked out next to the devkit. Proven to bite (a drifted `/publish` canonical line, a renamed `customStyles`) |
| CLI-NEW-32 | The numbered "Next:" steps are printed (reserve prefix, install, dev port) | ❌ | low | not asserted |
| CLI-SYNC-1 | sync writes Dockerfile, nginx.conf, Makefile, .dockerignore (and the release workflow, CLI-SYNC-19) from templates with the GENERATED header | ✅ | high | sync.test.js:331-337 (every .tmpl: no placeholders left, GENERATED_MARK present). commands.test.js:271-273 (`--check` says "everything in sync" after sync) |
| CLI-SYNC-2 | Makefile: recipes use tabs, DEV_PORT, `publish` / `publish-rc` gated by `check-release` | ✅ | high | sync.test.js:338-343 |
| CLI-SYNC-3 | Makefile includes `Makefile.local` and `.makefile.env` (documented extension points) | ❌ | medium | the `-include` lines are not asserted. commands.test.js:262 only checks that Makefile.local is not overwritten |
| CLI-SYNC-4 | Dockerfile COPYs every package.json path (monorepo) | ✅ | low | sync.test.js:346-349 |
| CLI-SYNC-5 | A hand-edited generated file is overwritten with the template | ✅ | high | commands.test.js:245, 261: the Makefile is back to its synced text |
| CLI-SYNC-6 | A deleted generated file is recreated (`✓ create`) | ✅ | medium | commands.test.js:275-277 |
| CLI-SYNC-7 | Local files are never touched (Makefile.local, team text outside the CLAUDE.md block) | ✅ | high | commands.test.js:262-263 |
| CLI-SYNC-8 | CLAUDE.md block: inserted after the H1, replaced in place, idempotent; created when CLAUDE.md is missing | ✅ | medium | sync.test.js:351-361. The "no H1, so the block goes at the top" branch is not tested |
| CLI-SYNC-9 | `.gitignore` gains `<outDir>/` and `.makefile.env` under `# kmwc` when missing; an entry without the trailing slash counts | ✅ | medium | sync.test.js ("skippedFiles … .gitignore"): `dist-examples` without the slash counts, only `.makefile.env` is added under `# kmwc`; written back, nothing is missing. Proven to bite (batch 4). |
| CLI-SYNC-10 | Missing standard scripts are added; an existing script is never rewritten | ✅ | high | commands.test.js:250, 266-267 (check:pages added, dev kept) |
| CLI-SYNC-11 | The standard script set depends on the repo: build (library), check:vars (manifest), analyze (CEM config), e2e scripts plus check:pages (Playwright config), test:unit (vitest config) | ⚠ | medium | config.test.js:112-120 covers build and check:vars. The analyze, e2e and test:unit triggers are not tested directly |
| CLI-SYNC-12 | A pinned script that differs, or a forbidden flag (`--workers`, `--project`), gets a warning and is left as is | ✅ | medium | commands.test.js:269 (dev). doctor.test.js:259-267 uses the same `getScriptsPlan` for the test:e2e flag rules |
| CLI-SYNC-13 | package.json keeps its indentation when scripts are added | ✅ | medium | commands.test.js:268 (4 spaces). helpers.test.js:38-41 (tabs) |
| CLI-SYNC-14 | `--check` writes nothing, lists `✗ would …`, exits 1 on drift and 0 when in sync | ✅ | high | commands.test.js:253-257, 271-273 |
| CLI-SYNC-15 | A package.json without `kmwc` is refused with exit 1 and nothing is written | ✅ | medium | commands.test.js:281-289 |
| CLI-SYNC-16 | `kmwc.sync.skippedFiles` opts a file out (e.g. Makefile) | ✅ | medium | sync.test.js (same test): `kmwc.sync.skippedFiles: ["Makefile"]` → no Makefile in the plan, the rest still there. Proven to bite (batch 4). |
| CLI-SYNC-17 | A CRLF checkout does not count as drift (line endings normalised) | ✅ | medium | sync.test.js ("a CRLF checkout"): every in-sync file of the playground written with CRLF → no drift. Proven to bite (batch 4). |
| CLI-SYNC-18 | The playground is in sync with the current templates | ✅ | medium | sync.test.js:363-368 |
| CLI-SYNC-19 | A published repo gets `.github/workflows/release.yml`: `v*` tag push + `workflow_dispatch` with a `tag` input; body = the version's release notes (a monorepo: the package that ships them), else its CHANGELOG section, else the run fails; npm link; prerelease for `-`; a private repo gets none | ✅ | high | sync.test.js "release workflow: …" (3 tests; the body script runs in bash; 4 mutations caught) |
| CLI-PAGES-1 | `--widths` parsing (default 1440/390/320; refuses non-integers and values under 200) | ✅ | low | cli.test.js:119-121. The default only deepEquals DEFAULT_WIDTHS, so the documented values themselves are not pinned |
| CLI-PAGES-2 | Problem lines: errors, never-defined elements, overflow with the widest offenders, shadow-only rules | ✅ | medium | cli.test.js:122-127, 139 (exact strings) |
| CLI-PAGES-3 | Page errors, console errors, HTTP 4xx/5xx and failed requests are collected in the browser | ✅ | high | devkit.spec.ts "reports each problem on a broken page and exits 1": page error, console error and HTTP 404 lines asserted. Bites (each listener removed fails). `requestfailed` is not provoked |
| CLI-PAGES-4 | favicon and analytics requests are ignored (IGNORED_REQUEST_PATTERN) | 👟 | low | as CLI-PAGES-3 |
| CLI-PAGES-5 | Never-defined custom elements are found in the page; `data-kmwc-undefined` opts out | ✅ | medium | devkit.spec.ts "broken page": `<web-never-defined>` reported, `data-kmwc-undefined` element not. Bites both ways |
| CLI-PAGES-6 | Horizontal overflow is detected, with the deepest offender or a long word; fixed, hidden and scrolling layers are excluded | ⚠ | medium | devkit.spec.ts "broken page": a 2000px div is reported with "widest: div". Bites. The long-word and fixed/hidden-layer exclusions are not fed |
| CLI-PAGES-7 | Page CSS that only matches inside a shadow root is found (rules from `<style>`, examples-local.css and linked sheets) | ✅ | medium | devkit.spec.ts:1132-1141 (`findShadowOnlyRules` exact result). cli.test.js:140-148 (`getPageRules`) |
| CLI-PAGES-8 | `--url` checks an existing server (dev or built site); a clean run prints `✓ 0 problem(s)` and exits 0 | ✅ | medium | devkit.spec.ts:1118-1129, on both the dev and the built project |
| CLI-PAGES-9 | Any problem makes check-pages exit 1 | ✅ | high | devkit.spec.ts "broken page": `✗ 6 problem(s)` and exit 1 (a 404 also logs Chromium's own console error). Bites (exit 0 fails) |
| CLI-PAGES-10 | Without `--url`, the repo's dev server is started on kmwc.ports.dev and closed afterwards | ❌ | medium | not tested |
| CLI-PAGES-11 | A page that fails to load is reported (`load failed`), not crashed on | ❌ | low | not tested |
| CLI-PAGES-12 | No example pages: prints "nothing to check" and exits 0 | ❌ | low | not tested |
| CLI-VARS-1 | Verdict: missing or dead `--base-*`, dead or undocumented `--<prefix>-*`, declared vs consumed modes, inputs, internals, `readBy` | ✅ | high | cli.test.js:20-40. doctor.test.js:328-346 runs the same verdict through doctor |
| CLI-VARS-2 | The `check-vars` command exits 1 on errors and 0 when in sync, with the sections printed | ✅ | high | cli-process.test.js "kmwc check-vars": the spawned command exits 1 with the section printed under --strict, 0 with the warning without. Bites |
| CLI-VARS-3 | `--strict` turns undocumented variables from a warning into an error | ✅ | high | cli-process.test.js "kmwc check-vars": the same manifest exits 0 without --strict and 1 with it. Bites (--strict ignored fails) |
| CLI-VARS-4 | Skips with exit 0 when there is no manifest or cssVariables is false/off | ⚠ | low | doctor.test.js:344-345 (the doctor side) and config.test.js:121 (the config flag). The command message and exit code are not tested |
| CLI-REL-1 | `latest` refuses a pre-release; `rc` refuses a version that is not `-rcN` | ✅ | high | cli.test.js:42-48. commands.test.js:301-313 (exit 1 plus the message) |
| CLI-REL-2 | No `--tag` means latest; an unknown tag fails | ✅ | medium | commands.test.js:314-317 |
| CLI-REL-3 | A version already on npm is refused ("already published") | ✅ | high | cli-process.test.js "check-release": stand-in npm has the version → exit 1 "already published". Bites (lookup skipped fails) |
| CLI-REL-4 | `--offline` skips the npm lookup | ✅ | low | cli-process.test.js "check-release": --offline with an unreachable npm still exits 0. Bites (--offline ignored fails) |
| CLI-REL-5 | A CHANGELOG whose top entry is not this version only warns; a missing CHANGELOG reports `(none)` | ⚠ | low | commands.test.js:308, 316 (stale warning, no warning when it matches). The `(none)` case is not tested |
| CLI-REL-6 | An unreachable npm registry fails the gate; it never reads as "not published" | ✅ | high | cli-process.test.js "check-release": unreachable npm → exit 1, `kmwc: … failed (code ENOTFOUND) … --offline`, never "can be published". Bites |
| CLI-SOC-1 | Card HTML: a component shows `<tag>`, a library its package name, on the registry accent; text is escaped | ✅ | medium | cli.test.js:151-159 |
| CLI-SOC-2 | Card uses the fallback Keenmate navy when there is no accent or theme | ❌ | low | not tested |
| CLI-SOC-3 | `social-image` writes social.png at 1200×630 into the repo root | ❌ | medium | the screenshot path is never run. devkit.spec.ts:109 only checks that the committed social.png is served |
| CLI-SOC-4 | Hint when kmwc.examples.canonicalOrigin is not set | ❌ | low | not tested |
| CLI-README-1 | The catalogue renders every registry entry | ⚠ | medium | config.test.js:101-104 checks only that each id appears somewhere. Package, prefix, port, links, the Devkit ✅ column and the section split are not asserted |
| CLI-README-2 | `readme --check` exits 1 when stale (writes nothing) and 0 when up to date | ✅ | medium | cli-process.test.js ("readme --check"): the committed README → exit 0; a registry with a changed docs link (KMWC_REGISTRY_PATH) → exit 1; README.md byte-identical afterwards. Proven to bite (batch 4). |
| CLI-README-3 | `readme` rewrites only the region between the markers; missing markers throw | ⚠ | low | helpers.test.js:23-25 covers `replaceMarkedBlock`. The command's own write and error paths are not tested |
| CLI-PORTS-1 | Every checked-out registry repo is scanned for ports outside its block: strays, collisions with the owner, nested entries | ✅ | medium | checks.test.js:115-138 (exact `getRegistryPortStrays` result) |
| CLI-PORTS-2 | The `ports` command prints each stray and exits 1, or prints ✓ and exits 0 | ❌ | low | `run()` is not tested |
| CLI-PROV-1 | Registry: unique ids and prefixes; port blocks in sequence with no gaps or overflow; `getPortsForBlock` | ✅ | high | config.test.js:47-73 |
| CLI-PROV-2 | Registry: `getNextPortBlock` throws when a kind's range is full | ❌ | low | not tested |
| CLI-PROV-3 | Registry: each component has its own accent pair, readable under white text | ✅ | medium | config.test.js:82-99 |
| CLI-PROV-4 | npm: E404 returns null ("not on npm"); other failures throw | ✅ | high | cli-process.test.js "check-release": E404 for this version → publishable (exit 0); unreachable → throws. Bites both ways |
| CLI-PROV-5 | Rulebook: found above the component wherever the devkit is installed; the prefix table is parsed | ✅ | medium | config.test.js:31-45. cli.test.js:63-71 |
| CLI-PROV-6 | Peer modules: `getPlaywright` says "not installed" only when it is not installed | ✅ | medium | helpers.test.js:64-73 |

Counts: ✅ 43 · ⚠ 18 · 👟 6 · ❌ 34 (101 rows)

### Top gaps (ranked by risk)

High risk:
1. **CLI-REL-3 / CLI-PROV-4: the "already on npm" gate and E404 → null are never exercised.** Unit test: stub `runNpm`, or point `npm_config_registry` at a tiny local HTTP server that answers 200 for one version and 404 for another. Assert that check-release exits 1 with "already published", and that `fetchNpmViewField` returns null on E404.
2. **CLI-ROUTE-6: exit code 1 from `run()` never reaches the process in a test.** Unit test: spawn `kmwc check-release --tag latest --offline --root <tmp with an -rc version>` and assert `status === 1` (this is what `make publish` depends on).
3. **CLI-VARS-2/3: the check-vars command and `--strict` are untested.** Unit test: write a manifest plus CSS with one undocumented variable to a temp dir, then spawn `check-vars`. Expect exit 0 with a warning; with `--strict`, expect exit 1 and the section text.
4. **CLI-PAGES-9 / 3 / 5 / 6: check-pages has only been seen passing.** e2e: add a playground fixture page (not in the example list, or served via `--url` to a test dir) that has a console error, a 404, an undefined `<x-y>`, and a 600px-wide div. Spawn check-pages and assert exit 1 and each problem line.
5. **CLI-NEW-23: the devkit `file:` link vs `^version` is untested.** Unit test: run `createComponent` with npm stubbed (unpublished version), assert `devDependencies['@keenmate/web-components-devkit']` starts with `file:` and resolves to DEVKIT_ROOT, and assert offline gives `^<version>`.
6. **CLI-NEW-22: the online npm-name check is untested.** Unit test: with npm stubbed to report the name as taken, assert the rejection /already exists on npm/.
7. **CLI-NEW-20: `--register` / `addRegistryEntry` never runs (it writes the real components.json).** Make the registry path injectable, or copy the registry to a temp dir. Assert the entry is inserted after the last component entry with its fields, and that the file round-trips through `renderRegistryJson`.
8. **CLI-NEW-31: the scaffold is never run against the rulebook suites in `npm test`.** Unit test, skipped when there is no rulebook checkout: run `checkComponent` with `shouldRunRulebook: true` on the scaffolded temp repo and assert no `rulebook:*` errors.
9. **CLI-ROUTE-1/2: `--help` and unknown-option safety is only tested for `sync`.** Unit test: loop over every command name, spawn `<cmd> --help` and `<cmd> --bogus`, and assert exit 0/2 with no files created in the temp root. `new --help` matters most.
10. **CLI-NEW-26 / CLI-NEW-27: tool ranges and scaffold placeholders are only checked indirectly.** Unit test: assert that the scaffold's devDependencies equal the devkit's peerDependencies ranges, and grep every scaffolded file for `/\{\{[A-Z_]+\}\}/`, which should find nothing.
11. **CLI-REL-6: an unreachable registry inside check-release is untested.** Spawn check-release with the registry at 127.0.0.1:9 and assert exit 1 with the `--offline` hint, not a pass.

Medium risk:
12. **CLI-NEW-2: `--minimal` could be ignored and the tests would still pass.** Assert that src/web-component.ts in the minimal scaffold has an empty ATTRIBUTE_TABLE and no `change` event, and that the default scaffold has them.
13. **CLI-ROUTE-3: the per-command flag tables are untested.** Spawn `new web-zz --prefix zqx --title T --tagline L --tag web-zz --directory <tmp> --port <free> --minimal --offline` and assert exit 0. This also covers CLI-NEW-7/8/9/15 if you assert package.json kmwc.title, tagline, tag and ports.
14. **CLI-SYNC-9: .gitignore entries are untested.** Unit test: run `getSyncPlan` on a .gitignore holding only `node_modules`. Expect `# kmwc\n<outDir>/\n.makefile.env` to be appended, and a bare `dist-examples` (no trailing slash) to count as present.
15. **CLI-SYNC-16: `sync.skippedFiles` is untested.** Unit test: with `skippedFiles: ['Makefile']`, assert the plan has no Makefile item and a hand-edited Makefile survives sync.
16. **CLI-SYNC-17: CRLF normalisation is untested.** Unit test: write the expected Makefile with `\r\n` line endings and assert the plan item has `isChanged === false`.
17. **CLI-SYNC-3: the Makefile `-include` lines are not asserted.** Add `assert.match(makefileText, /^-include Makefile\.local$/m)` and the same for `.makefile.env`.
18. **CLI-README-2: `readme --check` runs nowhere automatically.** Add a unit test that spawns `readme --check` and asserts exit 0. That catches a hand-edited or stale catalogue, and the unit test is the only CI there is.
19. **CLI-NEW-18: `--adopt` success is never run.** Add a temporary registry entry (once the registry path is injectable), scaffold with `--adopt`, and assert the port and prefix were taken from the entry and the registry is unchanged.
20. **CLI-SOC-3: social-image never writes the PNG in a test.** e2e: spawn `social-image --root <tmp copy>` and assert social.png exists with 1200×630 PNG IHDR dimensions.
21. **CLI-PAGES-10: the dev-server start path is untested.** Spawn check-pages without `--url` on the playground and assert exit 0 and that the port is free afterwards.
22. **CLI-ROUTE-5 / 7: unknown command and thrown error are untested.** Spawn `kmwc nope` and assert exit 2; spawn `kmwc new` with no name and assert exit 1 with a stderr line starting `kmwc: usage:`.


## Doctor

Scope: `src/cli/features/doctor/` (doctor-commands.js, doctor-manager.js, checks/*.js) and the doctor promises in README.md / docs/cli.md.
Tests read: `test/doctor.test.js` (fixture repos end to end via `checkComponent` / `run`), `test/checks.test.js` (pure helpers), `test/cli.test.js` (check-vars verdict, arg parsing), `test/commands.test.js` (scaffold passes doctor), `test/vite.test.js` (composer ↔ doctor highlight rule). `playground/e2e/*.spec.ts` contain no doctor assertions. The "playground doctor is clean" gate (CLAUDE.md) is a manual command, not part of `npm test`. It shows only that checks don't raise false positives.
`node --test test/doctor.test.js test/checks.test.js` → 36/36 pass (2026-12-01).

Legend: ✅ asserted · ⚠ partial · 👟 runs only · ❌ none. "e2e" below means doctor.test.js fixture repos, not Playwright.

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| DOC-FLAGS-1 | `--json` prints `{ id, errorCount, warningCount, results }` | ⚠ | low | doctor.test.js:400-402 asserts `id`, `errorCount`, `warningCount` only. The `results` array (shape, levels, fixHint) is never read. |
| DOC-FLAGS-2 | `--json` exits 1 on errors | ✅ | medium | doctor.test.js:401 `jsonRun.exitCode === 1`. The json exit 0 path is not covered. |
| DOC-FLAGS-3 | Without `--verbose`, pass findings are hidden | ✅ | low | doctor.test.js:397 `doesNotMatch(/✓ \[/)` |
| DOC-FLAGS-4 | `--verbose` lists passes, accepted deviations included, and drops the "(--verbose lists…)" hint | ✅ | low | doctor.test.js:411-412 matches `✓ [rulebook:readme-structure] C-RS-3 accepted deviation` and summary ending `$` with no hint |
| DOC-FLAGS-5 | `--offline` skips the npm newest-devkit lookup | ✅ (indirect) | medium | doctor.test.js:393/396 runs with `offline: true` and asserts `0 warning(s)`. Without the skip, the lookup adds a warning (newer rc published, or registry unreachable) and the assertion fails. |
| DOC-FLAGS-6 | `--no-pack` skips `npm pack` / package-contents | ✅ | low | doctor.test.js "warnings alone exit 0; --no-rulebook and --no-pack…": a leaking package errors without the flag, not with it. Bites |
| DOC-FLAGS-7 | `--no-rulebook` skips the rulebook suites | ✅ | medium | doctor.test.js "warnings alone exit 0; --no-rulebook and --no-pack…": a failing suite errors without the flag, not with it. Bites |
| DOC-FLAGS-8 | Unknown doctor option → exit 2 | ⚠ | low | Shared parser asserted for `sync` (cli.test.js:110-112) and in parseArgs units (cli.test.js:95). The doctor flag list (kmwc.js:33) isn't exercised. |
| DOC-EXIT-1 | Exit 1 when any error | ✅ | high | doctor.test.js:394 `exitCode === 1` with one legacy error |
| DOC-EXIT-2 | Exit 0 when clean | ✅ | high | doctor.test.js:407 `exitCode === 0` (0 errors, 0 warnings, 2 accepted deviations) |
| DOC-EXIT-3 | Warnings alone never fail (exit 0 with ≥1 warning) | ✅ | high | doctor.test.js "warnings alone exit 0…": one analytics warning → `⚠ [analytics]`, `✓ 0 error(s), 1 warning(s)`, exit 0. Bites (failing on warnings fails) |
| DOC-EXIT-4 | The real `kmwc doctor` binary propagates `run()`'s code to the process | ❌ | medium | Process-level exit only tested for `sync` (cli.test.js:105-111). |
| DOC-OUT-1 | Finding line `✗ [check] message` + `\n    → fixHint` | ✅ | low | doctor.test.js:395 regex on icon, name, message and indented hint |
| DOC-OUT-2 | Summary `✗/✓ N error(s), M warning(s)` | ✅ | medium | doctor.test.js:396, :412. Only M=0 is ever asserted, so a broken warning count would go unnoticed (see EXIT-3). |
| DOC-OUT-3 | `ℹ N rulebook failure(s) accepted in VALIDATION-NOTES.md` line when not verbose | ✅ | low | doctor.test.js:409 asserts `ℹ 2 …` |
| DOC-OUT-4 | Header `kmwc doctor — <package> [kind] (root)` | ❌ | low | Never asserted. A non-component kind suffix is also unchecked. |
| DOC-OUT-5 | `⚠` icon for warnings in text output | ❌ | low | No `run()` test with a warning. |
| DOC-MGR-1 | Every step in DOCTOR_STEPS is wired (each area produces its finding) | ✅ | high | Healthy test doctor.test.js:119-121 requires a pass from 12 check names. analytics, library, workspace, scripts and playwright are proven wired by their own error/warning tests. |
| DOC-MGR-2 | Healthy repo → 0 errors, 0 warnings (no false positives), package + rulebook included | ✅ | high | doctor.test.js:114-118 `deepEqual(errors/warnings, [])`. Fresh scaffold (full + minimal): commands.test.js:31-37 exact warning list. |
| DOC-MGR-3 | `kmwc.examples.excludedPages` pages are not checked | ✅ | low | doctor.test.js:221-222 no warning mentions the excluded page |
| DOC-CONFIG-1 | No `kmwc` section → error | ✅ | high | doctor.test.js:149 |
| DOC-CONFIG-2 | `kmwc.title` missing → warning | ✅ | low | doctor.test.js:156 |
| DOC-CONFIG-3 | `kmwc.prefix` missing → warning (not for a library) | ⚠ | low | Component warning: doctor.test.js:157. The library exemption is not tested. |
| DOC-CONFIG-4 | `kmwc.ports.dev` missing → warning | ✅ | low | doctor.test.js:158 |
| DOC-CONFIG-5 | Link previews: missing URL / description / image → one warning listing them | ✅ | low | URL + description: doctor.test.js:155. Image: commands.test.js:33 (exact string). |
| DOC-DEPS-1 | Devkit not a devDependency → error | ✅ | high | doctor.test.js:150 |
| DOC-DEPS-2 | vite not a dependency at all → error | ❌ | medium | Only the out-of-range vite case is asserted (:151). The `hasVite` branch (repo-setup.js:80-81) is never hit. |
| DOC-DEPS-3 | Settled tool (vite/vitest/happy-dom/jsdom/@playwright/test) outside the devkit range → error (C-TE-15) | ✅ | high | doctor.test.js:139, :151. Range semantics: :126-132. |
| DOC-DEPS-4 | …also in each workspace package (label `packages/x:`) | ✅ | medium | doctor.test.js:140-141 (error + pass) |
| DOC-DEPS-5 | `engines.node` ≠ the devkit's → error | ⚠ | medium | The "not set" variant is asserted (:142). The set-but-different variant is not; same branch, different message. |
| DOC-DEPS-6 | Declared devkit older than the newest published → warning | ⚠ | medium | Version picking is unit-tested (checks.test.js:261-270, incl. stable never sent to an rc). The doctor warning itself (repo-setup.js:125-126) never fires in a test, since there is no stubbed dist-tags. |
| DOC-DEPS-9 | Declared core (peer, else dependency) older than the newest published → warning; an rc range is sent to the final | ⚠ | medium | Version picking: checks.test.js `getNewerPublishedVersion` (rc → final, stable never → rc, link, not on npm). Wiring: doctor.test.js asserts core is looked up through its peer range (unreachable registry). The warning text itself isn't asserted (needs a fake registry), as DOC-DEPS-6. |
| DOC-DEPS-7 | npm registry unreachable → warning, not a crash | ✅ | medium | doctor.test.js:173-175 |
| DOC-DEPS-8 | `file:` linked devkit → pass ("a local checkout"), no lookup | ✅ | low | doctor.test.js:180 |
| DOC-VITE-1 | No `vite.config.*` → error | ✅ | high | doctor.test.js:196 |
| DOC-VITE-2 | vite.config not using the preset → error | ✅ | high | doctor.test.js:191 |
| DOC-VITE-3 | Hand-written `lib.name` ≠ `kmwc.library.globalName` → error (UMD global would be renamed) | ✅ | high | doctor.test.js:192. Parser: checks.test.js:79-80. |
| DOC-VITE-4 | Every Vite config name counts (`.mts`) | ✅ | low | doctor.test.js:200-201 |
| DOC-PW-1 | playwright.config not on the preset → warning | ✅ | low | doctor.test.js:193 |
| DOC-LEGACY-1 | A local copy of a devkit-owned file (LEGACY_FILES) → error | ✅ | medium | doctor.test.js:213, :395 |
| DOC-LEGACY-2 | A page still referencing a legacy helper → error | ✅ | medium | doctor.test.js:214 |
| DOC-LEGACY-3 | Non-fragment page repeating head/header boilerplate → warning | ✅ | low | doctor.test.js:215 |
| DOC-SYNC-1 | Generated file (Makefile, Dockerfile…) edited → error | ✅ | high | doctor.test.js:246 |
| DOC-SYNC-2 | Generated file missing → error | ✅ | high | doctor.test.js:252 |
| DOC-SYNC-3 | CLAUDE.md devkit block drifted → warning | ✅ | low | doctor.test.js:247 |
| DOC-SYNC-4 | CLAUDE.md without the devkit block → error | ✅ | medium | doctor.test.js:254 |
| DOC-SYNC-5 | Missing `.gitignore` entries (sync kind `gitignore`) → warning | ❌ | low | The `else addWarning` branch (repo-setup.js:202) is never asserted. |
| DOC-SCRIPTS-1 | Missing standard scripts → warning | ✅ | low | doctor.test.js:257 |
| DOC-SCRIPTS-2 | A standard script that differs → warning with reason + "sync never rewrites" hint | ✅ | low | doctor.test.js:248, :264-267 (exact message + fixHint). `test:e2e` adding a touch project accepted (:264 only one finding). |
| DOC-REG-1 | Repo not in components.json → warning | ✅ | medium | doctor.test.js:301. commands.test.js:34. |
| DOC-REG-2 | kmwc.ports ≠ registry block (dev/image) → error | ✅ | high | doctor.test.js:274 (both ports in one message) |
| DOC-REG-3 | kmwc.prefix ≠ reserved registry prefix → error | ✅ | high | doctor.test.js:275 |
| DOC-REG-4 | `kmwc.theme` overrides registry accent colours → warning | ❌ | low | repo-setup.js:234-235 is never exercised. |
| DOC-REG-5 | Registered component without an `accent` pair → warning | ❌ | low | repo-setup.js:236-237 is never exercised. The fixture registry always has accents. |
| DOC-PORTS-1 | Script `dev`/`preview`/`preview:examples` pins a `--port` ≠ kmwc.ports → error | ⚠ | medium | `dev` asserted (doctor.test.js:293; unit checks.test.js:84). The `preview` / `preview:examples` mismatch is never asserted. |
| DOC-PORTS-2 | Own vite/playwright config / Makefile / make.bat uses a port outside the block → error | ⚠ | medium | Playwright config asserted (doctor.test.js:294). The Makefile / make.bat / vite.config sources of this repo are not. |
| DOC-PORTS-3 | Sibling checkout listening inside this repo's block → error | ✅ | high | doctor.test.js:295. Unit: checks.test.js:104. |
| DOC-PORTS-4 | README / CLAUDE.md / docs/*.md mention a port outside the block → warning | ⚠ | low | README asserted (doctor.test.js:298, checks.test.js:105). CLAUDE.md and an unmarked `docs/*.md` are never shown to be scanned; the only docs file in tests is the marked one. |
| DOC-PORTS-5 | `<!-- kmwc-other-ports: … -->` opts a doc out | ✅ | low | doctor.test.js:279/298 (exact `$`-anchored warning lists only README). checks.test.js:107-108. |
| DOC-PORTS-6 | Port mention patterns (`localhost:N`, `--port N`, `port: N`, `port N`, `PORT ?= N`) | ✅ | low | checks.test.js:87 |
| DOC-LIB-1 | package.json `main`/`module`/`types`/`style`/`exports` target the build doesn't emit → error | ✅ | high | doctor.test.js:307. Units checks.test.js:66-78 (exports nesting, cssFileName, globs, own `.d.ts`). |
| DOC-LIB-2 | No library build (`shouldBuild` false) → library check skipped | ❌ | low | Not tested |
| DOC-WS-1 | npm workspaces without `kmwc.packages` → warning | ✅ | medium | doctor.test.js:477 (exact message) |
| DOC-WS-2 | Workspace package not listed in kmwc.packages → warning | ✅ | medium | doctor.test.js:482 |
| DOC-WS-3 | kmwc.packages path without package.json → error | ✅ | medium | doctor.test.js:481 |
| DOC-WS-4 | Invalid `kmwc.packages` (bad kind, empty) → config throws | ✅ | low | doctor.test.js:484-485 |
| DOC-LOADER-1 | Core draws `__loader`, CSS styles `-loader` → error (renders unstyled) | ✅ | high | doctor.test.js:314. Verdict unit checks.test.js:366. |
| DOC-LOADER-2 | Core draws `-loader`, CSS styles only `__loader` (renamed too early) → error, "keep … until" hint | ✅ | high | doctor.test.js "loader…": CSS with only .dfx__loader on an rc17 core → the error and the "keep .dfx-loader until…" hint. Bites (the other hint fails) |
| DOC-LOADER-3 | Core `-`, CSS styles both → own `__loader` element collides → warning, not error | ✅ | medium | doctor.test.js:316-320 (warning, no error, pass) |
| DOC-LOADER-4 | Library kind → loader not checked | ✅ | low | doctor.test.js:323-324 |
| DOC-LOADER-5 | Monorepo: loader read from the component package's CSS, core found up the tree | ✅ | medium | doctor.test.js:465 |
| DOC-LOADER-6 | Separator parsing (template, concatenation, none) + class token boundaries | ✅ | medium | checks.test.js:345-354 |
| DOC-LOADER-7 | Core not installed / build doesn't reveal separator → silent skip | ❌ | low | Not tested. A crash or a false error would only surface on such repos. |
| DOC-VARS-1 | `--base-*` read in CSS but missing from manifest → error | ✅ | high | doctor.test.js:332 |
| DOC-VARS-2 | `--base-*` in manifest but not read → error (`readBy` exempt) | ✅ | medium | doctor.test.js:333. readBy: cli.test.js:26-33. |
| DOC-VARS-3 | `--<prefix>-*` in manifest but not in CSS → error | ✅ | high | doctor.test.js:334 |
| DOC-VARS-4 | `--<prefix>-*` in CSS but undocumented → warning (internals exempt) | ✅ | medium | doctor.test.js:335. Internals: cli.test.js:31-34. |
| DOC-VARS-5 | `checkMode: "consumed"` counts only `var()` reads | ✅ | low | cli.test.js:37-39 |
| DOC-VARS-6 | Manifest `$schema` missing / not the published URL → warning | ✅ | low | doctor.test.js:336, :340 |
| DOC-VARS-7 | Bad `cssVariables.sources` → error "check-vars can't run" | ✅ | medium | doctor.test.js:343 |
| DOC-VARS-8 | No prefix anywhere → error | ❌ | low | The throw at variable-manifest.js:411 → caught as error is never exercised. |
| DOC-VARS-9 | `cssVariables: false` / no manifest file → silent skip | ⚠ | low | `false` asserted (doctor.test.js:345-346). The missing-manifest skip is not. |
| DOC-ANALYTICS-1 | Published site (canonicalOrigin) without a Plausible id → warning | ✅ | low | doctor.test.js:162. commands.test.js:35. |
| DOC-ANALYTICS-2 | `"analytics": false` → no warning, pass "off on purpose" | ✅ | low | doctor.test.js:164-167 |
| DOC-ANALYTICS-3 | Same Plausible id as a sibling → error | ✅ | medium | doctor.test.js:296 |
| DOC-ANALYTICS-4 | Legacy `plausible-snippet.html` `pa-…` id counts as the site id | ✅ | low | checks.test.js:93/110 (sibling's snippet id detected as shared) |
| DOC-ANALYTICS-5 | Own unique id → pass | 👟 | low | The healthy fixture has a unique id and no errors, but the pass message / checkName `analytics` is not in the asserted pass list (doctor.test.js:119). |
| DOC-PAGECSS-1 | Page rule on a kit-owned selector (`.kbd`, `kbd`, `mark`, `.pill`, `.card`…) → warning | ✅ | low | doctor.test.js:216. checks.test.js:151-162. |
| DOC-PAGECSS-2 | Spelled-out monospace stack → warning (var() stacks pass) | ✅ | low | checks.test.js:221-228 (unit). Doctor wiring is shared with PAGECSS-1. |
| DOC-PAGECSS-3 | Single inline style a kit class covers (`width` → `w-*`, `margin-left:auto` → `.push-end`, `margin-top:1rem` → `.mt-1`) → warning | ✅ | low | checks.test.js:156-161 incl. the w-xs/w-sm advice |
| DOC-PAGECSS-4 | Hard-coded colour in page `<style>` / `style="…"` → warning | ✅ | medium | doctor.test.js:218 (exact count + items). checks.test.js:166-189. |
| DOC-PAGECSS-5 | var() fallbacks, `light-dark()`, `rgb(from var())`, custom properties are not hard-coded | ✅ | medium | checks.test.js:169-175 |
| DOC-PAGECSS-6 | Opt-out: element carrying `data-kmwc-fixed-colors` | ✅ | medium | doctor.test.js:209/218 (count 2, `$`-anchored). checks.test.js:184. |
| DOC-PAGECSS-7 | Opt-out: `<style data-kmwc-fixed-colors>` | ✅ | low | checks.test.js:182/185 |
| DOC-PAGECSS-8 | Opt-out: `/* kmwc-fixed-colors */` before one rule (stylesheet and script CSS) | ✅ | low | checks.test.js:191-192, :199/208 |
| DOC-PAGECSS-9 | Script CSS (template literals, `custom-styles=""`) checked; `${…}` reads as var() | ✅ | low | checks.test.js:195-208 |
| DOC-PAGECSS-10 | Opt-out: `<script data-kmwc-fixed-colors>` | ✅ | low | checks.test.js:204/208 (lime not reported) |
| DOC-PAGECSS-11 | examples-local.css + locally linked stylesheets are scanned; src/, dist/, node_modules, CDN aren't | ⚠ | low | Selection: checks.test.js:231-247. Stylesheet-mode detection: checks.test.js:162, :190. No doctor-level test shows a warning naming `examples-local.css`. |
| DOC-PAGECODE-1 | Hand-copied snippet of a live demo (id / getElementById / attribute twin / shared lines) → warning with lines | ✅ | low | doctor.test.js:236 (exact string). checks.test.js:273-322 all four heuristics + legacy `pre.code-block`. |
| DOC-PAGECODE-2 | Reference snippets / long API listings / `<kmwc-demo>` don't warn | ✅ | medium | checks.test.js:300-305, :320-322. doctor.test.js:230/236. |
| DOC-PAGECODE-3 | Opt-out `data-kmwc-snippet` on container or `<pre>`; commented blocks ignored | ✅ | low | doctor.test.js:231/236. checks.test.js:308-318. |
| DOC-PAGECODE-4 | `.code-block[data-language]` holding markup → "left unhighlighted" warning | ⚠ | low | Detection asserted and tied to the composer (checks.test.js:325-341, vite.test.js:281-292). The doctor warning (page-code.js:137-142) is never produced in a test. |
| DOC-PACK-1 | Dev-only file (CLAUDE.md, .claude/, tests, e2e, example pages, partials…) packed → error | ✅ | high | doctor.test.js:352. Leak rules: checks.test.js:35-44. Monorepo: :453-455. |
| DOC-PACK-2 | Scaffold + playground `files` carry the exclusions | ✅ | medium | checks.test.js:45-47 |
| DOC-PACK-3 | `files` entry that doesn't exist and isn't gitignored → warning | ⚠ | medium | `getMissingFilesEntries` unit (checks.test.js:250-258, incl. no-git → silent). The doctor warning is never produced: fixtures live outside git. |
| DOC-PACK-4 | `npm pack --dry-run` failing → warning "contents not checked" (not pass, not crash) | ❌ | medium | package-contents.js:488-490 is never exercised. |
| DOC-PACK-5 | Private workspace root not packed (pass) | ✅ | medium | doctor.test.js:475-476, :452 |
| DOC-PACK-6 | Clean pack → pass with file count | ✅ | low | doctor.test.js:454 |
| DOC-RB-1 | A suite's `FAIL C-XX-N` → error `[rulebook:<suite>] C-XX-N reason` | ✅ | high | doctor.test.js:364. Parser (ANSI, PASS/SKIP ignored): checks.test.js:27-29. |
| DOC-RB-2 | `## C-XX-N` heading in VALIDATION-NOTES.md → accepted deviation (pass, `isAcceptedDeviation`) | ✅ | high | doctor.test.js:365-366, :407-411 |
| DOC-RB-3 | Prose mention of a check id does NOT accept it; multi-id headings accept each | ✅ | high | doctor.test.js:360/364 (C-RS-2 in prose still errors). checks.test.js:60-63. |
| DOC-RB-4 | A suite that didn't run (exit 2, 127, 1 w/o FAIL) → warning, never a pass | ✅ | high | doctor.test.js:369-375 for all three |
| DOC-RB-5 | Rulebook not found → one warning, suites skipped | ✅ | medium | doctor.test.js:380-382 |
| DOC-RB-6 | bash cannot be spawned → warning "cannot run bash", rest skipped | ❌ | medium | rulebook-suites.js:298-300 is never exercised. |
| DOC-RB-7 | `kmwc.rulebook.skippedChecks` suites not run | ✅ | low | doctor.test.js:377-378 (a FAIL would otherwise error) |
| DOC-RB-8 | Library runs only its suites; pass "component-only suites not run" | ✅ | medium | doctor.test.js:384-385. Suite list: checks.test.js:55-57. |
| DOC-RB-9 | Monorepo: package suites per package (`@path`), repo-wide suites once at root | ✅ | medium | doctor.test.js:458-462 |
| DOC-RB-10 | Package-level VALIDATION-NOTES.md (in a workspace package) accepts its failures | ❌ | medium | getSuiteRuns merges root + package notes (rulebook-suites.js:272). Only root notes are tested. |
| DOC-RB-11 | `kmwc.prefix` passed to prefixed suites as the 3rd arg | ✅ | high | doctor.test.js "a prefixed suite gets kmwc.prefix…": stand-in suites echo $2 → `[dfx]` for naming-conventions, `[]` for readme-structure. Bites both ways |
| DOC-RB-12 | Git for Windows' bash chosen over WSL's; `KMWC_BASH` wins | ✅ | medium | doctor.test.js:489-499 |
| DOC-RB-13 | A suite with no script in the rulebook is skipped silently | 👟 | low | Stand-in rulebook has 2 of 14 scripts. Healthy test asserts no warnings, so a crash or warning would show, but there is no explicit assertion. |
| DOC-RB-14 | Real BlissFramework suites pass on the scaffold / playground | 👟 | medium | commands.test.js runs doctor with `shouldRunRulebook:false`. The playground doctor is a manual gate (CLAUDE.md), not in `npm test`. |

### Top gaps

Ranked by risk, then by how cheaply a test would close the gap.

1. **DOC-EXIT-3 (❌ high): warnings alone exit 0.** Run `run()` on a fixture with only `kmwc.title: ''` and assert `exitCode === 0` and `✓ 0 error(s), 1 warning(s)`. This also covers DOC-OUT-2's warning count and DOC-OUT-5's `⚠` icon.
2. **DOC-RB-11 (❌ high): prefix reaches the suites.** Make the stand-in script echo `FAIL C-X-1 — prefix=$2` and assert that prefixed suites report `prefix=dfx`.
3. **DOC-LOADER-2 (⚠ high): early rename.** Fixture with core `-loader` and CSS only `.dfx__loader`: assert the `[core-loader]` error and the "keep .dfx-loader until…" fix hint.
4. **DOC-FLAGS-7 (❌ medium): `--no-rulebook`.** Fixture whose stand-in suite FAILs: `run({ 'no-rulebook': true })` → exit 0 and no `[rulebook` line.
5. **DOC-DEPS-6 (⚠ medium): devkit behind npm.** Inject or stub `fetchNpmDistTags` (or point `npm_config_registry` at a tiny local server) and assert `… — 1.0.0-rcNN is published`.
6. **DOC-PACK-4 (❌ medium): `npm pack` failure.** A fixture with an invalid package.json `files` / a broken prepack script, or a stubbed provider: assert the "npm pack --dry-run failed" warning and that there's no pass.
7. **DOC-PACK-3 (⚠ medium): missing `files` entry.** `git init` the fixture (as checks.test.js does), list `release-notes/9.9.9.md`, and assert the `[package-contents] … doesn't exist` warning.
8. **DOC-RB-6 (❌ medium): no bash.** Set `KMWC_BASH` to a non-existent path and assert one `cannot run bash (ENOENT)` warning.
9. **DOC-RB-10 (❌ medium): package-level VALIDATION-NOTES.** In the monorepo fixture, put `## C-NC-8` in `packages/web-doctor-fixture/VALIDATION-NOTES.md` and assert accepted (pass) instead of error.
10. **DOC-DEPS-2 (❌ medium): vite missing.** Fixture with no vite in devDependencies → assert `[dependencies] vite is not a dependency`.
11. **DOC-EXIT-4 (❌ medium): binary exit code.** `spawnSync(kmwc.js, ['doctor', '--root', fixture, '--no-pack', '--offline'])` on a legacy-file fixture → `status === 1`.
12. **DOC-PORTS-1 / -2 (⚠ medium): other port sources.** Add `preview: 'vite preview --port 9999'` and a Makefile `PORT ?= 9999` to the ports fixture and assert both errors.
13. **DOC-FLAGS-6 (👟 low): `--no-pack`.** Give the fixture a leaking `files` and assert that `run({'no-pack': true})` has no `[package-contents]` error.
14. **DOC-PAGECODE-4 (⚠ low): unhighlighted block warning.** Add a page with `<div class="code-block" data-language="js"><pre><span>x</span></pre></div>` and assert the warning text.
15. **DOC-PAGECSS-11 (⚠ low): stylesheet findings.** Write `examples-local.css` with `.card {}` and `color: #fff` and assert both warnings name `examples-local.css`.
16. **DOC-REG-4 / -5 (❌ low): colours.** Fixture `kmwc.theme.accentColor` → override warning. A registry entry without `accent` → missing-colours warning.
17. **DOC-SYNC-5 (❌ low): gitignore drift.** Remove the `.gitignore` lines sync adds and assert the `[sync] .gitignore …` warning.
18. **DOC-LOADER-7, DOC-VARS-8, DOC-VARS-9, DOC-LIB-2, DOC-CONFIG-3 (❌/⚠ low): skip paths.** One fixture each, asserting no finding and no throw: no core installed, no prefix (expect the error), no manifest, `library.shouldBuild` false, library without prefix.
19. **DOC-FLAGS-1 / DOC-OUT-4 (⚠/❌ low): output details.** Assert that `--json` `results[0]` has `level`/`checkName`/`message`/`fixHint`, and that the header line includes `[library]` for a library.
20. **DOC-ANALYTICS-5, DOC-RB-13, DOC-RB-14 (👟): pass-path only.** Add `analytics` to the healthy pass list. Consider a CI job that runs the playground doctor against a real rulebook checkout.


## Build and config

Scope: `src/index.js`, `src/managers/config-manager.js`, `src/mappers/config-mappers.js`, `src/providers/registry-provider.js`,
`src/constants.js` port ranges, `components.json` invariants, `src/vite/*` (preset, examples plugin, page composer, chapter index,
highlighter), `templates/*.tmpl`, `templates/examples-layout.html`, plus what README.md / docs/usage.md / docs/examples.md promise about them.

Tests read: `test/config.test.js`, `test/build.test.js`, `test/vite.test.js`, `test/sync.test.js`, the relevant bits of
`test/checks.test.js` / `test/doctor.test.js` / `test/commands.test.js`, and `playground/e2e/{examples,devkit,smoke}.spec.ts`.
Note on e2e: `playground/playwright.config.ts` runs `examples.spec.ts` and `devkit.spec.ts` against BOTH the dev server
(`chromium`) and the built site (`built` = `vite build --mode examples` + `vite preview` on dev+1). `smoke.spec.ts` is dev only.
The playground's own `vitest` suite is NOT part of `npm test` or `npm run test:e2e`.

Legend: ✅ asserted · ⚠ partial · 👟 runs only · ❌ none. Risk = what breaks if the feature regresses silently.

### Config (`package.json#kmwc` → resolved config)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| CFG-1 | `id` = unscoped package name when `kmwc.id` is absent | ✅ | high | test/config.test.js:18 `config.id === 'web-sample'` from `@keenmate/web-sample` |
| CFG-2 | `kmwc.id` overrides the derived id (and so the registry lookup, storage prefix, image name …) | ❌ | medium | no test sets `kmwc.id` |
| CFG-3 | `title` defaults to the title-cased id; `tagline` defaults to `package.json#description` | ✅ | medium | config.test.js:19-20 |
| CFG-4 | `tag` defaults to id, `prefix` to '', `version` to `0.1.0`, `packageName` to `name` | ❌ | low | none of these defaults asserted (playground sets tag/prefix explicitly) |
| CFG-5 | `author` (string, `{name}` object, default "Keenmate s.r.o.") and `license` (default MIT) | ✅ | medium | config.test.js "build defines carry the package values…": `{name}` author, licence, and the Keenmate / MIT defaults. Bites (licence default lost fails) |
| CFG-6 | `repository` normalised from string or `{url}`, `git+` prefix and `.git` suffix stripped | ✅ | medium | config.test.js "build defines…": `git+…​.git` and a plain string both map to the https URL. Bites (.git kept fails) |
| CFG-7 | `library` defaults: entry `src/index.ts`, globalName PascalCase, fileName id, formats es+umd, cssFileName `style`, types on | ✅ | high | config.test.js:21-24 (globalName, fileName, cssFileName, shouldEmitTypes); formats/entry via build.test.js:173-175 (emitted files == es+umd+style.css+index.d.ts) |
| CFG-8 | `library: false` → `shouldBuild: false`, entry kept for pages, no `build` script | ✅ | high | config.test.js:115-119 |
| CFG-9 | `library.shouldEmitSourcemap` / `external` / `typesPluginConfig` / custom `formats` pass through | ❌ | medium | only defaults are ever exercised |
| CFG-10 | `ports.image` defaults to dev+10; `ports.preview` = dev+1; `ports.image` override; dev default 5173 | ⚠ | medium | image default asserted config.test.js:25; preview only indirectly (playwright.config.ts `built` baseURL = dev+1); `ports.image` override and 5173 default never asserted |
| CFG-11 | Theme accent pair comes from the registry; `kmwc.theme.accentColor/EndColor` override it | ⚠ | medium | registry value asserted vite.test.js:223 and devkit.spec.ts:952 (rgb(120,113,108)); the override path (documented in usage.md) never tested |
| CFG-12 | `kind`: `kmwc.kind` > registry entry kind > `component` | ⚠ | medium | `kmwc.kind` asserted checks.test.js:54; `getRegistryKind` asserted checks.test.js:51-53; the config picking the registry kind when `kmwc.kind` is absent is not asserted on `config.kind` |
| CFG-13 | `examples.outDir` defaults to `dist-examples` | ✅ | medium | vite.test.js:589 (examples build config `outDir`) |
| CFG-14 | `examples.socialImage` auto-set to `social.png` when the file is in the repo root | ✅ | low | devkit.spec.ts:110 og:image = …/social.png (playground sets no socialImage, has social.png); absent case via commands.test.js:35 doctor "no image" warning |
| CFG-15 | `examples.storagePrefix` defaults to id | ✅ | medium | config.test.js:26; devkit.spec.ts:321 localStorage key `web-playground:examples:controls:basic` |
| CFG-16 | `examples.isSpotlightEnabled` default true; `false` turns the spotlight off | ✅ | medium | vite.test.js "the chapter module warns…; the spotlight off → an empty index". The kit side (no trigger) is not asserted |
| CFG-17 | `analytics.plausibleHostUrl` defaults to stats.keenmate.services; custom host | ⚠ | low | default asserted vite.test.js:252; custom host never set |
| CFG-18 | `image` defaults: name, container, runner podman, node 24-alpine, install command, packageJsonPaths | ⚠ | medium | name asserted config.test.js:27; packageJsonPaths → COPY lines sync.test.js:29; container/runner/nodeImage/installCommand only via the playground snapshot (sync.test.js:44) |
| CFG-19 | `cssVariables` defaults (`declared`), `false` and `checkMode: 'off'` disable the check | ✅ | medium | config.test.js:28, 111, 118, 121 (manifest/sources defaults not asserted — check-vars area) |
| CFG-20 | `rulebook.path`: nearest BlissFramework above the repo, relative override, `KMWC_RULEBOOK_PATH` wins | ✅ | medium | config.test.js:38-42; env override indirectly doctor.test.js:390-411 (stand-in suites' output asserted) |
| CFG-21 | `rulebook.skippedChecks`, `sync.skippedFiles` | ⚠ | low | skippedChecks doctor.test.js:377; `sync.skippedFiles` never set in a test |
| CFG-22 | `packages`: mapped to `{path, root, kind}`; bad kind / empty array throw; default one package of repo kind | ✅ | medium | doctor.test.js:484-486 |
| CFG-23 | `getKmwcConfig(root)` reads the repo's own package.json | ✅ | high | build.test.js:171 (real playground); vite.test.js:249 (temp package.json read by the plugin) |
| CFG-24 | `generateBuildDefines`: `__VERSION__`, `__PACKAGE_NAME__`, `__AUTHOR__`, `__LICENSE__`, `__REPOSITORY__`, `__HOMEPAGE__` as JSON literals (usage.md promise) | ✅ | high | config.test.js "build defines…": all six defines deep-equal, through the root entry. Bites (a wrong value fails) |
| CFG-25 | Root entry `@keenmate/web-components-devkit` exports `getKmwcConfig` + `generateBuildDefines` (scaffold vitest.config imports them) | ✅ | medium | config.test.js "build defines…" imports getKmwcConfig and generateBuildDefines from src/index.js |

### Registry (`components.json`, `registry-provider.js`, port ranges)

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| REG-1 | Registry ids are unique | ✅ | high | config.test.js:51 |
| REG-2 | CSS prefixes are unique | ✅ | high | config.test.js:53-54 |
| REG-3 | Port blocks numbered by 100 per kind range, registry order, no gaps, no overflow (README "Ports") | ✅ | high | config.test.js:57-65 per-entry `port === expectedBlock`, `<= lastBlock` |
| REG-4 | No retired `ports` / `status` fields in entries | ✅ | low | config.test.js:63 |
| REG-5 | `getPortsForBlock`: dev = block, preview +1, image +10 | ✅ | high | config.test.js:68-69 |
| REG-6 | `getNextPortBlock` gives the next component block | ✅ | medium | config.test.js:67 |
| REG-7 | `getNextPortBlock` for library/showcase/docs/test kinds, and "range is full" error | ❌ | low | only the component kind is checked; overflow throw never triggered |
| REG-8 | `getPortRange` throws for an unknown kind; ranges don't overlap | ❌ | low | not asserted (ranges are static constants) |
| REG-9 | Accent pairs: `["#rrggbb","#rrggbb"]`, white text ≥3:1 on both, no shared start colour, every component has one | ✅ | medium | config.test.js:82-97 |
| REG-10 | `getRegistryAccent` returns an entry's pair | ✅ | low | config.test.js:98 |
| REG-11 | `for` references an existing id | ✅ | low | config.test.js:71 |
| REG-12 | `renderRegistryJson` round-trips components.json byte for byte; accent pair stays on one line | ✅ | medium | config.test.js:75-80 |
| REG-13 | `addRegistryEntry` (kmwc new --register) inserts after the last entry of the same kind and saves | ❌ | medium | never called in a test (commands.test new runs don't pass `--register`); a wrong position would only be caught later by REG-3 |
| REG-14 | `getRegistryKind` falls back to `component` for unregistered ids | ✅ | medium | checks.test.js:51-53 |
| REG-15 | `getSiblingEntryRoot` / `getRegistryEntryRoot` (`../<id>` default, `.` entries and self → null) | ⚠ | low | exercised through checks.test.js:97-104 (sibling port collisions found, `.` entry ignored); the `../<id>` fallback without `path` is not asserted |
| REG-16 | README catalogue (between `kmwc:catalogue` markers) lists every registry entry with prefix/port/links | ⚠ | low | config.test.js:101-104 asserts only that each id appears; ports/prefix columns and `readme:check` drift are not in `npm test` |

### Vite preset and examples plugin (`src/vite/index.js`)

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| VITE-1 | `vite` dev server on 127.0.0.1:`kmwc.ports.dev` (usage.md table) | ✅ | high | indirect: playground/playwright.config.ts webServer waits for `http://127.0.0.1:<ports.dev>`; every dev-project spec would fail otherwise. No unit asserts `server.port/host` |
| VITE-2 | `strictPort: true` on dev and preview ("never hops ports") | ❌ | medium | no test occupies the port; `reuseExistingServer` locally would even mask a hop |
| VITE-3 | `vite preview --mode examples` serves the built site on ports.dev+1 | ✅ | high | indirect: `built` project baseURL dev+1 (playwright.config.ts) |
| VITE-4 | Dev watcher ignores `test-results*/`, `playwright-report*/`, `blob-report*/` and the build outputs (`dist-examples`, `dist`) — a held file there crashed it with EBUSY on Windows | ✅ | medium | vite.test.js "plugins are added… overrides…": each glob in `server.watch.ignored`. Bites (2 mutations). The build outputs were added 2026-12-01 after the dev server crashed mid-run on a held social.png |
| VITE-5 | `server.fs.allow` includes the devkit root, so a linked devkit's kit files are served in dev | ✅ | high | indirect: devkit.spec.ts:47 no-FOUC test on the dev project needs `/@fs/…/style.css` |
| VITE-6 | `define` wired to `generateBuildDefines(config)` | ✅ | high | vite.test.js "plugins are added… overrides…": the preset's `define.__VERSION__` equals the playground version |
| VITE-7 | Examples build uses `base: './'` (site works from a sub-path / file preview) | ✅ | medium | vite.test.js "plugins are added…": examples build `base: './'`, dev none. Bites |
| VITE-8 | Examples build: every root `*.html` is an entry (usage.md) | ✅ | high | examples.spec.ts:10-23 on the `built` project: hub links all 7 pages and each renders without console errors |
| VITE-9 | `examples.excludedPages` and `plausible-snippet.html` are not built as pages | ❌ | low | `getExamplePages` filtering never asserted (doctor.test.js:221 only checks doctor skips it) |
| VITE-10 | Examples build output to `outDir` with `emptyOutDir` | ⚠ | low | outDir asserted vite.test.js:589; emptyOutDir (stale pages removed) not |
| VITE-11 | Library build emits exactly `dist/<fileName>.js`, `.umd.js`, `style.css`, `index.d.ts`; package.json points only at them | ✅ | high | build.test.js:166-177 real `vite build` of the playground |
| VITE-12 | UMD assigns `library.globalName` | ✅ | high | build.test.js:180-181 |
| VITE-13 | Every runtime export declared in index.d.ts exists in the ES bundle | ✅ | high | build.test.js:184-187 |
| VITE-14 | `style.css` contains the component's prefixed rules | ✅ | high | build.test.js:190 |
| VITE-15 | `library: false` → plain `vite build` refuses; examples build still configures | ✅ | high | vite.test.js:584-590 |
| VITE-16 | Library build honours `shouldEmitTypes: false`, `typesPluginConfig`, `shouldEmitSourcemap`, `external`, custom `formats` | ❌ | medium | build.test only runs defaults (and filters `.map` files out) |
| VITE-17 | `defineComponentConfig({ plugins, overrides, getOverridesCallback })` deep-merges last (usage.md example) | ✅ | high | vite.test.js "plugins are added after the examples plugin; overrides and getOverridesCallback deep-merge last". Bites (each of the three dropped fails) |
| VITE-18 | `defineComponentConfig({ library: {...} })` object override merged over `kmwc.library` | ⚠ | low | only the `library: false` form tested (vite.test.js:586) |
| VITE-19 | `createExamplesPlugin()` usable on its own (monorepos, showcases) | ✅ | medium | every plugin test in vite.test.js:209-286 builds it standalone |
| VITE-20 | Theme bootstrap script is the first thing in `<head>` (no theme flash) | ✅ | high | vite.test.js:220 |
| VITE-21 | `window.__KMWC__` page config: id, title, tagline, version, packageName, mode, canonicalOrigin, storagePrefix, repository, homepage, devkit version | ✅ | high | vite.test.js "window.__KMWC__ carries the page config…": every field, and a `</script>` title stays inside the JSON. Bites (escaping off, a field dropped) |
| VITE-22 | Accent colours from config injected as `:root{--kmwc-accent-color…}` | ✅ | medium | vite.test.js:223; devkit.spec.ts:951-953 (dev and built) |
| VITE-23 | Kit stylesheet is render-blocking: `<link>` in dev, CSS import extracted to `<head>` in build (no FOUC) | ✅ | high | vite.test.js:226-232; devkit.spec.ts:47-56 with JS off on both projects |
| VITE-24 | Kit module script injected once, right before `</body>` | ✅ | high | vite.test.js:222, 275 |
| VITE-25 | Only root pages get the kit; `test/` fixtures and `<html data-kmwc="off">` untouched (examples.md) | ✅ | high | vite.test.js:234-236 |
| VITE-26 | Injection targets the real `<head>` / last `</body>`, never the same text in a script, tooltip or comment; no `<head>` → prepended | ✅ | high | vite.test.js:258-294 |
| VITE-27 | Plausible snippet only in builds, only with `plausibleSiteId`, first in `<head>` (examples.md) | ✅ | medium | vite.test.js:239-256 |
| VITE-28 | Plausible custom host URL (trailing slash stripped); `shouldInjectAnalytics` plugin option | ❌ | low | never set |
| VITE-29 | Build stamp: `buildTimestamp` `YYYY-MM-DDTHH:MMZ` in builds, null in dev; version badge shows "(built …)" | ✅ | medium | vite.test.js:244; devkit.spec.ts built-only test "version badge carries the build stamp" |
| VITE-30 | `BUILD_TIME` env overrides the stamp (Dockerfile promise) | ❌ | low | never set in a test |
| VITE-31 | `virtual:kmwc-examples` resolves to the kit (kit mounts on every page) | ✅ | high | devkit.spec.ts:29-45 copy-links + chapter nav present, dev and built |
| VITE-32 | `virtual:kmwc-chapters`: site-wide chapter index (all pages, includes resolved) feeds the spotlight | ✅ | high | vite.test.js:565-571 (playground index, all 7 page titles, index.html excluded); devkit.spec.ts:175-240 cross-page search and jump, dev and built |
| VITE-33 | `isSpotlightEnabled: false` → empty chapter module, no spotlight (examples.md) | ✅ | medium | vite.test.js "the chapter module warns…": isSpotlightEnabled false → `export default [];`, no warning. Bites |
| VITE-34 | A page that fails to compose is left out of the chapter index, the rest still indexes | ✅ | medium | vite.test.js:573-581 (`generateChapterIndex` failedPages) |
| VITE-35 | The plugin WARNS about every page left out of the chapter search (`this.warn`) | ✅ | high | vite.test.js "the chapter module warns about a page it leaves out…": the plugin's load() with a page whose partial is missing → one warning naming it. Bites |
| VITE-36 | HMR: a partial change full-reloads; any `.html` change invalidates the chapter index; `test/` excluded (examples.md "a change reloads the dev server page") | ❌ | low | `handleHotUpdate` never exercised |
| VITE-37 | Examples build copies `social.png` next to the pages | ✅ | medium | devkit.spec.ts:112-114 on the `built` project: `/social.png` 200 `image/png` (vite preview serves outDir only) |
| VITE-38 | Examples build copies `examples.staticPaths` verbatim; a missing path is warned and skipped (usage.md) | ✅ | high | vite.test.js "an examples build copies staticPaths and social.png…": folder + single file + social.png copied, a missing entry warns, a library build copies nothing. Bites (4 mutations) |
| VITE-39 | `socialImage` given as a URL is not copied; nothing copied outside `--mode examples` | ❌ | low | not asserted |

### Page composer (`page-composer.js`, `chapter-index.js`, `code-highlighter.js`)

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| PAGE-1 | `<kmwc-include>`: attributes kebab→camel as `{{params}}`, `{{content}}`, nesting, unknown placeholders kept | ✅ | high | vite.test.js:301-308; devkit.spec.ts "includes: parameters, inner content…" (dev + built) |
| PAGE-2 | Includes inside HTML comments are not expanded | ✅ | medium | vite.test.js:309 |
| PAGE-3 | Include cycle and missing `src` are errors | ✅ | medium | vite.test.js:310-311 |
| PAGE-4 | Missing partial file → error naming the file | ✅ | medium | vite.test.js:581 via chapter index (`partials/missing.html … file not found`) |
| PAGE-5 | Include depth limit (10) | ❌ | low | never triggered |
| PAGE-6 | `<kmwc-demo>`: live markup + escaped, dedented HTML code; `data-kmwc-show` script runs and is shown, marker stripped | ✅ | high | vite.test.js:314-327; devkit.spec.ts "demos: live markup, generated code blocks, shown script runs, copy works" |
| PAGE-7 | Comment inside a demo kept; commented-out demo ignored; unclosed / nested demo throws naming the page | ✅ | high | vite.test.js:329-347 |
| PAGE-8 | Demo attributes `preview-class`, `markup-hidden`, `code-hidden` (examples.md) | ❌ | medium | no test or playground page uses them |
| PAGE-9 | Hand-written `.code-block[data-language]` highlighted only when plain text; unknown language fails naming the page; doctor shares the rule | ✅ | medium | vite.test.js:381-403, 472-484; devkit.spec.ts "code highlighting" |
| PAGE-10 | Shiki highlighting: kit `--kmwc-code-*` tokens, no colour literals, aliases (js/ts/sh/svelte…), unknown language throws | ✅ | medium | vite.test.js:349-359 |
| PAGE-11 | Highlighting never changes the code text (Copy copies the same text) | ✅ | high | vite.test.js:361-379 over every playground page |
| PAGE-12 | Fragment detection: only a doctype/`<html>` at the START makes a full document | ✅ | high | vite.test.js:464-469 |
| PAGE-13 | Fragment layout: `<title>` "Title — Site", h1, subtitle, back link to index.html, body class, entry script in `<head>` | ✅ | high | vite.test.js:405-415; devkit.spec.ts "fragment pages get the shared layout" (dev + built); examples.spec component renders = entry loaded |
| PAGE-14 | `kmwc:title` required for page layout; unknown `kmwc:layout` throws | ⚠ | low | missing title asserted vite.test.js:456; unknown layout never tested |
| PAGE-15 | Bare layout: no header/container; `kmwc:entry none` skips the entry; bare `<title>` has no site suffix | ⚠ | low | vite.test.js:454-455 (no header, no entry); bare title not asserted |
| PAGE-16 | Default entry `/<library.entry>` normalised (`./src/x.ts` → `/src/x.ts`); custom `kmwc:entry` path | ⚠ | medium | only default `src/index.ts` asserted (vite.test.js:412); normalisation and a custom path never tested |
| PAGE-17 | `<link>`/`<style>` anywhere in a fragment move to `<head>`; not from scripts or attribute text | ✅ | medium | vite.test.js:417-452; devkit.spec.ts "fragment pages…" `body link` count 0 |
| PAGE-18 | `kmwc:*` meta tags are consumed (not in output); meta inside comments left | ⚠ | low | removal asserted vite.test.js:415; comment case not |
| PAGE-19 | Link-preview tags: description, og:type/site_name/title/description/url/image, twitter card, canonical; plain-text values, entities decoded once | ✅ | high | vite.test.js:486-511; devkit.spec.ts:102-117 (dev + built) |
| PAGE-20 | Description chain `kmwc:description` > subtitle > `kmwc.tagline` (examples.md) | ✅ | medium | vite.test.js:503-510 |
| PAGE-21 | Index page canonical/og:url is the origin + `/` | ✅ | low | vite.test.js:511; devkit.spec.ts:116-117 |
| PAGE-22 | No canonicalOrigin → no URL/image tags, `summary` card; absolute image URL kept | ✅ | medium | vite.test.js:513-519 |
| PAGE-23 | Full documents get the tags and nothing else changes; an own `og:title` wins (examples.md) | ✅ | medium | vite.test.js:458-463 |
| PAGE-24 | A full document with its own `<meta name="description">` gets no second description | ❌ | low | `shouldSkipDescription` never exercised |
| PAGE-25 | Site title HTML-escaped in `<title>` | ❌ | low | not asserted |
| PAGE-26 | Every scaffold page (`templates/new`, `new-minimal`) composes to a document with no kmwc tag left | ✅ | high | vite.test.js:522-535 |
| PAGE-27 | Chapter extraction: code anchors (`#th07`), slugs, `-2` duplicates, comments/scripts skipped, badges stripped, page title from h1/title | ✅ | medium | vite.test.js:537-563 |

### Templates (`templates/*.tmpl`, `templates/examples-layout.html`)

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| TPL-1 | Every `.tmpl` renders with no unresolved `{{PLACEHOLDER}}` and carries the GENERATED header | ✅ | high | sync.test.js:12-18 |
| TPL-2 | Makefile recipes use tabs; `DEV_PORT` from config; publish / publish-rc gated by `kmwc check-release` | ✅ | high | sync.test.js:19-24 |
| TPL-3 | Makefile `PREVIEW_PORT`, `IMAGE_PORT`, `IMAGE_NAME`, `CONTAINER_NAME`, `RUNNER` values | ⚠ | medium | only through the snapshot "playground is in sync" (sync.test.js:44): the rendered text equals the playground's committed copy, which `kmwc sync` regenerates; no value asserted |
| TPL-4 | Dockerfile: COPY of every packageJsonPath, `build:examples`, BUILD_TIME arg, serves `OUT_DIR` via nginx | ⚠ | medium | COPY lines asserted sync.test.js:29; the rest snapshot only; no test builds the image |
| TPL-5 | nginx.conf: scanner UAs / probe paths → 444, `/assets/` immutable cache, pages `no-cache` | ❌ | medium | snapshot only, never validated (`nginx -t`) or served |
| TPL-6 | .dockerignore excludes node_modules, dist, OUT_DIR, test output | ⚠ | low | snapshot only |
| TPL-7 | Playground's generated files are in sync with the templates | ✅ | medium | sync.test.js:44-49 |
| TPL-8 | examples-layout.html rendered: doctype, `<title>`, social meta, entry script, moved head elements, body attrs/content | ✅ | high | vite.test.js:405-415, 531 (`^<!DOCTYPE html>`), plus PAGE-13 e2e |
| TPL-9 | examples-layout.html `lang="en"`, charset, responsive viewport meta | ❌ | low | not asserted (phone e2e uses viewport size, not the meta) |

### Counts

116 rows (CFG 25, REG 16, VITE 39, PAGE 27, TPL 9): ✅ 67 · ⚠ 19 · 👟 2 · ❌ 28 (some ✅ rows rest on indirect e2e evidence, noted in the row: VITE-1, VITE-3, VITE-5).

### Top gaps (ranked by risk)

1. **VITE-38 staticPaths copy (high).** Test idea: unit test calling `closeBundle` on a plugin with a temp repo (`staticPaths: ['examples-data', 'missing']`, `command: 'build', mode: 'examples'`) and asserting the files land in outDir and a warning names `missing`. Or give the playground an `examples-data/*.json` that a page fetches, so the `built` project fails on a 404.
2. **VITE-35 chapter-index warning (high).** Test idea: call `plugin.load('\0virtual:kmwc-chapters')` with `this.warn` stubbed on a temp repo with one broken page; assert one warning naming the page, and that the module exports the other pages' chapters.
3. **VITE-17 overrides / getOverridesCallback / plugins (high).** Test idea: `defineComponentConfig({ root: PLAYGROUND_ROOT, plugins: [p], overrides: { optimizeDeps: { entries: ['x'] } }, getOverridesCallback: (env, c) => ({ define: { __X__: '1' } }) })({command:'serve',mode:'development'})`; assert p is in `plugins` after the kit plugin, the override is present, and the callback received `env` and the config.
4. **CFG-24 / VITE-6 build defines (high).** Test idea: `assert.deepEqual(generateBuildDefines(config), {__VERSION__: '"1.2.3"', …})` for a package with author object + `git+…​.git` repository (this also covers CFG-5/6), and assert `defineComponentConfig()` returns `define` equal to it. Optionally grep the built playground bundle for `"0.1.0"`.
5. **VITE-21 page config fields (high).** Test idea: parse the injected `window.__KMWC__={…}` JSON in vite.test and `deepEqual` the full object (dev and build); add a tagline containing `</script>` to prove the `<` escaping.
6. **VITE-7 relative base (medium).** Test idea: assert `examplesConfig.base === './'` for build+examples, and in the built site that `dist-examples/index.html` asset URLs start with `./`.
7. **VITE-16 library options (medium).** Test idea: unit call `defineComponentConfig` with `library: { shouldEmitSourcemap: true, external: ['x'], formats: ['es'], shouldEmitTypes: false }` and assert `build.sourcemap`, `rollupOptions.external`, `lib.formats`, and that no `vite:dts` plugin is in the list.
8. **VITE-33 / CFG-16 spotlight off (medium).** Test idea: plugin `load()` returns `export default [];` for `isSpotlightEnabled: false`; kit test that the trigger is not mounted when `getPageConfig().isSpotlightEnabled === false`.
9. **PAGE-8 demo attributes (medium).** Test idea: `renderDemos` with `preview-class="x"`, `markup-hidden` (only the js block), `code-hidden` (no code block); assert classes and block counts.
10. **CFG-11 theme override, CFG-2 kmwc.id (medium).** Test idea: `mapKmwcConfig` with a registry entry plus `kmwc.theme.accentColor` → override wins and end colour falls back; `kmwc.id: 'web-x'` drives registryEntry lookup, storagePrefix, image name.
11. **REG-13 addRegistryEntry (medium).** Test idea: refactor to accept a registry + writer (or a temp REGISTRY_PATH) and assert a new library lands after the last library entry, with `renderRegistryJson` formatting.
12. **VITE-4 watch ignore, VITE-2 strictPort (medium).** Test idea: assert `server.watch.ignored` contains the three globs and `strictPort === true` on `server` and `preview` in the resolved preset config.
13. **TPL-4/5 Docker image and nginx (medium).** Test idea: an opt-in CI job that runs `make image-build` on the playground and `nginx -t` on the rendered nginx.conf, then curls `/` (200) and `/.env` (444).
14. **CFG-25 root entry (medium).** Test idea: `import('@keenmate/web-components-devkit')` from the playground (or `import('../src/index.js')`) and assert both named exports are functions; compare exports to `src/index.d.ts` declarations.
15. **VITE-30 BUILD_TIME, VITE-9 excludedPages, VITE-36 HMR (low).** Test idea: env-set `BUILD_TIME` and assert it in pageConfig; `getExamplePages` on a temp dir with `excludedPages` and `plausible-snippet.html`; call `handleHotUpdate` with a fake server and assert `full-reload` for `partials/x.html` but not `test/x.html`.


## Examples kit

Scope: everything `virtual:kmwc-examples` mounts on a component's example pages, plus the kit CSS, plus every promise in README.md, docs/examples.md, docs/theming.md and docs/accessibility.md about them.

How the specs run (playground/playwright.config.ts): `npm run test:e2e` = projects **chromium** (dev server) + **built** (Chromium against `vite preview` of the built site). `built` ignores smoke, dark-mode, fixture-kit and kit-fixtures specs. **Firefox and WebKit run only under `test:e2e:all`**, which is not part of the normal gate. So every row below is "Chromium only" unless it says otherwise.

Paths: `DK` = playground/e2e/devkit.spec.ts, `KF` = playground/e2e/kit-fixtures.spec.ts, `SM` = playground/e2e/smoke.spec.ts, `KT` = test/kit.test.js, `VT` = test/vite.test.js.

Legend: ✅ asserted · ⚠ partial / weak · 👟 runs only (would pass if broken) · ❌ none

### Mounting and page wiring

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| KIT-MOUNT-1 | The kit (copy-links, nav, spotlight, theme switch, footer) appears on every root example page | ✅ | high | DK:29-45 asserts copy-link count 3, nav items 3; DK:648-652 waits for the spotlight trigger on 6 pages; dev and built |
| KIT-MOUNT-2 | Mounting waits one task after DOM-ready, so a page that renders its content in script (index) is seen in a build | ✅ | high | DK:358-367 in the `built` project: the index's 7 cross-page nav items exist only if the kit mounted after `renderExamplesIndex` (if it mounted early, no nav and the count fails) |
| KIT-MOUNT-3 | `mountExamplesKit()` called again after late content is idempotent (no duplicate copy-links, nav, spotlight, switch, footer) | ✅ | medium | DK:492: a late section, then `mountExamplesKit()` twice → one trigger, dialog, switch, nav, footer; one copy-link per h2 (the late one too); one Ctrl+K opens. Dev server only (imports the kit source). Proven to bite (batch 3). |
| KIT-MOUNT-4 | Pages under `test/` and `<html data-kmwc="off">` get no kit | ✅ | medium | KF:192-198 (fixture has no `__KMWC__`, no nav, no switch); VT:44-45 (`data-kmwc="off"` leaves the HTML untouched) |
| KIT-MOUNT-5 | Page config `window.__KMWC__` injected; kit reads it with defaults when absent | ⚠ | low | DK:32-33 asserts `id`; VT:30 asserts injection. Defaults (`getPageConfig` with no injected config) are never asserted |
| KIT-MOUNT-6 | No page error / console error from the kit on any example page | ✅ | high | SM:56-62 asserts no console errors on 7 pages; the base test fails on uncaught page errors (dev only, since `built` ignores smoke) |
| KIT-MOUNT-7 | Kit is browser-safe: no `node:` import reachable from auto.js / index.js | ✅ | high | KT:42-58 walks the import graph |
| KIT-MOUNT-8 | Every kit-generated class is `kmwc-` prefixed BEM | ✅ | low | KT:60-65 (the constants tables only; class strings written inline outside constants.js would slip past) |

### Sections, slugs and short links

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-SEC-1 | Each `<h2>` section gets an anchor id slugged from its heading (`#bu02-declarative-markup`) | ✅ | high | DK:71 URL `#bu02-declarative-markup`; DK:83 copied `#bu01-label-active-state` |
| KIT-SEC-2 | Duplicate headings get unique ids (`-2`, `-3`) | ✅ | medium | DK:516: two "Twin chapter" sections → `twin-chapter`, `twin-chapter-2`; the nav links follow. Proven to bite (batch 3). |
| KIT-SEC-3 | An existing section / h2 id is reused, not overwritten | ✅ | medium | DK:516: a section with `id="kept-id"` keeps it. Proven to bite (batch 3). |
| KIT-SEC-4 | The nav label leaves out heading chips (copy-link "Copied!", badges) | ✅ | medium | DK:44 (no "Copied!" in the label); DK:958 (badge removed: `DK01 · Accent tokens`) |
| KIT-SEC-5 | Nav and copy-link use the same hash (one algorithm) | ⚠ | medium | Both hashes are asserted separately for different sections (DK:71, DK:83). No test compares the nav href and the copied hash of the same section |
| KIT-LINK-1 | `#th7` / `#th07` short code link scrolls to the chapter on arrival | ✅ | high | DK:302-308 (`#th2` brings TH02 into the viewport); KT:167-183 unit (anchor id, code, padding, slug, null) |
| KIT-LINK-2 | `#summary` (slug of an uncoded heading) resolves on arrival | ✅ | medium | DK:304-305 |
| KIT-LINK-3 | A later `hashchange` scrolls to the chapter | ⚠ | medium | Covered indirectly by DK:212-216, where the spotlight sets the hash and the nav marks BU03 active. No test sets `location.hash` directly or follows an in-page `<a href="#th3">` |
| KIT-LINK-4 | A malformed `%` escape in the hash doesn't throw | ❌ | low | The `URIError` branch in sections.js:44-49 has no test |

### Copy-link, clipboard and announcements

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-COPY-1 | One copy-link button per section heading, none on the index | ✅ | medium | DK:39 (3 on basic); DK:368 (0 on the index) |
| KIT-COPY-2 | Click copies the section's deep link | ✅ | high | DK:75-84 (clipboard text ends with `/examples-basic.html#bu01-label-active-state`) |
| KIT-COPY-3 | `kmwc.examples.canonicalOrigin` forces production links even on the dev server | ✅ | medium | DK:78 pins the whole link (`https://examples.web-playground.keenmate.dev/…`) on the dev server. Proven to bite (batch 3). |
| KIT-COPY-4 | Visual "copied" state (`--copied` class, check icon) after a successful copy | ✅ | low | DK:81 |
| KIT-COPY-5 | Failed copy: `--failed` class and the title "Press Ctrl/Cmd+C to copy" | ⚠ | low | The failure is asserted only through the announcement (DK:96-98). The class and title are not checked |
| KIT-COPY-6 | Feedback reverts to idle after COPY_FEEDBACK_DURATION_MS; a second click restarts the wait | ❌ | low | Never waited for or asserted |
| KIT-COPY-7 | `execCommand` fallback when `navigator.clipboard.writeText` rejects | ✅ | medium | DK:573: `shouldFail: ['writeText']` → copied by the fallback, `--copied`, announced. Proven to bite (batch 3). |
| KIT-A11Y-COPY-1 | Copy result announced through one `role="status"` live region, visually hidden | ✅ | medium | DK:86-100 (text "Copied to the clipboard", then /^Copy failed/, width ≤1, count 1) |
| KIT-A11Y-COPY-2 | The same message twice is announced twice (region emptied first) | ❌ | low | The second success is never checked (DK only checks success → failure) |
| KIT-A11Y-COPY-3 | Copy-link button has `aria-label="Copy link to this section"`; icons are `aria-hidden` | ❌ | medium | Not asserted anywhere |
| KIT-A11Y-COPY-4 | Demo / code-block Copy button announces too (shared `attachCopyAction`) | ⚠ | low | DK:1042-1058 asserts the clipboard text for the demo copy, not the announcement |
| KIT-DOC-1 | docs/accessibility.md says copy-link has "no live announcement" | ✅ | low | Fixed in rc20: accessibility.md now describes the polite region ("Copied to the clipboard" / the failure), which DK:89 asserts. A doc, not a test: re-read it when the copy feedback changes |

### Chapter nav

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-NAV-1 | Toggle opens the panel (`--open`), placed left of the tab | ✅ | high | DK:58-67 (class, visible, panel right edge ≤ toggle x) |
| KIT-NAV-2 | Clicking an item jumps, closes the panel and marks it active | ✅ | high | DK:69-72 |
| KIT-NAV-3 | Scroll-spy highlights the chapter currently at the top while scrolling | ⚠ | medium | DK:216 (active after the spotlight jump). DK:72 is the click handler, not the spy. A plain wheel/scroll is never followed by an assertion |
| KIT-NAV-4 | At the bottom of a short page the last chapter is highlighted (documented) | ❌ | low | docs/examples.md:173. No test |
| KIT-NAV-5 | Pages with fewer than 2 chapters render no nav | ❌ | low | No test |
| KIT-NAV-6 | Cross-page mode on the index lists pages (from `CHAPTER_NAV_ITEMS`) | ⚠ | medium | DK:367 asserts the count is 7. Labels and hrefs are not checked, and neither is the absence of scroll-spy |
| KIT-NAV-7 | "Back to Examples" link in the panel | ❌ | low | No test |
| KIT-NAV-8 | Click outside closes the panel | ✅ | medium | DK:305 clicks the page header with the panel open → hidden, `aria-expanded="false"`. Proven to bite (batch 2). |
| KIT-NAV-9 | Floating UI positioning, falling back to a fixed placement if the import fails | ⚠ | low | The Floating UI path is asserted (DK:67). The fallback is not |
| KIT-NAV-10 | The wheel stays inside the panel (no page scroll-through) | ❌ | low | No test |
| KIT-A11Y-NAV-1 | **Esc** closes the panel and returns focus to the toggle | ✅ | high | DK:305: Enter opens, Esc hides the panel, the toggle is focused and `aria-expanded="false"`. Proven to bite (batch 2). |
| KIT-A11Y-NAV-2 | Toggle `aria-expanded` true/false, `aria-controls` → panel; panel is `<nav aria-label="On this page">` | ✅ | medium | DK:305: `aria-expanded` false → true → false, `aria-controls` = the panel id, the open panel is the navigation "On this page". Proven to bite (batch 2). |
| KIT-A11Y-NAV-3 | Toggle operable with Enter/Space; Tab walks the links | ✅ | medium | DK:305 opens with Enter and with Space; Tab moves into the panel (Chromium, Firefox — WebKit's Tab skips links, Safari's default). |

### Spotlight

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-SPOT-1 | Ctrl+K opens; the input is focused | ✅ | high | DK:185-187 |
| KIT-SPOT-2 | The trigger button opens it | ✅ | high | DK:220; DK:290 (phone) |
| KIT-SPOT-3 | Ctrl+K toggles; Esc closes; a backdrop click closes | ✅ | high | DK:229-239 |
| KIT-SPOT-4 | Mod+K exactly: Ctrl+Shift+K and Ctrl+Alt+K don't open it | ✅ | medium | DK:278-282 |
| KIT-SPOT-5 | Mod is ⌘ when `window.components.os` is `macos` (keycap ⌘K, Meta+K opens) | ✅ | high | DK:164-173 |
| KIT-SPOT-6 | Off Apple the keycap reads `Ctrl+K`; on Apple Ctrl+K does *not* open it | ❌ | medium | The non-Apple keycap text is never asserted. On macOS a Ctrl+K press is never shown to be ignored |
| KIT-SPOT-7 | Apple detection without a page setting (UA-CH / platform / UA; `ios`, `auto`) | ❌ | medium | Only the `macos` override is tested. `isApple()` fallbacks and `ios` are untested, and WebKit runs only under `:all` (KF fixture-kit has `checkApplePlatform` for the *fixture* helper, not the kit) |
| KIT-SPOT-8 | Physical K works on a non-Latin layout (`event.code === 'KeyK'`) | ❌ | low | Documented (accessibility.md:11). DK:251 dispatches `code: 'KeyK'` with `key: 'k'`, so the fallback is never isolated |
| KIT-SPOT-9 | No toggle during an IME composition; a page `preventDefault()` keeps Ctrl+K | ✅ | medium | **Was a bug:** the spotlight checked `defaultPrevented` but not `isComposing` (core `bindShortcuts` checks both) — fixed in rc21. DK:453: a composing Ctrl+K and one a page handler prevented leave it closed; the same event without either opens it. Proven to bite (batch 3). |
| KIT-SPOT-10 | Empty query lists this page first ("· this page"), then every other page | ✅ | medium | DK:188-190 (first heading; 51 items) |
| KIT-SPOT-11 | Exact code ranks first, padding optional (`th2` → TH02); code prefix before text hits | ✅ | medium | DK:202-203; KT:100-126 (ranking, blank query, no word split) |
| KIT-SPOT-12 | Search is accent- and case-insensitive (`cesky` → Český, ß → ss) | ✅ | medium | KT:128-144 unit only (no e2e) |
| KIT-SPOT-13 | Matches highlighted with `<mark>`, HTML escaped, marks cover source letters | ✅ | medium | DK:207; KT:120-125, 140-143 |
| KIT-SPOT-14 | "No chapter matches" empty state | ✅ | low | DK:208-209 (visible; text not checked) |
| KIT-SPOT-15 | ↑ wraps to end, PgDn steps 8, Home to top; ↓ / PgUp / End | ✅ | medium | DK:195-199, 222-223 (↑, Home, PgDn, ↓); KT:146-156 unit covers all, including PgUp/End clamp |
| KIT-SPOT-16 | Enter on a same-page chapter closes, sets the hash, scrolls, nav follows | ✅ | high | DK:212-217 |
| KIT-SPOT-17 | Enter on the chapter whose hash is already current still scrolls (no hashchange) | ❌ | low | spotlight.js:204 branch untested |
| KIT-SPOT-18 | Enter on another page's chapter navigates; the short link resolves on arrival | ✅ | high | DK:221-227 |
| KIT-SPOT-19 | Ctrl/⌘+Enter opens the chapter in a new tab | ❌ | medium | Documented in the footer hint and the docs. No test (no `context.waitForEvent('page')`) |
| KIT-SPOT-20 | Mouse: hovering a row activates it, clicking a row jumps; a modified click is left to the browser | ❌ | medium | Every e2e jump uses the keyboard. pointermove / click / modified-click handlers are untested |
| KIT-SPOT-21 | Pressing a row doesn't take focus from the input | ❌ | low | Documented (accessibility.md:44-45). No test |
| KIT-SPOT-22 | Exit animation classes, reopen mid-close cancels it | ✅ | low | DK:242-271 |
| KIT-SPOT-23 | Reduced motion: closes at once, no animation | ✅ | medium | DK:273-276 |
| KIT-SPOT-24 | Phone: full-screen sheet with a 44px round close chip that closes it | ✅ | medium | DK:285-297 |
| KIT-SPOT-25 | Phone sheet closes at once (no exit animation) | ❌ | low | Documented (accessibility.md:53). DK:297 only waits for hidden |
| KIT-SPOT-26 | Kit chrome (trigger, switch, nav toggle) sits under a core modal-tier sheet | ✅ | medium | DK:120-136 (elementFromPoint is the sheet) |
| KIT-SPOT-27 | `kmwc.examples.isSpotlightEnabled: false` removes the spotlight | ✅ | medium | DK:471: with the page config's `isSpotlightEnabled: false` no trigger or dialog, and Ctrl+K is not `defaultPrevented`. Proven to bite (batch 3). |
| KIT-SPOT-28 | Site-wide chapter index (`virtual:kmwc-chapters`) loads in dev and build | ✅ | high | DK:190 (51 items across pages, both projects); VT:346-388 unit for the index builder |
| KIT-SPOT-29 | Page's live chapters override its indexed ones (script-rendered sections count) | ⚠ | low | Implicitly in DK:188. A section added by script is never searched |
| KIT-SCROLL-1 | Open pins the body (`position: fixed`, `top: -scrollY`); close restores it and the scroll position | ✅ | high | DK:138-155 |
| KIT-SCROLL-2 | Shared lock count with core: another holder keeps the body pinned | ✅ | high | DK:157-161 (count 1 after close). Note: it asserts `position: ''` while count is 1, i.e. that the spotlight didn't pin a second time. It checks the count, not that the sheet's pin survives |
| KIT-SCROLL-3 | Scrollbar-width compensation (`padding-right`), no layout shift | ❌ | low | No test (and Chromium headless often has overlay scrollbars) |
| KIT-SCROLL-4 | iOS Safari: pinning actually stops background scroll | ❌ | medium | The scroll lock is a WebKit concern, and WebKit runs only under `:all`. Even there, only the inline styles are read |
| KIT-A11Y-SPOT-1 | Focus returns to the previously focused element on close | ✅ | high | DK:372: Esc, Ctrl+K and a backdrop click each return focus to the theme switch it was opened from. Proven to bite (batch 2). |
| KIT-A11Y-SPOT-2 | Focus returns through open shadow roots (a component's inner input) | ✅ | high | DK:372: an input inside an open shadow root gets focus back (`activeElement.shadowRoot.activeElement`), not just the host. Proven to bite (batch 2). |
| KIT-A11Y-SPOT-3 | Tab never leaves the dialog (input Tab prevented; Tab from close button → input) | ✅ | high | DK:372 (Tab / Shift+Tab stay in the input) and DK:411 (phone sheet: Tab and Shift+Tab from the close chip → input). Proven to bite (batch 2). |
| KIT-A11Y-SPOT-4 | dialog role/`aria-modal`/label; combobox input with `aria-controls`; listbox / option / group roles | ✅ | medium | DK:336 finds the dialog, combobox, listbox and options by role and name; `aria-modal`, `aria-controls` = the listbox id. Proven to bite (batch 2). |
| KIT-A11Y-SPOT-5 | `aria-activedescendant` follows the active row; `aria-selected` true on it | ✅ | high | DK:336: after open, ArrowDown and End, `aria-activedescendant` names the row with `aria-selected="true"`, the only one; none when nothing matches. Proven to bite (batch 2). |
| KIT-A11Y-SPOT-6 | Polite live region announces "N chapters" after each keystroke | ✅ | medium | DK:336: the polite region reads "51 chapters", "1 chapters", "0 chapters" as the query changes. Proven to bite (batch 2). |
| KIT-A11Y-SPOT-7 | Trigger label names the shortcut ("Search chapters (Ctrl+K)") | ✅ | low | DK:336: the trigger's `aria-label` is "Search chapters (Ctrl+K)". Proven to bite (batch 2). |
| KIT-A11Y-SPOT-8 | Active row is scrolled into view inside the list (not the page) | ✅ | low | DK:336: End → the last of 51 rows is in the viewport (the list scrolled, the page is locked). Proven to bite (batch 2). |

### Theme switch and dark mode

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-THEME-1 | Switch cycles light → dark → auto on `<html data-theme>` | ✅ | high | DK:997-1017 |
| KIT-THEME-2 | Choice persists across reload | ✅ | high | DK:1013-1014 |
| KIT-THEME-3 | Saved theme applied **before first paint** by the inline head script (no light flash) | ⚠ | medium | VT:29 asserts the script is injected. In e2e (DK:1013) `mountThemeSwitch` would re-apply the theme after load anyway, so the reload passes even if the bootstrap script broke. No test reads `data-theme` before the kit mounts (e.g. with JS module blocked or at `DOMContentLoaded`) |
| KIT-THEME-4 | Dark theme reaches the component (core's `data-context-theme`, inherited `color-scheme`) | ✅ | high | DK:1279: the host's `data-context-theme` and background; dark-mode.spec.ts covers the component-side signals (dev only) |
| KIT-THEME-9 | A page's forced `window.components.theme` beats the switch for components; the kit still flips; `'auto'` hands back | ✅ | medium | DK:1303 |
| KIT-THEME-5 | `auto` follows the OS (`color-scheme: light dark`) | ✅ | medium | DK:562: `auto` + an emulated dark OS → dark body; switching the OS to light repaints light. Proven to bite (batch 3). |
| KIT-THEME-6 | Kit tokens flip to dark (body, inputs) | ✅ | high | DK:1010 (body rgb(15,23,42)); DK:946 (input surface) |
| KIT-THEME-7 | A section with `data-theme="dark"` gets dark kit colours on a light page | ✅ | medium | DK:845-860 (luminance + 4.5:1) |
| KIT-THEME-8 | An invalid / unavailable stored theme falls back to light without throwing | ❌ | low | storage.js and `getSavedTheme` guards untested |
| KIT-A11Y-THEME-1 | Switch `aria-label` names the current theme ("Dark theme (click to switch)") | ❌ | medium | No test; the icon and label could both fall out of sync with the state |

### Controls persistence and storage

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-PERSIST-1 | Text and checkbox values in `.controls` and in a `.control-panel`'s fieldsets restore on reload and re-apply via the page's own handlers | ✅ | high | DK:310-319 (input value, component label, `active` attribute); kit-fixtures "controls set the attributes… (persistence)" — a panel without `.controls` (mutation: `.controls` only → fails) |
| KIT-PERSIST-2 | Storage key namespaced `<storagePrefix>:examples:controls:<page>` | ✅ | medium | DK:320-321 |
| KIT-PERSIST-3 | New ids `checkbox:` / `value:` written | ✅ | medium | DK:533: the saved JSON has `checkbox:bu-active` / `value:bu-label` and no old ids. Proven to bite (batch 3). |
| KIT-PERSIST-4 | Legacy `val:` state (pre-rc20) still restored | ✅ | medium | DK:340-343 |
| KIT-PERSIST-5 | Legacy `chk:` state (pre-rc20) still restored | ✅ | medium | DK:533: `chk:` / `val:` state seeded → restored (checkbox, text, the component). Proven to bite (batch 3). |
| KIT-PERSIST-6 | A saved select value no option offers is skipped (page default kept) | ✅ | medium | DK:324-339 |
| KIT-PERSIST-7 | Radio groups: the checked radio is saved by group name and only it fires `change` | ⚠ | medium | Only through CSS-variable controls (KF:181-190 persists a range). No radio persistence test |
| KIT-PERSIST-8 | `clear()` forgets the page's state | 👟 | low | KF:189 calls it as cleanup and asserts nothing after |
| KIT-PERSIST-9 | Corrupt JSON in storage falls back to `{}` | ❌ | low | `getStoredJson`'s SyntaxError branch untested |
| KIT-STORE-1 | localStorage unavailable (private mode, quota, sandbox): kit degrades, page still works | ✅ | medium | DK:550: `localStorage` throws a SecurityError → the kit mounts, the theme switch cycles, controls work, no page / console error. Proven to bite (batch 3). |

### Other kit widgets

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-READOUT-1 | Value readout shows the property as JSON, at first and after each event | ✅ | medium | DK:906-912; KF:174-179; KT:185-192 (undefined, cycle) |
| KIT-READOUT-2 | Custom `data-kmwc-property` / multiple `data-kmwc-event`s; missing source skipped | ⚠ | low | KF uses one source. Multi-event and missing-source paths are not asserted |
| KIT-WIRE-1 | `data-kmwc-call` runs its steps in order on the element, each awaited, after the element is defined; `property = value`; the result into `data-kmwc-call-output`; markup added later works | ✅ | high | kit-fixtures "demo wiring: a call button waits…" (mutation: no await → fails); kit.test parseCallSpec |
| KIT-WIRE-2 | A call naming no method / a malformed step is a page error naming the attribute | ✅ | medium | kit-fixtures "a call that names no method…"; kit.test parseCallSpec throws |
| KIT-WIRE-3 | `data-kmwc-attribute` sets the attribute at once (checkbox / unchecked value / select / text / radio), on change, after a persistence reload, and follows the element's own changes | ✅ | high | kit-fixtures "controls set the attributes…" (mutation: no initial apply → fails) |
| KIT-WIRE-6 | `#id` call arguments read the control at the click (number, select, checkbox, radio group), at any depth; a `.log-panel` output gets the call and its result; a missing control is a page error naming the attribute | ✅ | high | kit-fixtures "#id arguments read the controls…" (mutation: no resolve → fails); kit.test parseCallSpec |
| KIT-DEMO-TABS | `<kmwc-demo>` code in tabs: HTML = the markup without its top-level controls, JS per shown script, Controls = top-level `.control-panel` / `.controls` only with `controls-shown` (else not shown); one panel shown; arrow / Home / End keys; Hide code for every demo, kept in localStorage; a tab of a hidden demo shows it | ✅ | medium | vite.test "demo code is tabbed…"; devkit.spec "demo code tabs…" (dev + built) |
| KIT-WIRE-8 | A value readout re-reads after a `data-kmwc-call` on its element (`kmwc-call-done`), so a method that fires no event still shows | ✅ | medium | kit-fixtures "a call button waits…" (`#dw-note`; mutation: no dispatch → fails) |
| KIT-WIRE-7 | `data-kmwc-attribute` with several ids sets each target and follows each; a radio with `value=""` removes the attribute and is checked when it's absent | ✅ | medium | kit-fixtures "one control sets several targets…" (mutations: first target only → fails; empty radio sets `=""` → fails) |
| KIT-WIRE-4 | `data-kmwc-event-log` logs the named events with detail; `data-kmwc-clear` empties | ✅ | medium | kit-fixtures "demo wiring: a call button…"; devkit.spec "building blocks…" (dev + built) |
| KIT-WIRE-5 | `data-kmwc-reset` puts its panel's controls back to their markup values (checkbox, select, text) and the attributes follow; controls outside the panel stay | ✅ | high | kit-fixtures "Reset puts the panel controls back…" (mutation: no input/change → fails); devkit.spec BB04 Reset |
| KIT-BUILD-1 | The builder's grid comes from the manifest: the page's groups in order, the rest in "Other", excluded left out, CSS variables; a control per type (boolean, tristate, enum, number, text, JSON); descriptions behind the i | ✅ | high | builder.test (types, defaults, groups); builder.spec "the grid comes from the manifest" (dev + built) |
| KIT-BUILD-2 | A control writes what core reflects (default → no attribute, bare / `="false"` booleans); the element changing an attribute moves the control; the markup keeps what differs, escaped, with style and notes | ✅ | high | builder.test (mutation: `="true"` booleans → fails); builder.spec "a control writes…" (mutation: no sync back → fails) |
| KIT-BUILD-3 | Own data: typed / loaded JSON applied, a mistake shown with the last good data kept | ✅ | medium | builder.spec "own data…" |
| KIT-BUILD-4 | Presets: save / load / delete, autosave across a reload, Reset; export / import round-trip; another component's or a broken file refused | ✅ | high | builder.test presets (mutation: no tag check → fails); builder.spec presets (mutation: no restore → fails), export / import |
| KIT-BUILD-5 | A config naming what the manifest lacks is refused, naming it; `virtual:kmwc-manifest` serves `package.json#customElements` (none → no elements) | ✅ | medium | builder.test groups + plugin; builder.spec (dev) |
| KIT-CSSVAR-1 | CSS-variable controls set, show, list and reset variables; font link loads | ✅ | medium | DK:883-902; KF:115-172; KT:194-203 |
| KIT-RESIZE-1 | Resize frame + width readout follows the box, narrow tone below threshold | ✅ | low | DK:862-881, 914-921 |
| KIT-STACK-1 | Reference tables stack on a phone with `data-label`s and explicit ARIA table roles, including late rows | ✅ | medium | DK:441-474 |
| KIT-BADGE-1 | Version badge `v1.2.3` (dev) / `v1.2.3 (built …)` (built) | ✅ | low | DK:959, 362, 1111-1115 |
| KIT-BADGE-2 | Badge with the page's own text is left alone | ❌ | low | No test |
| KIT-FOOTER-1 | Page footer inside `.container`, last; Keenmate + devkit version link; none on index | ✅ | low | DK:373-383, 369-370 |
| KIT-INDEX-1 | Landing page from the registry (title, cards, version, footer) | ✅ | medium | DK:358-366; SM:50-54 |
| KIT-DEMO-1 | `<kmwc-demo>` copy button copies the code exactly; code blocks with a language get one | ✅ | medium | DK:1042-1106 |
| KIT-LOG-1 | `appendLogLine` timeline lines, variants, JSON detail; unknown variant throws | ✅ | low | DK:573-609; KT:67-74 |

### Kit CSS, tokens and layout

| ID | Feature | Status | Risk | Evidence or gap |
|---|---|---|---|---|
| KIT-CSS-1 | All kit CSS in `@layer kmwc`: unlayered page CSS wins | ✅ | high | DK:956 (`#local-override` red beats the kit). No static check that each file wraps in the layer, but the behaviour is asserted |
| KIT-CSS-2 | Kit styles render-blocking (no FOUC), dev and build | ✅ | high | DK:47-56 (JS off, body bg + header gradient); VT:35-40 |
| KIT-CSS-3 | Colour literals only in tokens.css | ✅ | low | KT:76-82 |
| KIT-CSS-4 | Kit never declares / sets a `--base-*` variable | ✅ | high | KT:84-98 |
| KIT-CSS-5 | Kit tokens read `--base-*` (a theme restyles the page) | ⚠ | medium | DK:931-939 covers `--base-input-border-color` / `--base-input-bg` only. `npm run check:contract` (base-contract-check) checks the reads statically but is a script, not part of `npm test`. Other tokens (surface, text, font, radius) have no runtime assertion |
| KIT-CSS-6 | Registry accent → buttons, header gradient, checked controls; component keeps its own accent | ✅ | medium | DK:949-963, 392-395 |
| KIT-CSS-7 | `--kmwc-mono-font-family` (reads `--base-font-family-mono`) on code, `.mono`, logs | ⚠ | low | DK:567-570 asserts `.mono` = JSON pre font ≠ h1. Nothing checks that `--base-font-family-mono` actually flows through |
| KIT-CSS-8 | Contrast: log tones, inline code, accent text, focus marks, secondary button, code colours, "Copied!" ≥ AA in both themes | ✅ | high | DK:731-802, 982-995, 1059-1069, 1097-1105 |
| KIT-CSS-9 | Form controls one height, accent states, `.kmwc-native` opt-out, widths, buttons | ✅ | medium | DK:385-411, 704-729, 804-843 |
| KIT-CSS-10 | Tables styled, modifiers, opt-out | ✅ | medium | DK:413-439 |
| KIT-CSS-11 | No example page wider than a phone (390px and 320px), long code breaks | ✅ | high | DK:645-702; DK:1121-1129 (`check-pages` at 320) |
| KIT-CSS-12 | Kit chrome fixed (theme switch top right, nav tab right edge) and stays in place while scrolling | ⚠ | low | Positions are only checked relative to each other (DK:67) and under the sheet (DK:131). Nothing asserts that they stay visible after scrolling |
| KIT-CSS-13 | Neutral fills keep their own text colour under a light primary | ✅ | low | DK:965-980 |
| KIT-CSS-14 | A `.controls` row under a component or field keeps 0.75rem from it; after a paragraph / heading the margins collapse (spacing unchanged) | ✅ | medium | devkit.spec.ts "a .controls row under a component keeps its distance…" (mutation: margin-top 0 → gap 0, fails) |
| KIT-CSS-15 | A `.field-row` after a log keeps 0.75rem; `.field-row--align-end` puts its columns' last elements level whatever wraps above them | ✅ | medium | devkit.spec "columns under a log…" (mutations: no :is(.field-row) → gap fails; align-items stretch → level fails) |
| KIT-CSS-16 | A control panel (`.control-row` of `fieldset.control-group` + `legend`): headings on one line, switches at text size, no fieldset border, columns wrap on a phone | ✅ | medium | devkit.spec "a control panel…" (dev + built; mutations: bottom-align → fails, inherited small size → fails) |
| KIT-CSS-17 | A control panel's header (title left, actions at the end) and footer (actions at the end); the title is a label, not a `.card h3`; a `.log-panel` after a read-out keeps 0.75rem | ✅ | medium | devkit.spec "building blocks…" BB04 (dev + built) |
| KIT-MOTION-1 | Reduced motion: page scroll not smoothed (`scroll-behavior: auto`) | ❌ | low | base.css:244-246. No test |
| KIT-MOTION-2 | Reduced motion: chapter nav opens without a transition | ❌ | low | chapter-nav.css:174-176. No test |
| KIT-MOTION-3 | Reduced motion: index card doesn't lift | ✅ | low | DK:346-356 |
| KIT-A11Y-FOCUS-1 | Every kit button shows `--kmwc-focus-ring` on `:focus-visible` | ✅ | high | DK:427: theme switch, spotlight trigger, nav toggle and copy-link each match `:focus-visible` with `outline-style` ≠ none, width ≥ 2px and opacity 1. Ring contrast stays DK:762 (switch only). Proven to bite (batch 2). |
| KIT-A11Y-FOCUS-2 | Focused field and checkbox show a ≥2px, 3:1 focus mark | ✅ | medium | DK:777-802 |
| KIT-A11Y-ICON-1 | Every kit icon is `aria-hidden="true" focusable="false"` | ❌ | low | Promised in accessibility.md:5. No test |

### Cross-browser note

Everything above is gated on Chromium only (`chromium` + `built`). The kit's browser-sensitive paths run on Firefox and WebKit only in the manual `test:e2e:all`: Safari not focusing a clicked button (spotlight.js:285-286, needed for focus return), the iOS body pin (scroll-lock), the WebKit Mac UA in `isApple`, and smooth-scroll timing (DK:143). For those rows "✅" means "✅ in Chromium".

### Top gaps (ranked by risk)

1. ✅ **KIT-A11Y-SPOT-3 Focus trap (high).** Open the spotlight, press Tab and Shift+Tab, and expect the input to stay focused. Then on the phone sheet focus the close chip, press Tab, and expect the input focused.
2. ✅ **KIT-A11Y-SPOT-1/2 Focus return on desktop and through shadow roots (high).** Focus `web-playground`'s inner button (or a fixture input in a shadow root), press Ctrl+K then Esc, and expect `getFocusedElement` (deep) to be the inner element. Repeat for backdrop and Ctrl+K close.
3. ✅ **KIT-A11Y-SPOT-5 `aria-activedescendant` / `aria-selected` (high).** After ArrowDown, expect the input's `aria-activedescendant` to equal `items.nth(1)`'s id and that row to have `aria-selected="true"` (previous one `"false"`).
4. ✅ **KIT-A11Y-NAV-1 Chapter-nav Esc returns focus (high).** Focus the toggle, press Enter (keyboard open, which also covers NAV-3), press Escape, expect the panel hidden, the toggle focused and `aria-expanded="false"` (covers NAV-2).
5. ✅ **KIT-A11Y-FOCUS-1 Focus ring actually drawn (high).** Tab to each kit button (copy-link, trigger, switch, nav toggle) with the real keyboard. Expect `outline-style` not `none` and `outline-width` ≥ 2px, plus 3:1 against the background.
6. ✅ **KIT-SPOT-27 `isSpotlightEnabled: false` (medium, guards components that own Ctrl+K).** Unit-test `mountSpotlight()` returning null with `__KMWC__.isSpotlightEnabled=false` via addInitScript, then e2e: no trigger, and Ctrl+K is not `defaultPrevented`.
7. ✅ **KIT-SPOT-9 Page handler `preventDefault()` / IME keeps Ctrl+K (medium).** Add a capturing keydown listener that calls preventDefault, press Ctrl+K, expect the spotlight closed. Dispatch Ctrl+K with `isComposing: true` and expect the same.
8. **KIT-SPOT-19/20 Ctrl+Enter new tab and mouse row click (medium).** `context.waitForEvent('page')` on Ctrl+Enter. Hover row 3 and expect it active; click it and expect the URL hash.
9. ✅ **KIT-MOUNT-3 Re-mount idempotence (medium).** Call `mountExamplesKit()` twice via the `/examples` export. Expect exactly 1 trigger, 1 switch, 1 nav, 1 footer, 1 copy-link per h2, and that one Ctrl+K opens (not toggles twice).
10. ✅ **KIT-PERSIST-5 legacy `chk:` (medium).** Seed `{ 'chk:bu-active': true }`, reload, expect `#bu-active` checked and `#ex-basic[active]`.
11. ✅ **KIT-STORE-1 storage unavailable (medium).** Use addInitScript to make `localStorage.getItem/setItem` throw `DOMException('', 'SecurityError')`. Expect no page error, theme switch still cycles, controls still work.
12. **KIT-THEME-3 bootstrap before first paint (medium).** With `theme=dark` stored, block the `virtual:kmwc-examples` module (route abort) or read `data-theme` in an addInitScript `DOMContentLoaded` listener. Expect `dark` before the kit mounts.
13. ✅ **KIT-THEME-5 `auto` follows the OS (medium).** Set auto, `emulateMedia({ colorScheme: 'dark' })`, expect the body background dark; then light, expect light.
14. ✅ **KIT-COPY-3 canonicalOrigin (medium).** Tighten DK:83 to `toBe('https://examples.web-playground.keenmate.dev/examples-basic.html#bu01-label-active-state')`.
15. ✅ **KIT-COPY-7 execCommand fallback (medium).** `setClipboardFailing(page, ['writeText'])`, click the copy-link, expect the recorder's execCommand text and the "Copied" announcement.
16. ✅ **KIT-A11Y-SPOT-6 results live region (medium).** Type `summary`, expect `.kmwc-spotlight__live` to read "1 chapters".
17. **KIT-SPOT-6/7 Apple detection fallbacks (medium).** On default Chromium (Windows/Linux) expect the keycap `Ctrl+K`. With `components.os='macos'` expect Ctrl+K to do nothing. Unit-test `isApple` with stubbed `navigator` (UA-CH Mac, platform iPhone, `os: 'auto'`).
18. ✅ **KIT-SEC-2/3 Slug uniqueness and id reuse (medium).** Add two identical h2s plus one card with its own id, remount, expect `x`, `x-2` and the original id kept.
19. ✅ **KIT-DOC-1 Stale doc (low, quick).** docs/accessibility.md:29-31 still says copy-link has no live announcement. Fix the doc.


## Testing tooling

Repo: `C:\Git\KM\web-components` (devkit 1.0.0-rc20). Unit tests are `node --test test/*.test.js`; the e2e specs are `playground/e2e/*.spec.ts`, run by `npm run test:e2e`.
Status key: ✅ asserted · ⚠ partial · 👟 runs only · ❌ none. "Crash-asserted" means that if the feature broke, the suite would error out loudly (an import throws, or loadFixture times out) without any named assertion. That still counts as caught.

Unit run used to check this: `node --test test/playwright-preset.test.js test/helpers.test.js test/kit.test.js` gave 25/25 pass.

### Preset: `definePlaywrightConfig` / `getDefaultProjects` (src/playwright/index.js)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| PW-1 | `baseURL` = `http://127.0.0.1:<kmwc.ports.dev>` read from package.json | ✅ | high | test/playwright-preset.test.js:17. Asserts `config.use.baseURL` equals the playground's dev port URL; :64 shows it survives a `use` override |
| PW-2 | `testDir` is `./e2e` | ✅ | medium | playwright-preset.test.js:18 |
| PW-3 | Locally: 0 retries, `forbidOnly` false, server reused | ✅ | medium | playwright-preset.test.js:19-20,27 |
| PW-4 | On CI: 2 retries, `forbidOnly` true, fresh server, no worker cap | ✅ | high | playwright-preset.test.js:30-36 (CI=1 via withEnvironment) |
| PW-5 | trace/video only on first retry, screenshot only on failure | ✅ | low | playwright-preset.test.js:21-24 |
| PW-6 | Default webServer runs `npm run dev` on the baseURL | ✅ | high | playwright-preset.test.js:25-26 |
| PW-7 | webServer `stdout: 'ignore'`, `stderr: 'pipe'`, 60 s start timeout | ❌ | low | Nothing asserts these three keys |
| PW-8 | A webServer **object** from the caller is shallow-merged onto the default (e.g. `{ port }`, `{ command }`) | ✅ | medium | playwright-preset.test.js ("webServer object"): a `{ command, timeout }` object overrides those keys; url, reuseExistingServer, stdout, stderr stay. Proven to bite (batch 4). |
| PW-9 | A webServer **array** is taken as-is | ✅ | medium | playwright-preset.test.js:62 `deepEqual(config.webServer, webServers)` |
| PW-10 | `projects` replaces the defaults | ✅ | medium | playwright-preset.test.js:61 |
| PW-11 | `use` is merged on top of the preset's `use` (baseURL kept) | ✅ | medium | playwright-preset.test.js:63-64 |
| PW-12 | Any other key (`timeout`, `reporter`, …) passes through (restConfig spread) and wins | ❌ | low | No test passes an extra key |
| PW-13 | Timeouts: test 30 s, expect 5 s | ❌ | low | Not asserted (checked by hand: 30000 / 5000) |
| PW-14 | Reporter is `github` on CI and `list` locally | ❌ | low | Not asserted |
| PW-15 | `fullyParallel: true` | ❌ | low | Not asserted |
| PW-16 | Default projects are named chromium/firefox/webkit, at 1440×1024, and skip `*.touch.spec.ts` | ✅ | high | playwright-preset.test.js:38-44 checks names, `testIgnore` and viewport |
| PW-17 | **Each default project actually launches its own engine** (firefox → Firefox, webkit → WebKit) | ✅ | high | playwright-preset.test.js: `use.defaultBrowserType` per project (desktop and touch). Bites (a wrong device name fails) |
| PW-18 | Firefox project limited to 2 workers | ⚠ | medium | playwright-preset.test.js:45 asserts `workers === 2` in the config shape. No test checks that Playwright honours a per-project `workers` |
| PW-19 | `hasTouchProjects` adds touch-chromium (Pixel 7) and touch-webkit (iPhone 14), which match only `*.touch.spec.ts` and have `hasTouch` | ✅ | medium | playwright-preset.test.js:48-56 checks names, `testMatch`, `hasTouch`. The engine of touch-webkit is not asserted (same gap as PW-17) |
| PW-20 | `TOUCH_SPEC_PATTERN` glob actually matches `x.touch.spec.ts` and not `x.spec.ts` | 👟 | low | Only compared by identity (:42,53). The glob itself is never matched against a file name, and the playground has no `*.touch.spec.ts` |
| PW-21 | `getDefaultProjects(devices)` is exported for extending the defaults | 👟 | low | playground/playwright.config.ts:15 uses it. Covered indirectly through PW-16 (definePlaywrightConfig calls it) |
| PW-22 | `devices` proxy returns Playwright's descriptors from the component's install (cwd) | 👟 | medium | Only used by playground/playwright.config.ts:15-16 (`devices['Desktop Chrome']`). Unit tests use the real `devices` inside definePlaywrightConfig. If the proxy returned undefined, the "built" project and the default projects would quietly lose their descriptors, and nothing would assert it |
| PW-23 | `DEV_SERVER_HOST` is `127.0.0.1` (IPv4, so Firefox doesn't hit ::1) | ✅ | medium | playwright-preset.test.js:13 hard-codes `127.0.0.1` in the expected baseURL |
| PW-24 | `root` option chooses which package.json the ports come from | ✅ | low | Every preset test passes `root: PLAYGROUND_ROOT` and asserts the resulting port |
| PW-78 | A reused dev server must serve this checkout: the plugin answers `/__kmwc/root`, the preset's first global setup fails the run on another checkout's server (a worktree on the same port); no server / no endpoint passes | ✅ | high | playwright-preset.test.js (check first, before the repo's globalSetup; a stand-in server reporting another root rejects, the same root spelled in another case passes, 404 and nothing listening pass) and vite.test.js (the endpoint). Each branch proven to bite; checked live against a stand-in on the playground's port. Found when a worktree's e2e silently ran against the main checkout's stale server |

### Base test (src/playwright/base-test.js)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| PW-25 | `pageErrors` collects uncaught page errors thrown after load | ✅ | high | playground/e2e/fixture-kit.spec.ts:419-428 polls `pageErrors` to `[stringContaining('provoked')]` |
| PW-26 | **Guard bites:** a test whose body passed but whose page threw is FAILED | ✅ | high | fixture-kit.spec.ts:430-440 uses `test.fail()` with a passing body. If the guard were deleted, the result would be an "expected to fail but passed" failure. A `test.fail()` test is covered by this too (the docs promise it) |
| PW-27 | The guard catches an error thrown **during page load** (the listener attaches before the first navigation) | ✅ | high | fixture-kit.spec.ts:451: an init script throws on DOMContentLoaded; `expectPageErrors` finds it. Proven to bite (batch 2). |
| PW-28 | The guard does not bury a more specific failure (it runs only when status is `passed`) | ❌ | low | No test fails first and checks which message is reported |
| PW-29 | `ignoredPageErrors` lets matching messages through and still collects others | ✅ | medium | fixture-kit.spec.ts:442-457. A "browser noise" error is excluded; "a real error" is collected |
| PW-30 | Emptying `pageErrors` (`length = 0`) opts a test out | ✅ | low | fixture-kit.spec.ts:427,456. Those tests would fail otherwise because of PW-26 |
| PW-31 | `consoleMessages` records `{ type, text }` of the page's console | ✅ | medium | fixture-kit.spec.ts:413-417 (a warning). examples.spec.ts:17-21 uses it for console errors |
| PW-32 | Console-error guard (auto): a `console.error` fails a test that otherwise passed — at load too, and the browser's own error for a failed request; warnings don't count; `ignoredConsoleErrors` lets browser noise pass; emptying `consoleErrors` accepts a provoked one | ✅ | high | fixture-kit.spec.ts "consoleErrors …" (4 tests: collects errors not warnings, `test.fail()` proves it bites, an init-script error + a 404 at load, the ignore option). Bites (3 of 4 mutations; "only when the test otherwise passed" changes the message, not the verdict, so no pass/fail test can see it — the page-error guard has the same rule) |
| PW-75 | `expectConsoleErrors` / `expectPageErrors`: wait until each pattern matched an error, take out only the matches; a pattern never matched fails; a catch-all or g/y pattern throws | ✅ | high | fixture-kit.spec.ts "…takes out only the errors it names…", "…fails when a named error never happens…" + the guard specs use them. Bites (removes-everything, never-waits, accepts-catch-all mutations each fail) |
| PW-76 | The console guard records failed requests itself — `HTTP <status>: <url>`, `request failed: <url> (…)` — in every browser; the browser's URL-less "Failed to load resource" line is dropped; a cancelled request, favicon.ico don't count | ✅ | high | fixture-kit.spec.ts "…while the page loads, and a failed request" (exact list, Chromium/Firefox/WebKit), "a request the page calls off…". Bites (URL-less line kept, HTTP errors dropped in Firefox, cancelled counted) |
| PW-77 | Made-up hosts: a `*.test` / `*.invalid` request that fails never counts, a real host's does; `shouldServeTestHosts` makes `*.test` load (200, empty body of its type, readable cross-origin); a test's own route wins and its error status counts | ✅ | medium | fixture-kit.spec.ts "a made-up *.test / *.invalid host fails without counting…", "with shouldServeTestHosts" (2). Bites (5 mutations). CORS: Playwright answers it for a fulfilled route, so no header is set |
| PW-79 | Firefox's "The invalid form control … is not focusable" about a host that can't take focus is dropped; Chromium's "An invalid form control …" (the anchor can't take focus) still counts | ✅ | medium | fixture-kit.spec.ts: a bare form-associated element anchored on a shadow input — focus reaches it and nothing counts, in all three browsers; Chromium-only: an anchor on a `<div>` is named with `expectConsoleErrors`. Both directions proven to bite |
| PW-80 | Firefox's "Cross-Origin Request Blocked … <url>" for a made-up host (a CSS mask, a font) is dropped; for a real host it counts | ✅ | medium | fixture-kit.spec.ts ("a CSS mask on a made-up host"): the mask is requested and nothing counts, in all three browsers; on a closed local port the failure counts (Firefox: its CORS line too). Proven to bite both ways |
| PW-33 | `fixedTime` option fixes `Date` on every page before navigation | ✅ | medium | fixture-kit.spec.ts:460-466. The page's `today` is `2026-01-15`; this would fail on any other date |
| PW-34 | After `fixedTime`, `page.clock.install()`/`runFor` still drive timers | ✅ | low | fixture-kit.spec.ts:468-474 |
| PW-35 | `fixedTime` keeps timers running without install (docs: "timers keep running") | 👟 | low | Implicit only: the 300 ms timers in the fixture page and loadFixture's frame wait would hang otherwise. Crash-asserted, not named |
| PW-36 | The base test extends the runner's own @playwright/test (no "second copy" in a linked checkout) | ✅ (crash) | high | The playground links the devkit (`node_modules/@keenmate/web-components-devkit -> ..`) and the devkit root has no `@playwright/test`. A bare import or the wrong copy would crash every e2e run. There is no named assertion |

### Spec helpers (src/playwright/fixture-helpers.js, waits.js, keyboard.js, contrast.js, viewports.js)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| PW-37 | `getFixtureUrl`: area → `/test/<area>.html`, query/hash kept, absolute path kept | ✅ | medium | test/kit.test.js:208-212 (5 cases) |
| PW-38 | `loadFixture` waits for `data-fixture-ready`, i.e. late definitions AND `whenSettled()` | ✅ | high | fixture-kit.spec.ts:43-50. `#late` (defined after 300 ms) reads `defined` and `#slow` (settles after 300 ms) reads `settled` immediately after loadFixture |
| PW-39 | `loadFixture` fails with the page's own message on timeout (not a bare timeout) | ✅ | high | fixture-kit.spec.ts:52-54 rejects with `/not ready after 500 ms — waiting for definition of .*pg-never-defined/` |
| PW-40 | `waitForFixtureReady` waits again after a reload | ⚠ | medium | fixture-kit.spec.ts:215-220 asserts `#slow` is `settled` after reload+wait. Probably bites (300 ms settle on a fresh document), but it is weak: nothing asserts that the error path after a reload also fails |
| PW-41 | `getRecordedEvents` filters by name / `currentTarget` (`#id`, `<tag#id>`, `[#document]`) / `target` | ⚠ | medium | fixture-kit.spec.ts:261-263. Name and currentTarget filters are asserted positively. The `target` filter is only asserted negatively (`<span#holder>` → `[]`), which would also pass if `target` filtering returned nothing for everything |
| PW-42 | `getRecordedCalls` (all / by name) | ✅ | medium | fixture-kit.spec.ts:286,303 asserts exact `{ name, args, order }` |
| PW-43 | `getRecordedTimeline` merges events and calls in true order | ✅ | high | fixture-kit.spec.ts:275,288,305 `['call:…','event:…']` |
| PW-44 | `getRecordedSteps` default labels and custom `mapEntry` | ✅ | low | fixture-kit.spec.ts:126-127 |
| PW-45 | `getFocusedElement` follows focus into open shadow roots; null on body | ⚠ | low | Shadow case asserted (fixture-kit.spec.ts:134). The `null` on body/no focus case is not asserted |
| PW-46 | `clearRecordings` empties events, calls and the `-log` pre | ⚠ | medium | Events and log are asserted empty (fixture-kit.spec.ts:238-240). **Calls** clearing is never asserted: :121 clears before any call happens |
| PW-47 | `getLogLines` returns non-empty lines of `<pre data-testid="<area>-log">` | ✅ | low | fixture-kit.spec.ts:237,246,280 |
| PW-48 | `getProperty` / `callMethod` carry Set, File, Map | ✅ | medium | fixture-kit.spec.ts:322-328. Exact array/object values. `callMethod` awaiting an **async** method result is not tested (getLookup is sync) |
| PW-49 | `setProperty` / `setAttribute` await `whenSettled()` (no poll needed after) | ⚠ | medium | fixture-kit.spec.ts:308-320 reads `.pg__label` text right after. The settle-await is only weakly proven: a microtask render finishes before the next CDP round-trip anyway, so removing the `await whenSettled()` would probably still pass. `setAttribute(…, null)` removal is asserted (:318-319) |
| PW-50 | Spec-side `attachEventRecorder` on a Locator or a Page (`document`) | ✅ | medium | fixture-kit.spec.ts:251-259 asserts exact `target`/`currentTarget` for both |
| PW-51 | Spec-side `mapDetail` / `mapArgs` (sent as source) and `returnValue` veto | ✅ | medium | fixture-kit.spec.ts:291-306 (`returned === false`, `args: [1]`, non-enumerable `hidden`) |
| PW-52 | `shouldPrintToLog: false` records without printing; the default prints | ✅ | low | fixture-kit.spec.ts:266-281 |
| PW-53 | Spec-side recorders throw a clear error on a page without the fixture module | ❌ | low | No test runs on a bare page |
| PW-54 | `attachFixtureInitScript` runs before page scripts with `arg`; the page keeps the hooks | ✅ | medium | fixture-kit.spec.ts:60-72 (`readyState: 'loading'`, arg round-trip, `madeByPage`) |
| PW-55 | Clipboard recorder: `writeText` + `execCommand('copy')` fallback recorded, `readText` returns the last text | ✅ | medium | fixture-kit.spec.ts:331-340 |
| PW-56 | Clipboard `shouldFail: true` and `setClipboardFailing(false)` | ✅ | medium | fixture-kit.spec.ts:342-354 (status `failed`, `getClipboardText` null, then `copied`) |
| PW-57 | Clipboard `shouldFail: ['writeText']` fails only that API; a list in `setClipboardFailing` | ✅ | medium | fixture-kit.spec.ts:356-365. `readText` failing (`['readText']`) is not tested |
| PW-58 | Clipboard stubs stay replaceable by a test | ✅ | low | fixture-kit.spec.ts:367-375 |
| PW-59 | `expectUnchanged` holds for the window and fails on the first change | ✅ | high | fixture-kit.spec.ts:74-84. Duration ≥ UNCHANGED_DURATION, and it rejects with the message |
| PW-60 | `expectSettled` polls to the value, then fails if it moves on | ✅ | medium | fixture-kit.spec.ts:100-114 |
| PW-61 | `waitForAnimations` waits for light-DOM and shadow-tree transitions, skips infinite ones | ✅ | medium | fixture-kit.spec.ts:86-98,205-213. Opacity < 1 before, `'1'` after. The infinite spinner sits inside `#fade-host`, so without the filter the test would hang |
| PW-62 | `waitForFrames(page, n)` spans ≥ n frames; the default covers double-rAF | ✅ | low | fixture-kit.spec.ts:182-203 |
| PW-63 | `checkApplePlatform` decides in core's order (components.os > Client Hints > platform > UA) | ✅ | medium | fixture-kit.spec.ts:150-180. Every precedence step is asserted |
| PW-64 | `pressModChord` presses Meta/Control as the page sees it; `getModKeycap` `⌘K`/`Ctrl+K` | ✅ | medium | fixture-kit.spec.ts:137-148. On a Windows/Linux host only the Ctrl branch runs. The ⌘ branch runs only under a mac host |
| PW-65 | `VIEWPORTS` sizes (390×844, 844×390, 768×1024, 1440×1024) | ⚠ | low | Only `desktop` is asserted (through the project viewport, playwright-preset.test.js:43). The others are used by devkit.spec.ts:121 etc., but their values are not asserted |
| PW-66 | `parseColor`: rgb comma/space, `%` alpha, `color(srgb …)`, hex, `transparent`; throws on oklch | ✅ | high | kit.test.js ("colour parsing"): rgb comma / space, `%` alpha, rgba decimal alpha, percent channels, `color(srgb …)`, 3-, 4-, 6- and 8-digit hex, `transparent`, the oklch throw. Proven to bite (long hex read as short, hex alpha ignored, a percent channel read as a number) |
| PW-67 | `getCompositeColor` source-over blending | ✅ | high | kit.test.js:219 (`[127.5,127.5,127.5,1]`) |
| PW-68 | `getContrastRatio` WCAG ratio incl. translucent layers | ✅ | high | kit.test.js:220-223 (21, 4.48, transparent=1). fixture-kit.spec.ts:398-399 |
| PW-69 | `getRelativeLuminance` | ✅ | medium | Through kit.test.js:221 (#777 → 4.48) and fixture-kit.spec.ts:409 |
| PW-70 | `getRgbaColors` resolves oklch / var() / light-dark() inside the element | ✅ | high | fixture-kit.spec.ts:388 (`var(--ring-color)` → `rgba(1, 2, 3, 1)`) and :396-397 (oklch → white) |
| PW-71 | `getRenderedColors` stacks translucent ancestor backgrounds over the canvas (light/dark/given) | ✅ | high | fixture-kit.spec.ts:395 (≈4.0), 402-411 (white canvas, dark canvas luminance < 0.1, `canvasColor`) |
| PW-72 | `getRenderedColors` walks the **flat tree** (slot → shadow host) for backgrounds | ✅ | high | fixture-kit.spec.ts:417: slotted text measures on the blue panel around its slot (not the red host, its DOM parent); shadow text on the host. Dropping either step of the walk fails it. Proven to bite (batch 2). |
| PW-73 | `foregroundProperty` (e.g. `outline-color`) measures a ring/border | ✅ | medium | fixture-kit.spec.ts:378-385 (channels 51/102/229.5 and the ratio) |
| PW-74 | Probe placed next to a childless element (input/img/select) | ❌ | low | No contrast fixture on an `<input>` |

### Fixture module (src/fixtures/index.js), browser side

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| FIX-1 | `markFixtureReady` sets `<html data-fixture-ready>` | ✅ | high | fixture-kit.spec.ts:45 `toHaveAttribute('data-fixture-ready','')` |
| FIX-2 | Waits for custom elements defined late | ✅ | high | fixture-kit.spec.ts:47 (`#late` = `defined`) |
| FIX-3 | Waits for custom elements **inside open shadow roots** to be defined | ❌ | medium | `getDeepElements` recursion has no fixture. If it broke, a component whose shadow tree contains other custom elements would get ready early, and that component's specs would turn flaky |
| FIX-4 | Waits for `whenSettled()` of core elements | ✅ | high | fixture-kit.spec.ts:48 (`#slow` = `settled`) |
| FIX-5 | Skips elements with a `defer` attribute | ✅ (crash) | medium | fixture-kit.spec.ts:49. `#deferred` never settles, so without the skip every fixture-kit test would time out |
| FIX-6 | Then waits two animation frames | ❌ | low | Not observable in any assertion |
| FIX-7 | `shouldAwaitDefinitions: false` / `shouldAwaitSettled: false` | ❌ | medium | No fixture page passes either option. Both are documented (usage.md:205, rulebook) |
| FIX-8 | On timeout sets `data-fixture-error` naming what it waited for | ✅ | high | fixture-kit.spec.ts:52-54 (the "definition of" phase). The "whenSettled() of …" wording is not asserted |
| FIX-9 | `ensureFixtureHooks` keeps a page-made `window.fixture` and adds the lists | ✅ | medium | fixture-kit.spec.ts:71,222-227 (`madeByPage` + events recorded) |
| FIX-10 | Reserved key `events` with a non-array → page error naming the key | ✅ | medium | fixture-kit.spec.ts:56-58 |
| FIX-11 | Reserved keys `calls`, `clipboard` and an enumerable `kit` are also rejected | ⚠ | medium | Only `events` is exercised. Dropping `clipboard` from `reservedListNames` or the `kit` enumerable check would pass every test |
| FIX-12 | `attachEventRecorder` record shape `{ name, target, currentTarget, detail, bubbles, composed, order }` | ✅ | high | fixture-kit.spec.ts ("bubbles / composed flags"): two events with opposite flags → each recorded exactly, `order` increasing; name/target/currentTarget/detail as before. Proven to bite (flags swapped, composed always true) |
| FIX-13 | Prints `name: detail` to the page's `-log` pre (string as is, else JSON) | ✅ | low | fixture-kit.spec.ts:237,280 |
| FIX-14 | `mapDetail`, `logTestId`, `renderLogLine` | ✅ | low | fixture-kit.spec.ts:243-249 |
| FIX-15 | `attachEventRecorder` returns a detach function that stops recording | ❌ | low | Never called in a test |
| FIX-16 | `createCallRecorder` records `{ name, args, order }`, returns the implementation's result | ✅ | medium | fixture-kit.spec.ts:283-289 (`'ABC'`, exact record) |
| FIX-17 | `createCallRecorder` `mapArgs` | ✅ | low | Through the spec-side attachCallRecorder, which forwards to it (PW-51 asserts `args: [1]`) |
| FIX-18 | One `order` counter shared by events and calls | ✅ | high | PW-43 assertions |
| FIX-19 | `mapToSerializable`: Set, Map, File | ✅ | medium | fixture-kit.spec.ts:325-327 |
| FIX-20 | `mapToSerializable`: Error, AbortSignal, Element `<tag#id>`, Node `[#name]`, function, Event, Date, bigint, window | ⚠ | medium | Element (`<div#holder>`) and Node (`[#document]`) are asserted through recorders. Error, AbortSignal, function, Event, Date, bigint and window are never asserted, although usage.md promises them |
| FIX-21 | `mapToSerializable`: `maxDepth` → `[…]`, cycles → `[circular]` | ❌ | medium | Not tested. A cyclic event detail (a controller referencing its element) would throw or hang the recorder if this broke |
| FIX-22 | Module is browser-safe (no `node:` imports in its graph) | ✅ | high | test/kit.test.js:42-56 walks `fixtures/index.js` |
| FIX-23 | `fixtures/style.css` is exported and loadable by fixture pages | ✅ (crash) | low | playground/test/fixture-kit.html:81 imports it through the package specifier. A missing export would break the module and loadFixture would time out. There is no assertion on the styles |

### Peer modules (src/providers/peer-modules-provider.js)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| PEER-1 | `getPlaywright(root)` resolves from the component's node_modules | ✅ | high | test/helpers.test.js:64-73. A fake `@playwright/test` written under a temp root is the one loaded (its nested missing require surfaces) |
| PEER-2 | Missing @playwright/test → "not installed … npm i -D" message | ✅ | medium | helpers.test.js:67 |
| PEER-3 | Only a MODULE_NOT_FOUND **of @playwright/test itself** is rewritten; a broken install keeps its own error | ✅ | medium | helpers.test.js:72 (`code === 'MODULE_NOT_FOUND'` and message names the nested module) |
| PEER-4 | `getPeerModule(root, id)` generic CJS resolution from root | ✅ | medium | Through PEER-1 (getPlaywright is a thin wrapper) |
| PEER-5 | `loadPeerModule(root, id)` imports the ESM peer (vite) from the **component**, not the devkit | ✅ | high | helpers.test.js:85: a stand-in ESM `vite` in a temp root is the one loaded, although the devkit has its own. Proven to bite (batch 2). |
| PEER-6 | `getRunningPlaywright` resolves from the runner script (`process.argv[1]` in node_modules) | ✅ | high | helpers.test.js:92: a workspace — the runner's stand-in `@playwright/test` wins over the working directory's. Proven to bite (batch 2). |
| PEER-7 | `getRunningPlaywright` falls back to cwd when argv[1] isn't in node_modules, or the runner can't resolve it | ✅ | medium | helpers.test.js:92: a runner outside node_modules and an unresolvable runner fall back to the working directory; a broken install's TypeError is rethrown. Proven to bite (batch 2). |
| PEER-8 | `NODE_MODULES_SEGMENT_PATTERN` matches `\` and `/` separators, not look-alikes | ✅ | medium | helpers.test.js:58-62 |

### Public exports (package.json `exports` ↔ `.d.ts`)

| ID | Feature (observable behaviour, one line) | Status | Risk | Evidence (test file:line + what it asserts) or gap |
|---|---|---|---|---|
| EXP-1 | Every runtime export of each typed entry (`.`, `./vite`, `./playwright`, `./fixtures`, `./examples`) is declared in its `.d.ts` | ✅ | high | test/kit.test.js:18-40 (`undeclaredNames` = []) |
| EXP-2 | Every value a `.d.ts` declares exists at runtime | ✅ | high | kit.test.js:34-39 (`missingNames` = []) |
| EXP-3 | `.d.ts` **signatures/types** match the implementation (parameter names, config shapes, return types) | ❌ | medium | Only names are compared. playground/tsconfig.json includes `src` only, so `e2e/*.ts` (the one typed consumer of `/playwright`) is never type-checked: Playwright strips types. A wrong `.d.ts` signature (e.g. `getRecordedEvents` filter type, `attachClipboardRecorder` config) reaches components unseen |
| EXP-4 | Package-specifier resolution of `./playwright`, `./fixtures` (exports map paths correct) | ✅ (crash) | high | Resolved through the linked playground: playground/e2e/fixtures.ts:3 and playwright.config.ts:2 import `@keenmate/web-components-devkit/playwright`, fixture-kit.html:82 imports `/fixtures`. A wrong path breaks the e2e run. kit.test.js imports by file path, so it doesn't test the map |
| EXP-5 | Untyped entries (`./examples/auto`, `./examples/style.css`, `./components.json`, `./package.json`) resolve | 👟 | low | Used by playground pages and the vite plugin. No assertion iterates over the untyped exports and checks the target file exists |
| EXP-6 | The published tarball (`files`) contains every exports target | ✅ | medium | cli-process.test.js ("npm pack ships"): `npm pack --dry-run --json` holds every `exports` target, the bin and the preset's global setup. Proven to bite (batch 4). |

### Top gaps (ranked by risk)

1. ✅ **PW-17: the engine of each default project is never asserted.** If a device name were wrong, firefox/webkit (and touch-webkit) would quietly run Chromium in every component's `test:e2e:all`, and every assertion would stay green. *Test idea:* in playwright-preset.test.js, assert `projects.map(p => p.use.defaultBrowserType)` equals `['chromium','firefox','webkit']`, and the same for touch-chromium/touch-webkit.
2. ✅ **PW-72: `getRenderedColors` has no shadow-DOM or slot fixture.** It is the main reason the helper exists for components, and contrast specs in every component depend on it. *Test idea:* add a fixture with a shadow host whose inner `<span>` is transparent and sits on a dark host background, and a slotted child. Assert that `background` equals the host's colour and not the page canvas.
3. ✅ **PW-27: the page-error guard at load time is unproven.** *Test idea:* add a `?throw-at-load` fixture variant that throws from a page script before `markFixtureReady`. Assert that `pageErrors` contains it, and add a `test.fail()` twin.
4. ✅ **PEER-5 / PEER-6: resolving from the component instead of the devkit is unproven for vite and for the runner.** The devkit root has its own vite, and no test has runner ≠ cwd. *Test idea:* in a temp root, write a fake `vite` package (`export const marker = 'component'`) and assert that `loadPeerModule(root,'vite').marker === 'component'`. For `getRunningPlaywright`, stub `process.argv[1]` to a temp `node_modules/@playwright/test/cli.js` next to a fake package, and assert that the fake is returned even though cwd is elsewhere.
5. **EXP-3: `.d.ts` types are not checked.** Only names are compared, and the playground's e2e is never type-checked. *Test idea:* add `e2e` to a playground `tsconfig.e2e.json`, run `tsc --noEmit` in the test gate, and add a small typed file that calls every helper with its documented config.
6. **FIX-21 / FIX-20: `mapToSerializable` cycles, depth and the Error/AbortSignal/function/Event/Date cases are untested.** A cyclic detail would break the recorders in a component. *Test idea:* add one e2e test that calls `fixture.kit.mapToSerializable` on a cyclic object, a 10-deep object, an Error, an AbortSignal, a function and an Event, then deep-equals the documented outputs.
7. **FIX-3 / FIX-7: shadow-root definitions and the `shouldAwaitDefinitions:false` / `shouldAwaitSettled:false` options are untested.** *Test idea:* add a fixture variant with an undefined element inside a shadow root, defined after 300 ms, and assert it is defined at ready. Add a `?no-await` variant that keeps `pg-never-defined` and assert that ready arrives instead of the error.
8. **FIX-11: only the `events` reserved key is tested.** *Test idea:* parametrise the `?reserved` variant over `calls`, `clipboard` and an enumerable `kit`, and assert each error names its key.
9. **PW-8: webServer object merge is untested** (components override `command`/`port` this way). *Test idea:* `definePlaywrightConfig({ root, webServer: { command: 'x' } })` → assert `command === 'x'`, `url === baseUrl`, `stderr === 'pipe'`.
10. **PW-46 / PW-49 / FIX-12: weak assertions.** `clearRecordings` never clears a recorded call, the whenSettled await in `setProperty` is not proven, and `composed` is only checked as `any(Boolean)`. *Test ideas:* record a call, clear it, and assert `getRecordedCalls` is `[]`. Use a fixture element whose `whenSettled()` resolves after a 200 ms timer, and assert its label right after `setProperty`. Dispatch `{ composed: true }` and `{ composed: false }` events and assert the exact values.
11. ✅ **PW-32 (clarification): there is no automatic `console.error` guard.** Only uncaught exceptions fail a test. If the team expects "console errors fail specs", that is a missing feature, not a missing test. Decide and document it, or add an opt-in guard with a bite test like PW-26.
12. **EXP-6: nothing verifies that the packed tarball contains every exports target.** *Test idea:* run `npm pack --dry-run --json` in a unit test and assert that every `exports` target path is in the file list.
