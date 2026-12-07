import { test, expect } from './fixtures';

// Smoke over the example site — the only spec that opens examples-*.html (rulebook C-CA-11).
// Behaviour is asserted on the test/ fixture pages; here every page loads and the component renders.
// Uncaught page errors fail the test through the base test.
// (The scaffold's spec, `kmwc new`; the playground adds the kit pages that host no component.)
const PAGES = ['examples-basic', 'examples-localization', 'examples-blocks', 'examples-builder', 'examples-devkit', 'examples-forms', 'examples-tables', 'examples-theming', 'examples-widgets'];
const PAGES_WITHOUT_COMPONENT = ['examples-forms', 'examples-tables'];

test('the hub links every example page', async ({ page }) => {
  await page.goto('/');
  for (const name of PAGES) await expect(page.locator(`.kmwc-index__card[href="${name}.html"]`)).toHaveCount(1);
  await expect(page.locator('.kmwc-index__card')).toHaveCount(PAGES.length);
});

for (const name of PAGES) {
  test(`${name}.html renders without console errors`, async ({ page, consoleMessages }) => {
    await page.goto(`/${name}.html`);
    if (PAGES_WITHOUT_COMPONENT.includes(name)) await expect(page.locator('.container > .card').first()).toBeVisible();
    else await expect(page.locator('web-playground .pg__root').first()).toBeVisible();
    expect(consoleMessages.filter((message) => message.type === 'error')).toEqual([]);
  });
}

// The shared localization page: each toggle changes the strings read back from the shadow roots.
test('examples-localization.html: every toggle changes the shown text', async ({ page }) => {
  await page.goto('/examples-localization.html');
  const readout = (section: string) => page.locator(`#${section}-out`);
  await expect(readout('lo01')).toContainText('state "Vypnuto"');

  await page.locator('#lo01-labels').uncheck();
  await expect(readout('lo01')).not.toContainText('Vypnuto');
  await page.locator('#lo02-dictionary').check();
  await expect(readout('lo02')).toContainText('state "Vypnuto"');
  await page.locator('#lo03-page').check();
  await expect(readout('lo03')).toContainText('#lo03-callback: state "Zapnuté"');
  await page.locator('#lo03-own').check();
  await expect(readout('lo03')).toContainText('#lo03-callback: state "Eingeschaltet"');
  await expect(readout('lo03')).toContainText('#lo03-labels: state "Instance wins"');
  await page.locator('#lo04-caption').check();
  await expect(readout('lo04')).toContainText('title "Vypnuto"');
  await page.locator('input[name="lo05-element-locale"][value="de"]').check();
  await expect(readout('lo05')).toContainText('1.234.567');
  await expect(readout('lo06')).toContainText('markup: Off for <b>&lt;i&gt;Ann&lt;/i&gt;</b>');
  await page.locator('#lo06-escape').check();
  await expect(readout('lo06')).toContainText('markup: Off for &lt;b&gt;');
});
