import { test, expect } from './fixtures';

// Smoke over the example site — the only spec that opens examples-*.html (rulebook C-CA-11).
// Behaviour is asserted on the test/ fixture pages; here every page loads and the component renders.
// Uncaught page errors and console errors fail the test through the base test.
const PAGES = ['examples-basic', 'examples-theming', 'examples-localization', 'examples-builder'];

test('the hub links every example page', async ({ page }) => {
  await page.goto('/');
  for (const name of PAGES) await expect(page.locator(`.kmwc-index__card[href="${name}.html"]`)).toHaveCount(1);
  await expect(page.locator('.kmwc-index__card')).toHaveCount(PAGES.length);
});

for (const name of PAGES) {
  test(`${name}.html renders without console errors`, async ({ page, consoleMessages }) => {
    await page.goto(`/${name}.html`);
    await expect(page.locator('{{TAG}} .{{PREFIX}}__root').first()).toBeVisible();
    expect(consoleMessages.filter((message) => message.type === 'error')).toEqual([]);
  });
}
