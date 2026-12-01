// This component's own helpers (rulebook testing.md "Layout"): its locators, opening it, its data.
// A helper two specs share lives here; a helper any component could use belongs in the devkit.
import type { Page } from '@playwright/test';

/** The root inside the component with `id`. */
export const getRoot = (page: Page, id: string) => page.locator(`#${id} .{{PREFIX}}__root`);
