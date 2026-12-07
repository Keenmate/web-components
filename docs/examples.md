# Examples kit

What the devkit puts on every example page, and the page vocabulary it styles. How it
looks — the tokens, the repo colours, dark mode — is in [theming.md](theming.md); its
keyboard and screen-reader behaviour in [accessibility.md](accessibility.md); what a page
script can import in [usage.md](usage.md).

The plugin injects the kit into every **root-level** `*.html` page. Pages under
`test/` (Playwright fixtures) are left alone, and any page can opt out with
`<html data-kmwc="off">`.

## Fragment pages — no copied boilerplate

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
| `<kmwc-demo>markup</kmwc-demo>` | the markup live **and** as code of exactly that markup (copy button included) — a snippet can't drift from its demo. `<script data-kmwc-show>` inside runs and is shown too. The code is tabbed, one tab visible: **HTML** (the component — everything but the top-level controls) and **JS** (each shown script — `data-kmwc-show="setup"` names its tab **JS · setup**, unnamed ones are numbered when there are several); **Hide code** collapses every demo's code, remembered in the browser. The top-level `.control-panel`s and `.controls` rows are the page's own switches: live, but not in the code — `controls-shown` adds them as a **Controls** tab, for a page about the controls themselves. Attributes: `preview-class`, `markup-hidden`, `code-hidden`, `controls-shown`. The code is syntax-highlighted at build time |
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

