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

## Playwright preset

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

## `/examples` — what a page script can import

The kit mounts itself on every example page (see [examples.md](examples.md)); a page
imports from `@keenmate/web-components-devkit/examples` only for the opt-in parts or to
drive a part by hand. Types: `src/examples/index.d.ts`.

| Export | Does |
|---|---|
| `attachControlsPersistence(pageId, root?)` | saves the `.controls` inputs / selects to localStorage and restores them on reload through the page's own listeners; returns `{ clear() }` |
| `renderExamplesIndex({ pages, title?, tagline?, links?, containerElement? })` | the landing page: header, cards, footer, cross-page chapter nav |
| `appendLogLine(panel, { name, detail?, variant?, time? })` | one `.log-line` in a `.log-panel`; `variant` = `info` \| `success` \| `warning` \| `danger` |
| `mapToEscapedHtml(value)` | escape `& < > " '` — whenever a page builds markup from data |
| `mountExamplesKit()` | remount the page-level parts after sections were rendered late (after a fetch) |
| `mountChapterNav(navConfig?)`, `mountSpotlight()`, `mountThemeSwitch()`, `mountPageFooter()` | one part on its own; each returns a handle with `unmount()` (null when it renders nothing) |
| `attachChapterLinks()`, `scrollToChapterHash(hash?)` | short chapter links (`#th07`, `#th7`, a heading slug) |
| `attachCopyLinks()`, `copyText(text)`, `getSectionUrl(sectionId, canonicalOrigin?)` | the copy-link buttons and the clipboard they use |
| `attachDemoCopyButtons(root?)`, `attachStackedTables(root?)`, `renderVersionBadges(root?)` | Copy buttons, phone-stacked tables, version badges |
| `attachCssVariableControls(root?)`, `renderCssVariablesText()` | the `data-kmwc-css-variable` controls, their readout, reset and font link (mounted automatically) |
| `attachValueReadouts(root?)`, `renderValueText(value)` | `<pre data-kmwc-value-readout>` kept on an element's property (mounted automatically) |
| `attachWidthReadouts(root?)` | keep every `.width-readout[data-kmwc-width-readout]` on the live width of what it measures (mounted automatically; call it for readouts added later) |
| `setTheme(theme)`, `getSavedTheme()` | `light` \| `dark` \| `auto` on `<html data-theme>`, remembered |
| `searchChapters(chapters, query)`, `hasMatchingField(fields, needle)`, `renderHighlightedText(text, needle)` | the spotlight's search (core's standard search: accents and case ignored) |
| `ensureSectionAnchors()`, `generateSlug()`, `getHeadingLabel()`, `getChapterCode()`, `mapToCodeKey()`, `findSectionByHash()` | the one section / slug algorithm the nav, copy-links and spotlight share |
| `getPageConfig()`, `attachDomReadyHandler(handler)` | the injected page config (with defaults off the plugin); run once the DOM is parsed |
| `*_CLASSES`, `*_SELECTOR`, `THEMES`, … | every class, selector and key the kit emits or reads |
