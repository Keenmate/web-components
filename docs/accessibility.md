# Accessibility

What the examples kit's own controls do for keyboard, screen-reader and reduced-motion
users. A component's accessibility is its own docs' business; the kit only adds the page
chrome around it. Every icon the kit draws is `aria-hidden="true"` and `focusable="false"`.

## Keyboard

| Where | Keys |
|---|---|
| Anywhere | **Ctrl/⌘+K** toggles the spotlight (⌘ on Apple, Ctrl elsewhere, no other modifier; the physical K works on a non-Latin layout). Not during an IME composition; a page handler that calls `preventDefault()` keeps the key for itself |
| Spotlight | **↑ / ↓** move (and wrap), **PgUp / PgDn** move 8, **Home / End**, **Enter** jumps to the chapter, **Ctrl/⌘+Enter** opens it in a new tab, **Esc** closes. Tab never leaves the dialog |
| Chapter nav | **Enter / Space** on the toggle opens it, **Tab** walks the chapter links, **Esc** closes it and puts focus back on the toggle; a click outside closes it |
| Copy-link, Copy, theme switch | ordinary buttons: **Enter / Space** |
| Short chapter links | `page.html#th07` (or `#th7`, or a heading slug) scrolls to that chapter on arrival and on every hash change |

## ARIA roles and states

- **Spotlight** — `role="dialog"` with `aria-modal="true"` and `aria-label="Search chapters"`.
  The input is a `role="combobox"` (`aria-autocomplete="list"`, `aria-expanded`,
  `aria-controls` → the results); the results are a `role="listbox"` of `role="option"`
  rows, grouped per page in `role="group"` sections labelled with the page title. The
  active row is `aria-selected="true"` and the input's `aria-activedescendant` points at it,
  so focus stays in the input while the active row changes. A polite live region
  announces the number of results after every keystroke. The trigger button's label
  names the shortcut (`Search chapters (Ctrl+K)`).
- **Chapter nav** — the toggle has `aria-expanded` and `aria-controls` → the panel, a
  `<nav>` labelled "On this page" (or "Examples" on the index, where it lists pages).
- **Copy-link** — each button is labelled "Copy link to this section"; after a click its
  title says whether the link was copied, and a polite live region announces "Copied to the
  clipboard" (or that the copy failed and how to copy by hand).
- **Theme switch** — its label is the current theme ("Dark theme (click to switch)").
- **Tables that stack on a phone** — `display: block` drops table semantics in Safari, so
  the kit sets `role="table"`, `rowgroup`, `row`, `columnheader`, `rowheader` and `cell`
  explicitly, and copies each column header onto its cells as `data-label`.
- **Form controls** — a switch is `<input type="checkbox" role="switch">`; the kit only
  styles native controls, so their semantics are the browser's.

## Focus

- Opening the spotlight focuses its input; closing returns focus to the element that had it
  before — through open shadow roots, so a component's inner input gets it back, not its
  host. From the phone sheet's close button, Tab goes back to the input.
- The results list is not a tab stop, and pressing a row doesn't move focus out of the
  input (the click still follows the link).
- Every kit button shows `--kmwc-focus-ring` on `:focus-visible`
  ([theming.md](theming.md#focus-and-layers)).

## Motion

With `prefers-reduced-motion: reduce` the page scrolls without smoothing, the chapter nav
opens without a transition, and the spotlight opens and closes without its animations.
On a phone the spotlight is a full-screen sheet that also closes at once.

## Contrast

The code colours are at least 4.5:1 on the code surface in both themes, and each repo's
accent pair carries white text at 3:1 or more (a unit test checks the registry). See
[theming.md](theming.md).
