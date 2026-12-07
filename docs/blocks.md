# Building blocks — demo templates for example pages

The standard layouts of a component's example page, as markup to copy. Every section of an
`examples-*.html` page is one of these, or a few of them stacked: copy the block, rename the ids,
swap the tag and the attributes, keep the structure. The wiring is the kit's (`data-kmwc-*`
attributes, [examples.md → Demo wiring](examples.md#what-the-kit-does-on-a-page)), so none of them
needs a page script.

Each block's live, tested version is a section of the devkit playground's
[`examples-blocks.html`](https://github.com/keenmate/web-components/blob/prod/playground/examples-blocks.html)
(BB01–BB04) or the page named under it. A pattern a second component needs that isn't here
belongs in this list — say so in the devkit, don't invent a local variant.

Names below use a multiselect (`#picker`); every id is the page's to choose, unique per page.

| Block | Use it for |
|---|---|
| [1. A section](#1-a-section) | the frame every example sits in |
| [2. Controls above a demo](#2-controls-above-a-demo) | switches that set the component's attributes |
| [2b. A control panel](#2b-a-control-panel) | many switches, in named columns |
| [3. Actions for a component](#3-actions-for-a-component) | buttons that call its methods |
| [4. A value read-out](#4-a-value-read-out) | showing what it holds |
| [5. A whole demo section](#5-a-whole-demo-section) | 2–4 together, with its event log — most sections |
| [6. Theming controls](#6-theming-controls) | CSS variables the reader can change |
| [7. A container-responsive demo](#7-a-container-responsive-demo) | a component that reacts to its own width |
| [8. A builder page](#8-a-builder-page) | every attribute, the reader's own data, presets, the markup |

First, [the order](#the-order-press-above-watch-below): what the reader presses goes above the
component, what they watch goes below.

## 1. A section

```html
<div class="card">
    <h2>BU04 · Selection limits</h2>
    <p>What the reader should try, in one or two sentences — the attributes as <code>code</code>.</p>
    <kmwc-demo>
        <web-multiselect id="picker" max-selected-count="3"></web-multiselect>
    </kmwc-demo>
</div>
```

- The `<h2>` starts with the page code and the next free number (`BU04 · …`); never renumber
  (rulebook `example-pages.md`).
- `<kmwc-demo>` shows its markup live **and** as the code below it, in tabs: HTML (the component)
  and JS (the shown script). Several scripts? Name each tab: `data-kmwc-show="data"`,
  `data-kmwc-show="on ready"` → **JS · data**, **JS · on ready**. The top-level control panel and `.controls` rows are the page's own
  switches — live, but left out of the code (a reader copies the component, not them);
  `controls-shown` adds a Controls tab where they are the subject, as on the playground's Building
  blocks page. **Hide code** folds the code of every demo, for a page under development.
  Never copy a demo into
  a `.code-block` by hand. A `<script type="module" data-kmwc-show>` inside it runs and is shown.
- A demo script never `await`s at its top level: a built page bundles its module scripts, and a
  top-level `await customElements.whenDefined(…)` holds back the import that defines the element —
  the page works on the dev server and stays blank when built. `whenDefined(…).then(…)` instead.

## 2. Controls above a demo

```html
<kmwc-demo>
    <div class="controls">
        <label><input type="checkbox" id="picker-multiple" value="true" data-kmwc-unchecked="false"
            data-kmwc-attribute="picker:multiple"> <code>multiple</code></label>
        <label><input type="checkbox" id="picker-disabled" data-kmwc-attribute="picker:disabled"> <code>disabled</code></label>
        <select id="picker-mode" aria-label="display-mode" data-kmwc-attribute="picker:display-mode">
            <option value="">default</option>
            <option value="chips">chips</option>
            <option value="count">count</option>
        </select>
        <label>placeholder <input type="text" id="picker-placeholder" value="Pick some" data-kmwc-attribute="picker:placeholder"></label>
    </div>
    <web-multiselect id="picker"></web-multiselect>
</kmwc-demo>
```

- A checkbox without `value` sets a boolean attribute (`disabled=""`) and removes it unchecked.
  For an attribute that takes `"true"` / `"false"` text, give it `value="true"` and
  `data-kmwc-unchecked="false"`.
- An empty field, the empty `<option>` or a radio with `value=""` removes the attribute — the
  component's default shows (an "Auto" radio).
- One control for several components: `data-kmwc-attribute="picker-a, picker-b:presentation"`.
- The control follows the attribute back when the component changes it (a click that toggles it).
- Every control has an `id`: controls persistence (`attachControlsPersistence('<page>')` in the
  page script) remembers the row across reloads.

## 2b. A control panel

Many switches for one component: named columns, framed like a pure-admin card without its fill —
a header with the title and its actions, the columns, a footer with its actions.

```html
<kmwc-demo>
    <div class="control-panel">
        <div class="control-panel__header">
            <h3 class="control-panel__title">Selection &amp; input mode</h3>
            <div class="control-actions">
                <button type="button" class="btn-secondary btn-sm" data-kmwc-reset>Reset</button>
            </div>
        </div>
        <div class="control-row">
            <fieldset class="control-group">
                <legend>Selection</legend>
                <label><input type="checkbox" id="sel-multiple" value="true" data-kmwc-unchecked="false" checked
                    data-kmwc-attribute="picker:multiple"> <code>multiple</code></label>
                <label><input type="checkbox" id="sel-close" value="true" data-kmwc-attribute="picker:close-on-select"> <code>close-on-select</code></label>
            </fieldset>
            <fieldset class="control-group">
                <legend>Field</legend>
                <label><input type="checkbox" id="sel-clear" value="true" data-kmwc-attribute="picker:show-clear"> <code>show-clear</code></label>
                <label><input type="checkbox" id="sel-search" value="true" data-kmwc-unchecked="false" checked
                    data-kmwc-attribute="picker:enable-search"> <code>enable-search</code></label>
            </fieldset>
            <fieldset class="control-group">
                <legend><code>dir</code></legend>
                <label><input type="radio" name="sel-dir" id="sel-dir-ltr" value="ltr" checked data-kmwc-attribute="picker:dir"> ltr</label>
                <label><input type="radio" name="sel-dir" id="sel-dir-rtl" value="rtl" data-kmwc-attribute="picker:dir"> rtl</label>
            </fieldset>
        </div>
        <div class="control-panel__footer">
            <div class="control-actions">
                <button type="button" class="btn-secondary btn-sm" data-kmwc-clear="picker-log">Clear log</button>
            </div>
        </div>
    </div>
    <web-multiselect id="picker"></web-multiselect>
    <div class="log-panel" id="picker-log" data-empty="(nothing yet)" data-kmwc-event-log="picker: change"></div>
</kmwc-demo>
```

- A `<fieldset class="control-group">` per column, its `<legend>` the heading: the headings sit on
  one line, the columns wrap to rows on a narrow screen, and a screen reader announces each group
  by its legend (radios belong in one — `dir` above). Name the columns by what they change.
- **Header**: `.control-panel__title`, then a `.control-actions` with what acts on the switches —
  **Reset** (`data-kmwc-reset` puts every control of the panel back to its markup value; the
  attributes, CSS variables and saved values follow). **Footer**: a `.control-actions` with what
  acts on the demo's output — **Clear log**. Both are optional; the actions sit at the end.
- Buttons that call the component (`open()`, `scrollToIndex()`) are not panel actions: they go in a
  `.controls` row between the panel and the component.
- An attribute that is **on by default** gets `value="true" data-kmwc-unchecked="false"` and starts
  `checked`; one that is off by default just `value="true"`.
- Hairlines, no background; a frame comes from a `.demo-area` around the whole demo.
- Live: the playground's BB04 (a panel with both), BB05, BB06 (web-multiselect's selection & input
  mode).

## The order: press above, watch below

Every demo reads the same way, whatever the component:

controls → actions → **the component** → read-out → log

What the reader **presses** — switches, buttons — goes **above** the component: a component that
opens a dropdown, a picker, a menu or a popover covers whatever is under it the moment it opens,
and the buttons that open it would be the first to go. What the reader **watches** — the read-out,
the log — goes **below**, where results are expected. (Near the end of a page a dropdown may open
upwards, or cover the log while it's open; that's the browser's call, not the page's.)

Two components side by side: one `.field-row field-row--align-end` with a `.field-grow` column
each — its actions, its label, the component. `--align-end` lines the components up even when one
column's buttons wrap to a second row. The read-out and the log follow the row:

```html
<div class="field-row field-row--align-end">
    <div class="field-grow">
        <div class="controls">
            <button type="button" data-kmwc-call="picker: open(); scrollToIndex(55)"><code>open()</code> + <code>scrollToIndex(55)</code></button>
        </div>
        <label for="picker">60 options</label>
        <web-multiselect id="picker"></web-multiselect>
    </div>
    <div class="field-grow">
        <div class="controls">
            <button type="button" data-kmwc-call="picker-virtual: open(); scrollToIndex(250)"><code>open()</code> + <code>scrollToIndex(250)</code></button>
            <button type="button" data-kmwc-call="picker-virtual: open(); scrollToIndex(499)"><code>open()</code> + <code>scrollToIndex(499)</code> (last)</button>
        </div>
        <label for="picker-virtual">500 options, virtual scroll</label>
        <web-multiselect id="picker-virtual" enable-virtual-scroll="true"></web-multiselect>
    </div>
</div>
<div class="log-panel" id="pickers-log" data-empty="(nothing yet)" data-kmwc-event-log="picker: change"></div>
```

The playground's Building blocks page shows it on an in-box component (BB02–BB04) and on two
multiselects (BB05).

## 3. Actions for a component

```html
<kmwc-demo>
    <div class="controls">
        <button type="button" data-kmwc-call="picker: open(); scrollToValue('item-40')"><code>open()</code> + <code>scrollToValue('item-40')</code></button>
        <button type="button" data-kmwc-call="picker: clear()"><code>clear()</code></button>
        <button type="button" data-kmwc-call="picker: getSelected()" data-kmwc-call-output="picker-result"><code>getSelected()</code></button>
    </div>
    <web-multiselect id="picker" value='["item-25"]'></web-multiselect>
    <div class="output">
        <div class="output-label">Result:</div>
        <pre id="picker-result">(press getSelected())</pre>
    </div>
</kmwc-demo>
```

- Steps run in order, each awaited: `open()` has finished before the scroll.
- `property = value` sets a property: `data-kmwc-call="picker: value = ['item-3']"`.
- Arguments are literals — numbers, `true` / `false` / `null`, `'single'` or `"double"` quoted
  strings, JSON arrays and objects — or `#<id>`: that control's value at the click (a checkbox:
  `true` / `false`; a radio: its group's checked value; a number or range: a number; else the
  text). Something computed beyond that is a page script's job.
- `data-kmwc-call-output` naming a `.log-panel` adds a line per click — the call as it ran and
  its result — instead of replacing a `<pre>`:

```html
<kmwc-demo>
    <div class="controls">
        <label>block <select id="picker-block"><option>nearest</option><option>center</option><option>start</option></select></label>
        <label><input type="checkbox" id="picker-highlight" checked> <code>shouldHighlight</code></label>
    </div>
    <div class="controls">
        <button type="button" data-kmwc-call='picker: open(); scrollToValue("item-40", { "block": #picker-block, "shouldHighlight": #picker-highlight })'
            data-kmwc-call-output="picker-calls"><code>scrollToValue('item-40', …)</code></button>
        <button type="button" data-kmwc-call='picker: open(); scrollToIndex(55, { "block": #picker-block })'
            data-kmwc-call-output="picker-calls"><code>scrollToIndex(55, …)</code></button>
    </div>
    <web-multiselect id="picker"></web-multiselect>
    <div class="log-panel" id="picker-calls" data-empty="Calls and their results show here"></div>
</kmwc-demo>
```

- The label names the call (`<code>open()</code>`), so the reader knows what the button does.

## 4. A value read-out

```html
<kmwc-demo>
    <web-multiselect id="picker"></web-multiselect>
    <div class="output">
        <div class="output-label">selectedValue:</div>
        <pre data-kmwc-value-readout="picker" data-kmwc-property="selectedValue" data-kmwc-event="change"></pre>
    </div>
</kmwc-demo>
```

- Shows the property (default `value`) as JSON, at first, after each named event (default
  `change`) and after a `data-kmwc-call` on the element — a method that fires no event
  (`search('an')`) still shows in a `searchTerm` read-out. Something derived (a summary of two
  properties) stays a page script.

## 5. A whole demo section

```html
<div class="card">
    <h2>BU05 · Picking and reading back</h2>
    <p>Switch the mode, pick a few, jump — the read-out and the log follow.</p>
    <kmwc-demo>
        <div class="control-panel">
            <div class="control-panel__header">
                <h3 class="control-panel__title">Settings</h3>
                <div class="control-actions">
                    <button type="button" class="btn-secondary btn-sm" data-kmwc-reset>Reset</button>
                </div>
            </div>
            <div class="control-row">
                <fieldset class="control-group">
                    <legend>Selection</legend>
                    <label><input type="checkbox" id="bu05-multiple" value="true" data-kmwc-unchecked="false"
                        data-kmwc-attribute="bu05-picker:multiple"> <code>multiple</code></label>
                </fieldset>
            </div>
            <div class="control-panel__footer">
                <div class="control-actions">
                    <button type="button" class="btn-secondary btn-sm" data-kmwc-clear="bu05-log">Clear log</button>
                </div>
            </div>
        </div>
        <div class="controls">
            <button type="button" data-kmwc-call="bu05-picker: open(); scrollToIndex(40)"><code>open()</code> + <code>scrollToIndex(40)</code></button>
        </div>
        <web-multiselect id="bu05-picker"></web-multiselect>
        <div class="output">
            <div class="output-label">value:</div>
            <pre data-kmwc-value-readout="bu05-picker"></pre>
        </div>
        <div class="log-panel" id="bu05-log" data-empty="(nothing yet)" data-kmwc-event-log="bu05-picker: change"></div>
    </kmwc-demo>
</div>
```

The control panel (Reset in its header, Clear log in its footer), the buttons that call the
component, the component, then what it reports. Live: the playground's BB04.

- The log: one line per event, its name and its `detail` as JSON
  (`data-kmwc-event-log="<id>: change, open, close"`). `data-empty` is shown while it's empty;
  `.log-panel--dark` for a console look.
- Clear log is a panel action — the footer of the control panel, never a loose button. A demo
  with no switches still gets a panel, with only the footer.
- A line the page writes itself (a computed summary) goes through `appendLogLine()` from
  `@keenmate/web-components-devkit/examples` — never an `innerHTML` template.

## 6. Theming controls

```html
<kmwc-demo>
    <div class="control-panel">
        <div class="control-panel__header">
            <h3 class="control-panel__title">Theme</h3>
            <div class="control-actions">
                <button type="button" class="btn-secondary btn-sm" data-kmwc-css-variables-reset>Reset</button>
            </div>
        </div>
        <div class="controls">
            <label>gap <input type="range" id="picker-gap" min="0" max="24" value="4"
                data-kmwc-css-variable="--ms-chip-gap" data-kmwc-css-unit="px" data-kmwc-css-target="#picker"></label>
            <output for="picker-gap"></output>
            <label>accent <input type="color" id="picker-accent" value="#3b82f6" data-kmwc-css-start-is-default
                data-kmwc-css-variable="--ms-accent-color" data-kmwc-css-target="#picker"></label>
        </div>
    </div>
    <web-multiselect id="picker"></web-multiselect>
    <pre class="log-panel" data-kmwc-css-variables-readout></pre>
</kmwc-demo>
```

- `data-kmwc-css-variables-reset` puts the variables back (and unloads a loaded font); for a panel
  of attribute switches, `data-kmwc-reset`.
- Live in the playground's `examples-widgets.html` (WG04 · CSS-variable sliders and readout).
- The read-out lists what the controls set as CSS — the reader copies it into their stylesheet.

## 7. A container-responsive demo

```html
<kmwc-demo>
    <div class="width-readout" data-kmwc-width-readout="picker" data-kmwc-narrow-below="360">picker box: <strong>—</strong></div>
    <div class="resize-frame" style="--kmwc-resize-frame-width: 640px">
        <web-multiselect id="picker"></web-multiselect>
    </div>
</kmwc-demo>
```

- The reader drags the frame's corner; the component reacts to *its* box while the window stays.
- Live in the playground's `examples-widgets.html` (WG11 · A resize frame and its width readout).

## 8. A builder page

One page per component, `examples-builder.html` (`kmwc new` writes it): every attribute in a
property grid generated from the component's Custom Elements Manifest — its type, default and
description — beside the live component, a box for the reader's own data, presets, and the
markup to copy.

```html
<div class="card">
    <h2>BL01 · The builder</h2>
    <p>Every attribute of <code>&lt;web-multiselect&gt;</code> …</p>
    <div id="builder">
        <web-multiselect id="builder-demo" value-member="value" display-value-member="label"></web-multiselect>
        <div class="log-panel" id="builder-log" data-empty="(nothing yet)" data-kmwc-event-log="builder-demo: change"></div>
    </div>
</div>

<script type="module">
    import { attachBuilder } from '@keenmate/web-components-devkit/examples';

    attachBuilder(document.getElementById('builder'), {
        groups: [
            { title: 'Behaviour', attributes: ['multiple', 'enable-search', 'close-on-select'], isOpen: true },
            { title: 'Badges', attributes: ['badges-display-mode', 'badges-position'] },
        ],
        excludedAttributes: ['defer', 'name'],
        cssVariables: ['--ms-rem', '--ms-accent-color'],
        data: [{ property: 'options', label: 'Options', value: DEMO_OPTIONS }],
        getMarkupNotes: (attributes) =>
            attributes['selected-order'] === 'custom' ? ['selected-order="custom" needs element.selectedOrderCompareCallback'] : [],
    });
</script>
```

- **The manifest is the one source.** No table of attribute names, types, defaults or descriptions
  on the page — they come from `custom-elements.json` (`npm run analyze` after changing one). A
  type becomes its control: `boolean` a checkbox, `'a' | 'b'` a select, `number` a number field,
  `string` a text field, anything else (an object, an array) a JSON box. A value equal to the
  default writes no attribute; a boolean that's off by default is written bare (`disabled`), one
  that's on by default `="false"` — what the component itself reflects.
- **The page says what a manifest can't**: the groups (an attribute in none goes in "Other
  attributes"), what to leave out, which CSS variables to offer, the demo data, notes for the
  copied markup. A name the manifest doesn't have is refused, naming it — the config can't drift.
- **The container's children are the preview**: the component, and anything that shows what it
  does (a log, a read-out — blocks 4 and 5). Callbacks the demo needs (`beforeAddCallback`) are
  set on the element by the page's script.
- **The reader's own data**: a JSON box per `data` entry — type, paste, drop a `.json` file or
  Load file. A mistake is shown and the component keeps the last good data.
- **The filter** matches by words, in any order: `pg accent` finds `--pg-accent-color`, as does
  `accent pg` or `pgaccent`; the description counts too.
- **Presets** are kept in the browser per component (Save / Delete by name), and travel as a
  JSON file (Export / Import; "with data" decides whether the data goes along). What the reader
  builds is saved as they go, so a reload keeps it; Reset goes back to the page.
- Live: the playground's `examples-builder.html` (BL01).
