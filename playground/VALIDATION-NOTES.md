# Validation notes

Rulebook checks (`npx kmwc doctor`) that fail for a reason the check can't see. Each entry says why,
and when to drop it.

## C-CA-11 — the devkit's own specs open example pages

The playground is the devkit's test bed, not a component: what it tests is the examples kit (chapter
nav, copy links, theme switch, spotlight, page composer), and the kit exists only on example pages.
So `devkit.spec.ts` (and the coverage run over it) opens `examples-*.html` on purpose. The
component itself is tested the way the rule asks — on the `test/` fixture pages (`smoke.spec.ts`,
`fixture-kit.spec.ts`, `kit-fixtures.spec.ts`), with `examples.spec.ts` as the smoke over the site.

A repo made by `kmwc new` passes C-CA-11 as generated. Keep this note for as long as the playground
tests the kit.
