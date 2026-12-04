# Theming

How an example site looks, and how it follows a theme. The kit's styles live in
`src/examples/css/`; every value comes from a `--kmwc-*` token in `tokens.css`.

## Layer

All kit CSS is in `@layer kmwc`. Any unlayered rule on a page beats it regardless of
order, and the layered reset can never clobber a component. Feature files read only
`--kmwc-*` tokens; colour literals live in `tokens.css` alone (a unit test checks both).

## Tokens and the `--base-*` taxonomy

The kit uses the rulebook's two-layer model (`base-variables.md`): every `--kmwc-*`
token reads the cross-component `--base-*` hook first, with a `light-dark()` fallback.

- A theme from `@keenmate/theme-designer` (or Pure Admin, or any host that sets
  `--base-*` on `:root`) restyles the demo page **and** the component together — every
  example page demonstrates cross-component theming.
- With no `--base-*` set, the page still looks right in light and in dark.

Fallbacks are the contract's own (`@keenmate/base-css-variables`), so a page looks the same
with and without it; `npm run check:contract` enforces that. Unlike a component's
variables, page tokens live on `:root` — the page is the scope here. The kit never sets a
`--base-*` variable, so a component on an example page keeps its own defaults.

Form controls (text fields, selects, checkboxes, radios, switches, ranges) read the
`--base-input-*` / `--base-checkbox-*` / `--base-icon-check` part of the contract;
inputs, selects and buttons share `--kmwc-control-height`.

## Repo colours

Each repo's colour pair lives in the devkit's `components.json` (`accent`:
`[start, end]`, one per repo, never shared — a unit test checks it, and white text on
both ends at WCAG 3:1). The Vite plugin injects it as `--kmwc-accent-color` /
`--kmwc-accent-end-color`; it is the header gradient, the accent of every control and
the link-preview card's gradient. `kmwc.theme` in a component's `package.json` still
overrides it, but doctor warns: drop it and let the registry decide. After a colour,
title or tagline change, run `kmwc social-image` again.

## Dark mode

The theme switch (top right) cycles light → dark → auto and sets `data-theme` on
`<html>`; `tokens.css` turns that into `color-scheme` (`light`, `dark`, `light dark`).
Components on the page inherit `color-scheme`, and core reads the same `data-theme` as the
page signal and mirrors it onto each host as `data-context-theme` (rulebook `color-scheme.md`),
so every example page is a dark-mode smoke test of its component. A page that sets
`window.components.theme = 'dark' | 'light'` forces its components there: that beats the page
signal, so the switch then flips only the kit (`'auto'` hands the components back to it). The
switch never sets `window.components.theme` itself — it would override every `theme-source`
demo on the page. The plugin inlines a script in `<head>` that
applies the saved choice before first paint, so a reload never flashes light.
`setTheme()` / `getSavedTheme()` (`/examples`) drive it from a page.

Page CSS with a hard-coded colour stays put when the kit turns dark; `kmwc doctor`
warns about it (fixed colours on purpose: `<style data-kmwc-fixed-colors>`, or a
`/* kmwc-fixed-colors: why */` comment before one rule).

## Code colours

Code is highlighted at build time by [Shiki](https://shiki.style) with a theme that maps
TextMate scopes onto the kit's `--kmwc-code-*` tokens (`keyword`, `string`, `function`,
`property`, `type`, `tag`, `comment`) — no colour is baked into a page. The code surface
is dark in both themes, and each colour is at least 4.5:1 on it.

## Focus and layers

- `--kmwc-accent-text-color` is the accent as text, lines and focus rings: its hue with the
  lightness clamped (≥ L 0.75 on dark, ≤ L 0.5 on light), so any repo accent stays readable;
  fills keep `--kmwc-accent-color` under `--kmwc-text-color-on-accent`.
- `--kmwc-focus-ring` is the keyboard focus ring of the kit's own buttons;
  `--kmwc-focused-outline` (from `--base-focused-outline`) marks the focused row of a list.
- `--kmwc-z-index-chrome` puts the chapter nav, theme switch and spotlight trigger just
  under `--base-z-modal-backdrop`, so every core overlay (a phone sheet, a modal, a
  dropdown) covers them; the spotlight dialog takes the modal tier,
  `--kmwc-z-index-spotlight` (`--base-z-modal`).
