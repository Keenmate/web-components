# Bliss alignment plan — kmwc

Plan for bringing the `kmwc` CLI (`src/cli/`) in line with the Bliss Framework layers, in the same
shape as `pure-admin-cli/docs/bliss-alignment-plan.md`. Based on the review done 2026-12-01. Not
published with the package (excluded in `package.json#files`).

Standards: `layers-of-application.md`, `claude/architecture-patterns.md` (feature folders, "let it
crash", no provider-to-provider calls), `general-naming-conventions.md`,
`coding-guidelines-javascript/naming-conventions.md`.

Scope: `src/cli/` and what only the CLI uses. The kit (`src/examples/`), `/vite`, `/playwright` and
`/fixtures` are libraries with public entry points; they keep their layout.

## Where we are

- **Bugs, exit codes:** aligned. `process.exit` only in `kmwc.js`; 0 OK, 1 errors, 2 usage; a
  malformed JSON file throws (missing → null); help never runs a command.
- **Error handling:** ten `catch` blocks, each deliberate and commented (an invalid selector, a
  malformed URL escape, browser storage, the `execCommand` fallback). One to revisit:
  `vite/chapter-index.js` drops a page that fails to compose without saying so.
- **Naming:** aligned by audit group 5 (2026-12-01) — verbs, `CHECK_NAMES`, constants, `--directory`.
  Left: command modules export `run`; the command table lives in `kmwc.js`.
- **Layers:** partly. `helpers/` is the side layer. Providers exist but aren't named or separated:
  `registry.js`, `config.js`, `rulebook.js`, `helpers/npm.js`, `helpers/peer-modules.js`, and the
  file writes inside `sync` / `new`. There are no managers:
  - `commands/new.js` (354 lines) does intake, asks npm / the registry / the rulebook, renders the
    scaffold, writes the registry and calls `sync`'s `run()` — a command calling a command.
  - `commands/doctor.js` is a manager in practice (`DOCTOR_STEPS`), but each check in `checks/`
    reads files, decides and writes the finding's message in one function.
  - `registry.js` reads sibling checkouts' files (`getSiblingCheckoutRoot`) — registry and file
    work in one provider.
- **CLI surface:** no `--version`, no `--llm` reference, help is one usage line per command (no
  grouping, no examples), no "did you mean".

## Target structure

As built in phases 2–5 (2026-12-01). The providers, the config manager and mapper serve the whole
devkit — the Vite and Playwright presets read the config too — so they sit in `src/`, not under
`src/cli/`.

```
src/
  index.js / index.d.ts            # public entry (`.`): getKmwcConfig, generateBuildDefines
  managers/config-manager.js       # asks the providers, maps package.json#kmwc → the resolved config
  mappers/config-mappers.js        # the config's defaults and shape (pure)
  providers/
    registry-provider.js           # components.json: entries, port blocks, adding an entry
    rulebook-provider.js           # where the rulebook is, its suites (run, FAILs), its prefix table
    component-files-provider.js    # a component repo's files: checkouts, read, write, git-ignored, installed packages
    devkit-provider.js             # the devkit's own files: package.json, templates, README, kit CSS
    npm-provider.js                # npm view / dist-tags / pack
    peer-modules-provider.js       # vite / playwright from the component
    browser-provider.js            # a Chromium for check-pages / social-image
    dev-server-provider.js         # the component's Vite dev server
  helpers/                         # side layer: text, html, css, url, template, file-system, version-helpers
  constants.js
  cli/
    kmwc.js                        # I/O: parse args, route, the ONE catch + exit code
    args.js                        # the flag parser
    command-definitions.js         # every command and flag (phase 1)
    help.js                        # global / command help, --llm, did-you-mean (phase 1)
    features/
      components/                  # `kmwc new` — named after what it manages, not the verb
        components-commands.js     #   I/O: flags → request, prints the result and the next steps
        components-manager.js      #   intake → scaffold → sync → register
        components-mappers.js      #   the new package.json (pure)
        scaffold-provider.js       #   renders templates/new (+ new-minimal)
      sync/        sync-commands.js, sync-manager.js (the plan + syncComponentFiles)
      doctor/      doctor-commands.js, doctor-manager.js (DOCTOR_STEPS, the check context),
                   checks/ (one module per area; findings.js is the result model)
      pages/       check-pages-commands.js, pages-manager.js, page-reports-provider.js, pages-constants.js
      variables/   check-vars-commands.js
      release/     check-release-commands.js, social-image-commands.js
      catalogue/   readme-commands.js
      ports/       ports-commands.js
```

### Providers vs helpers in kmwc

`layers-of-application.md` → "Provider or helper? It depends on the app's business". kmwc's business
is **component repos**: their files, `package.json#kmwc`, the registry, the rulebook. So:

- writing a component's generated files (`Dockerfile`, `CLAUDE.md` block, the scaffold) is a
  provider — `component-files-provider`, `scaffold-provider`;
- `getFilesRecursive`, `getFirstExistingFile`, `getNearestAncestorPath` stay helpers (generic plumbing);
- asking npm is a provider (`npm-provider`); comparing two versions is a helper.

Providers use helpers and never call each other. A manager combines them: the components manager
asks the registry provider for a port block and the rulebook provider for the prefix, then tells
the scaffold provider what to write.

## Phases

Each phase is one commit (or a few) on `prod`, all inside 1.0.0-rc20 — the run-up to the 1.0.0
major. After every step: `npm test`, `npm run test:e2e`, `cd playground && npx kmwc doctor`,
`npx kmwc sync --check`; after phases 3 and 4 also `kmwc new` into a scratch folder (full and
`--minimal`) and doctor it.

### Phase 1: Command definitions and help

1. `command-definitions.js`: every command with `description`, `group` (create / check / maintain /
   release), `args`, `flags` (`{ name, value?, description }`), `examples`. The parser takes its
   booleans / values from it; `kmwc.js` keeps routing and the one catch.
2. `help.js`:
   - global help grouped by `group`, one line per command, examples under each command's help;
   - `--version` / `-V` → `kmwc v<devkit version>`; the version in the help header and in each
     command's first line (`kmwc doctor — @keenmate/web-x (devkit 1.0.0-rc20)`);
   - `--llm` → a plain-text reference generated from the definitions, plus a hand-written CONCEPTS
     part (`package.json#kmwc` keys, the registry and port blocks, the rulebook and
     VALIDATION-NOTES, what doctor checks, env vars `KMWC_RULEBOOK_PATH` / `KMWC_BASH` /
     `KMWC_DEBUG`, exit codes). Follow pure-admin-cli's `--llm` layout once its review settles it.
   - unknown command or flag → `Did you mean …?` (never runs the suggestion).
3. Unit tests: help lists every command; `--llm` names every command and flag (it can't drift);
   `--version` matches package.json.

### Phase 2: Error handling

1. `vite/chapter-index.js`: a page that fails to compose is reported (a console warning with the
   page and the reason), not dropped silently.
2. Re-check every `catch` against "let it crash": a fallback only on the one condition it's for.
3. Lower code never prints: the `ℹ`/`✓` lines in `sync` / `new` come back to the command as data.

### Phase 3: Shared providers and helpers (no behaviour change)

1. `registry-provider` (from `registry.js`); `getSiblingCheckoutRoot`'s file check moves to
   `component-files-provider`, so the registry provider only knows components.json.
2. `rulebook-provider`: `rulebook.js`, the prefix table (now in `commands/new.js`), running a suite
   (now in `checks/rulebook-suites.js`).
3. `npm-provider` (from `helpers/npm.js`); `parseVersion` / `compareVersions` → `version-helpers`.
4. `peer-modules-provider`, `browser-provider` (Chromium launch, shared by check-pages and
   social-image).
5. `component-files-provider`: the writes in `sync`, `new`, `readme`, `social-image`.
6. Public entries point at the new modules directly — no re-exporting shims.

### Phase 4: Managers, so commands stop calling commands

1. `components-manager`: intake (prefix, port block, npm name), scaffold, register, then the sync
   manager — `new` no longer calls `sync`'s `run()`.
2. `sync-manager` (was `sync-plan.js`): the plan; `sync` and doctor's generated-files check both use it.
3. `doctor-manager`: the steps; checks return verdicts (`{ level, checkName, …data }`), and
   `findings.js` turns them into messages and fix hints (`--json` may change with it).
4. `pages-manager` for check-pages (serve → load → report), returning reports for the command to print.

### Phase 5: Folder moves and renames

- Move files into the target layout; tests follow (`test/` mirrors `src/cli/features/…`).
- Command modules export plain verbs (`sync`, `doctor`, `checkPages`, `create` for `new`) instead of
  `run`; the definitions map command names to them.
- Update `CLAUDE.md` "Layout", `README.md` "Repository layout" and `docs/cli.md`.

## Status (2026-12-01)

- Phase 2 — done (8c4a371). Phase 3 — done (93db3af). Phase 4 — done (56345a0). Phase 5 — done
  (moves, providers for every read and write in src/cli; docs follow).
- Phase 1 — done (2026-12-04), in pure-admin-cli's shape (its `refactor/bliss-alignment` branch:
  lib/command-definitions.js, lib/help.js, the did-you-mean in lib/cli.js). Differences: kmwc keeps
  exit code 2 for a usage error (pure-admin-cli: 0 / 1 only); each command parses only its own
  flags (pure-admin-cli parses every defined flag everywhere); did-you-mean covers flags too and
  names a match only when it is the one name ≤ 1 edit away; `group` and `examples` per command.
  Dropped (user, 2026-12-05): the plain-verb rename of each command module's `run` (the routing
  table in kmwc.js already names every command) and the version in each command's first line
  (noise in every doctor run; `kmwc --version` prints it).
