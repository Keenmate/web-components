# Usage — `<web-playground>`

## Attributes / properties

Every input works as an HTML attribute **and** a JS property (core input
table, `ATTRIBUTE_TABLE` in `src/web-component.ts`).

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `label` | `label` | `string` | `"Hello from web-playground"` | Text shown inside the component. |
| `active` | `isActive` | `boolean` (`bool-default-false`: present = true, `"false"` = false) | `false` | Whether the component is in its active (pressed) state. |
| `toggle-count` | `toggleCount` | `number` (integer ≥ 0) | `0` | How many times it was toggled: counts up with each click (reflected), shown by `labels.toggleCount`. |
| `labels` | `labels` | `object` (JSON in the attribute) | — | UI strings, see [Labels](#labels). |
| — | `translateCallback` | `({ component, key, template, params, locale }) => string \| null` | — | This element's translation hook, asked for every key `labels` did not set, before the page-wide one. |
| `locale` | `locale` | `string \| null` | page locale | BCP-47 locale for the labels' numbers; unset = `window.components.locale`, else the browser. |
| `custom-styles` | `customStyles` | `string \| null` | — | Extra CSS for this instance's shadow root, after the page-wide `window.components['web-playground'].customStyles`. |
| — | `getCustomStylesCallback` | `(ctx) => string \| null` | — | Computed custom CSS; wins over `custom-styles`. |

## Events

| Event | `detail` (`PlaygroundEventDetail`) | Property twin | When |
|---|---|---|---|
| `change` | `{ isActive: boolean, toggleCount: number }` | `onChange` | The active state was toggled by the user. Bubbles, composed, not cancelable. |

```js
const el = document.querySelector('web-playground');
el.addEventListener('change', (event) => console.log(event.detail.isActive));
el.onChange = (event) => console.log(event.detail.isActive); // same event, property form
```

## Labels

Every UI string goes through core `/locale` (`DEFAULT_LABELS` in `src/types.ts`). Per key: the
instance `labels` (short `labels.on` or full `web-playground.labels.on`) → the element's `translateCallback` →
the page-wide `window.components.locale` (its `translateCallback`, then its `labels` dictionary) →
English. `{ctx.label}` / `{ctx.count}` read the text's context; a number is formatted for the locale.

| Key | Default | Where |
|---|---|---|
| `labels.on` / `labels.off` | `On` / `Off` | the state after the label |
| `tooltips.on` / `tooltips.off` | `Switched on — click to switch off` / `Switched off — click to switch on` | the button's tooltip (follows a translated `labels.on` / `labels.off` when it isn't set itself) |
| `labels.toggleCount` | `Toggles: {ctx.count}` | the counter |

```js
el.labels = { 'labels.on': 'Zapnuto', 'labels.off': 'Vypnuto' };
window.components.locale = { locale: 'cs-CZ', labels: { 'web-playground.labels.toggleCount': 'Přepnuto: {ctx.count}×' } };
```

`examples-localization.html` shows every way, live.

## Slots / children

None.

## Methods

None beyond the core `BlissElement` API (`setProperties()`, `batch()`, `whenSettled()`).

## Lifecycle notes

The element builds its shadow DOM on first connect; attribute and property
changes are batched into one update per microtask (`await el.whenSettled()`
before reading rendered state in tests).

## Editor integration

The package ships a Custom Elements Manifest plus VS Code custom data. Add to
`.vscode/settings.json` for attribute autocomplete in HTML:

```json
{
  "html.customData": ["./node_modules/@keenmate/web-playground/vscode.html-custom-data.json"],
  "css.customData": ["./node_modules/@keenmate/web-playground/vscode.css-custom-data.json"]
}
```

JetBrains IDEs pick up `web-types.json` automatically.
