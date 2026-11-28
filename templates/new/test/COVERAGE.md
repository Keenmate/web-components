# Test coverage

What the e2e suite covers (rulebook testing.md). One row per feature: `✓` covered, `△` partial,
`✗` none.

| Feature | Status | Spec | Fixture |
|---|---|---|---|
| Label, attribute changes, active state and `change` event | ✓ | `e2e/smoke.spec.ts` | `test/fixture.html` |
| Dark-mode signals (page, theme-source, per-instance, color-scheme, `--base-*`) | ✓ | `e2e/dark-mode.spec.ts` | `test/dark-mode.html` |