- Not done on purpose: doctor checks keep writing their own message and fix hint (a finding is
  data, like a validation result — a verdict/renderer split would double every check for no
  behaviour); tests stay grouped by area (config, sync, cli, checks, doctor, commands, vite, kit,
  helpers) rather than mirroring the folders.

## Compatibility: none owed

Nobody outside Keenmate uses the devkit (user, 2026-12-01), so anything may break — entry points,
exports, command names, flags, `doctor --json`, generated files — when the result is better. What a
break costs is ours: the component repos follow on their devkit bump, so each break gets a CHANGELOG
entry (Changed / Removed) and a line in the rc's upgrade guide (`release-notes/`).

## Decisions (2026-12-01)

1. **Same shape as pure-admin-cli:** feature folders, `*-commands.js` / `*-manager.js` /
   `*-provider.js`, shared providers and helpers; plural names for countable nouns
   (`components-manager`, `component-files-provider`), singular for one external system
   (`npm-provider`, `rulebook-provider`).
2. **`kmwc new` is the `components` feature** — named after what it manages.
3. **Release:** inside 1.0.0-rc20, toward the 1.0.0 major.
4. **CLI surface** (`--version`, `--llm`, help layout) follows pure-admin-cli once its review lands;
   both CLIs should read alike.
5. **No compatibility kept** — see "Compatibility: none owed". `src/config.js` need not stay a
   re-exporting entry; the public entries can be reshaped to the new layout.