Highlighting is [Shiki](https://shiki.style) at build time (and on each dev
request), so pages load no highlighter; its colours are kit tokens
([theming.md](theming.md#code-colours)).

## What the kit does on a page

- **Styles** live in `@layer kmwc`, so any unlayered rule beats them
  regardless of order (and the layered reset can never clobber a component);
  their tokens are in [theming.md](theming.md). The page vocabulary is
  unchanged from the old shared CSS — `.card`, `.example-section`, `.controls`,
  `.demo-area`, `.demo-card`, `.code-block`, `.note(.info|.success|.warning|.danger)`,
  `.grid`/`.card-grid`, `.reference-table` (+ `.table-*` modifiers), `.log-panel`, `.pill`,
  `.status-dot`, `.control-group`, the theming control panel (`.controls-header`, `.control-section`, `.section-desc`), buttons (every `<button>`; `.btn-secondary`, `.btn-outline`,
  `.btn-danger`, `.btn-ghost`, sizes `.btn-sm` and `.btn-icon` — `kmwc-native` opts one out), `<kbd>` keys and `<mark>` search matches (the spotlight's look),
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
- **CSS-variable controls:** an input with `data-kmwc-css-variable="--ms-gap"` sets that
  variable on every `input` / `change` — on `:root`, or on what `data-kmwc-css-target`
  selects — with `data-kmwc-css-unit` appended; an empty value removes it (the component's
  default shows); in a radio group the checked radio decides. The markup's start value applies on load — unless the
  control carries `data-kmwc-css-start-is-default` (a colour input, which can't be empty, showing the
  component's default): then the variable stays unset until the reader changes it, and Reset unsets it again. A persisted value
  (`attachControlsPersistence`) is restored on reload the same way. `<output for="<input id>">` shows the value,
  `<pre data-kmwc-css-variables-readout>` lists everything the controls set as CSS, and a
  `data-kmwc-css-variables-reset` button puts each control back to its start value (and unloads a loaded font). For a
  typography demo, `<input data-kmwc-font-link="<family input id>">` takes a pasted stylesheet
  URL or `<link>` tag: on change (or a `data-kmwc-font-link-load="<input id>"` button) it loads
  the font, fills the family input and dispatches `kmwc-font-link-load` on `document`
  (`detail: { url, fontFamily }`) for a component that imports the font into its shadow root.

  ```html
  <input id="gap" type="range" min="0" max="32" value="8"
         data-kmwc-css-variable="--ms-gap" data-kmwc-css-unit="px" data-kmwc-css-target="#demo">
  <output for="gap"></output>
  <pre class="log-panel" data-kmwc-css-variables-readout></pre>
  <button type="button" class="btn-secondary" data-kmwc-css-variables-reset>Reset</button>
  ```
- **Value readout:** `<pre data-kmwc-value-readout="picker" data-kmwc-property="selectedValue">`
  shows that element's property (default `value`) as pretty-printed JSON, at first and after
  each of its `data-kmwc-event`s (space-separated, default `change`). A readout that shows
  something derived (a summary object, two properties) stays the page's own script.
- **Demo wiring** — what a page used to write a script for, as attributes (each value starts with
  the target element's id and a colon). [blocks.md](blocks.md) has the layouts built from them, as
  templates to copy.
  - `data-kmwc-call="picker: open(); scrollToIndex(55)"` on a button runs the steps in order on
    the element, each awaited — `method(args)` or `property = value`, arguments as literals
    (numbers, `true` / `false` / `null`, quoted strings, JSON) or `#<id>`, a control's value at
    the click (`scrollToValue('7212', { "block": #scroll-block })`).
    `data-kmwc-call-output="<id>"` shows the last result there; a `.log-panel` gets a line per
    click instead (the call as it ran, and its result). The element's value readouts re-read
    after the call (`search('an')` shows in a `searchTerm` readout).
  - `data-kmwc-attribute="picker:display-mode"` on an input / select / checkbox / radio sets that
    attribute at once and on every change (the ones controls persistence replays too), and
    follows it back when the component changes it. A checkbox sets a boolean attribute, or its
    `value`; unchecked it removes it, or sets `data-kmwc-unchecked`'s value (`multiple="false"`).
    An empty value removes the attribute (a radio's too). Several ids before the colon
    (`"picker-a, picker-b:presentation"`) set it on each.
  - `data-kmwc-event-log="picker: change, open"` on a `.log-panel` logs each event with its
    `detail`; `data-kmwc-clear="<id>"` on a button empties that element.
  - `data-kmwc-reset` on a button puts every control of its `.control-panel` (or of the element
    whose id it names) back to its markup value and fires `input` / `change`, so the attributes,
    CSS variables and saved values follow — the Reset in a control panel's header.

- **The builder** — `attachBuilder(container, config)` turns a container with the component in it
  into a builder page: a property grid generated from the component's Custom Elements Manifest
  (`virtual:kmwc-manifest`, from `package.json#customElements`), JSON boxes for the reader's own
  data, presets in localStorage (save, delete, export, import), Reset and the markup to copy.
  [blocks.md → 8](blocks.md#8-a-builder-page) has the page and the config.

  A mistake (no such element or method, a step that isn't a call) is reported as a page error
  naming the attribute, so `kmwc check-pages` and the e2e guard catch it. What stays a page
  script: logic of the demo itself — computing a value, a callback the component calls.

  ```html
  <div class="controls">
      <label><input type="checkbox" id="multiple" data-kmwc-attribute="picker:multiple" data-kmwc-unchecked="false" value="true"> multiple</label>
      <button type="button" data-kmwc-call="picker: open(); scrollToValue('item-40')">Jump to item 40</button>
      <div class="control-actions"><button type="button" class="btn-secondary btn-sm" data-kmwc-clear="picker-log">Clear log</button></div>
  </div>
  <web-multiselect id="picker"></web-multiselect>
  <div class="log-panel" id="picker-log" data-empty="(nothing yet)" data-kmwc-event-log="picker: change, open, close"></div>
  ```
- **Resize frame:** a container-responsive demo goes in a `.resize-frame` — a dashed box
  the reader drags narrower or wider by its bottom-right handle, so the component reacts
  to *its* box while the window stays the same. It starts at
  `--kmwc-resize-frame-width` (default 520px, never wider than the space available, so a
  phone isn't pushed sideways); `--kmwc-resize-frame-min-width` defaults to 200px. A
  `.width-readout` with `data-kmwc-width-readout="<id>"` shows the live border-box width
  of that element (empty: of the frame it sits in) in its `<strong>`;
  `data-kmwc-narrow-below="360"` turns it to the warning tone under the component's own
  threshold. No page script: the kit observes it (`attachWidthReadouts()`).

  ```html
  <div class="width-readout" data-kmwc-width-readout="picker" data-kmwc-narrow-below="360">picker box: <strong>—</strong></div>
  <div class="resize-frame" style="--kmwc-resize-frame-width: 640px">
      <web-multiselect id="picker" collapse-badges-below="360"></web-multiselect>
  </div>
  ```
- **Theme switch** (top right) cycles light → dark → auto
  ([theming.md](theming.md#dark-mode)).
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
  see *Developing the devkit* in the [README](../README.md#developing-the-devkit).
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
