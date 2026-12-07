import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, attachClipboardRecorder, getClipboardText } from './fixtures';

// The builder (src/examples/builder.js) on examples-builder.html: the grid generated from
// custom-elements.json, the attributes it writes, the data boxes, presets and the markup.
// Runs against the dev server and the built site (the manifest is bundled there).

const openBuilder = async (page: Page) => {
  await attachClipboardRecorder(page);
  await page.goto('/examples-builder.html');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.kmwc-builder__properties')).toBeVisible();
};
const getRow = (page: Page, name: string) => page.locator('.kmwc-builder__row').filter({ has: page.locator(`.kmwc-builder__name > code`, { hasText: new RegExp(`^${name}$`) }) });
const getControl = (page: Page, name: string) => getRow(page, name).locator('input, select, textarea').first();
const component = (page: Page) => page.locator('#pg-demo');
const markup = (page: Page) => page.locator('.kmwc-builder__markup pre');

test.describe('builder', () => {
  test('the grid comes from the manifest: the page groups, the rest in Other, excluded left out, CSS variables offered', async ({ page }) => {
    await openBuilder(page);
    const groups = page.locator('.kmwc-builder__group');
    await expect(groups.locator('summary')).toHaveText(['Content2', 'Look2', 'Other attributes1', 'CSS variables3']);
    await expect(groups.nth(0)).toHaveAttribute('open', '');
    await expect(groups.nth(1)).not.toHaveAttribute('open');
    await expect(getRow(page, 'defer')).toHaveCount(0);
    // Each manifest type has its control; defaults from the manifest.
    await expect(getControl(page, 'active')).toHaveAttribute('type', 'checkbox');
    await expect(getControl(page, 'motion').locator('option')).toHaveText(['auto', 'none', 'snappy', 'smooth']);
    await expect(getControl(page, 'responsive')).toHaveJSProperty('localName', 'textarea');
    await expect(getRow(page, 'label')).toContainText("default Hello from web-playground");
    // The description, behind the i.
    const description = getRow(page, 'active').locator('.kmwc-builder__description');
    await expect(description).toBeHidden();
    await getRow(page, 'active').getByRole('button', { name: 'About active' }).click();
    await expect(description).toBeVisible();
    await expect(getRow(page, 'active').getByRole('button', { name: 'About active' })).toHaveAttribute('aria-expanded', 'true');
  });

  test('a control writes what core reflects, the markup keeps what differs from the default, the element changing it moves the control', async ({ page }) => {
    await openBuilder(page);
    await expect(markup(page)).toContainText('<web-playground\n    label="Built here">');
    await getControl(page, 'active').check();
    await expect(component(page)).toHaveAttribute('active', '');
    await expect(getRow(page, 'active')).toHaveClass(/kmwc-builder__row--changed/);
    await expect(markup(page)).toContainText('label="Built here"\n    active>');
    await page.locator('.kmwc-builder__group').nth(1).locator('summary').click();
    await getControl(page, 'motion').selectOption('none');
    await expect(component(page)).toHaveAttribute('motion', 'none');
    await getControl(page, 'motion').selectOption('auto');
    await expect(component(page)).not.toHaveAttribute('motion');
    // The default text writes no attribute: the component falls back to it.
    await getControl(page, 'label').fill('Hello from web-playground');
    await expect(component(page)).not.toHaveAttribute('label');
    await expect(markup(page)).not.toContainText('label=');
    // The component toggles itself (a click it reflects): the checkbox follows.
    await component(page).click();
    await expect(component(page)).not.toHaveAttribute('active');
    await expect(getControl(page, 'active')).not.toBeChecked();
    // A CSS variable goes on the element's style and into the markup.
    await page.locator('.kmwc-builder__group').nth(3).locator('summary').click();
    await getControl(page, '--pg-rem').fill('12px');
    await expect(component(page)).toHaveAttribute('style', /--pg-rem: 12px/);
    await expect(markup(page)).toContainText('style="--pg-rem: 12px"');
    // Copy hands the markup to the clipboard.
    await page.locator('.kmwc-builder__markup').getByRole('button', { name: 'Copy' }).click();
    await expect.poll(() => getClipboardText(page)).toBe(await markup(page).textContent());
  });

  test('the filter keeps the rows that match by name or description, and their groups', async ({ page }) => {
    await openBuilder(page);
    await page.getByRole('searchbox', { name: 'Filter properties' }).fill('motion');
    await expect(page.locator('.kmwc-builder__row:visible .kmwc-builder__name > code')).toHaveText(['motion']);
    await expect(page.locator('.kmwc-builder__group:visible summary')).toHaveText(['Look2']);
    // By words, not one substring: "pg accent" finds --pg-accent-color.
    await page.getByRole('searchbox', { name: 'Filter properties' }).fill('accent pg');
    await expect(page.locator('.kmwc-builder__row:visible .kmwc-builder__name > code')).toHaveText(['--pg-accent-color']);
    await page.getByRole('searchbox', { name: 'Filter properties' }).fill('');
    await expect(page.locator('.kmwc-builder__group:visible')).toHaveCount(4);
    await expect(page.locator('.kmwc-builder__group').nth(1)).not.toHaveAttribute('open');
  });

  test('own data: typed JSON is applied, a mistake is shown and the last good data stays; a file loads', async ({ page }) => {
    await openBuilder(page);
    const dataBox = page.getByLabel('Demo data — demoData');
    const dataStatus = page.locator('.kmwc-builder__data-field .kmwc-builder__status');
    await expect(dataStatus).toHaveText('✓ 2 item(s) applied');
    await expect.poll(() => component(page).evaluate((element: HTMLElement & { demoData?: unknown }) => element.demoData)).toEqual([{ id: 1, name: 'First' }, { id: 2, name: 'Second' }]);
    await dataBox.fill('[{"id": 3}');
    await expect(dataStatus).toContainText('✗');
    await expect(dataBox).toHaveAttribute('aria-invalid', 'true');
    await expect.poll(() => component(page).evaluate((element: HTMLElement & { demoData?: unknown[] }) => element.demoData?.length)).toBe(2);
    await dataBox.fill('[{"id": 3}]');
    await expect(dataStatus).toHaveText('✓ 1 item(s) applied');
    await expect(dataBox).not.toHaveAttribute('aria-invalid');
    await page.locator('.kmwc-builder__data-field input[type="file"]').setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from('[1, 2, 3]') });
    await expect(dataStatus).toHaveText('✓ 3 item(s) applied');
    await expect(dataBox).toHaveValue('[1, 2, 3]');
  });

  test('presets: save, load, delete; what the reader built survives a reload; Reset goes back to the page', async ({ page }) => {
    await openBuilder(page);
    await getControl(page, 'active').check();
    await page.getByLabel('Demo data — demoData').fill('[{"id": 9}]');
    await page.getByRole('textbox', { name: 'Preset name' }).fill('Mine');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.kmwc-builder > .kmwc-builder__status')).toHaveText('Saved “Mine”.');
    await expect(page.getByLabel('Preset', { exact: true })).toHaveValue('Mine');

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(getControl(page, 'active')).not.toBeChecked();
    await expect(component(page)).not.toHaveAttribute('active');
    await expect(page.getByLabel('Demo data — demoData')).toHaveValue(/"First"/);

    await page.getByLabel('Preset', { exact: true }).selectOption('Mine');
    await expect(getControl(page, 'active')).toBeChecked();
    await expect(component(page)).toHaveAttribute('active', '');
    await expect(page.getByLabel('Demo data — demoData')).toHaveValue('[{"id": 9}]');

    // The autosave: a reload keeps it (after the typing delay).
    await getControl(page, 'label').fill('Kept');
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((key) => localStorage.getItem(key)!.includes('"Kept"')))).toBe(true);
    await page.reload();
    await expect(getControl(page, 'label')).toHaveValue('Kept');
    await expect(component(page)).toHaveAttribute('label', 'Kept');
    await expect(page.getByLabel('Preset', { exact: true }).locator('option')).toHaveText(['(no preset)', 'Mine']);

    await page.getByLabel('Preset', { exact: true }).selectOption('Mine');
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByLabel('Preset', { exact: true }).locator('option')).toHaveText(['(no preset)']);
    await page.evaluate(() => localStorage.clear());
  });

  test('export and import: a preset file round-trips; another component’s file or a broken one is refused', async ({ page }) => {
    await openBuilder(page);
    await getControl(page, 'active').check();
    await page.getByRole('textbox', { name: 'Preset name' }).fill('Shared one');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('web-playground-shared-one.json');
    const presetText = readFileSync((await download.path())!, 'utf8');
    const preset = JSON.parse(presetText);
    expect([preset.format, preset.tagName, preset.name, preset.attributes.active]).toEqual(['kmwc-builder-preset', 'web-playground', 'Shared one', true]);
    expect(preset.data.demoData).toContain('"First"');

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(getControl(page, 'active')).not.toBeChecked();
    const importInput = page.locator('.kmwc-builder__toolbar input[type="file"]');
    await importInput.setInputFiles({ name: 'shared.json', mimeType: 'application/json', buffer: Buffer.from(presetText) });
    await expect(getControl(page, 'active')).toBeChecked();
    await expect(page.getByRole('textbox', { name: 'Preset name' })).toHaveValue('Shared one');
    const status = page.locator('.kmwc-builder > .kmwc-builder__status');
    await expect(status).toHaveText('Imported “Shared one” — Save to keep it as a preset.');

    await importInput.setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...preset, tagName: 'web-other' })) });
    await expect(status).toHaveText('✗ other.json: a preset for <web-other>, not <web-playground>');
    await expect(status).toHaveClass(/kmwc-builder__status--error/);
    await importInput.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{') });
    await expect(status).toContainText('✗ broken.json: not JSON');
    await page.evaluate(() => localStorage.clear());
  });

  test('a page config naming an attribute the manifest lacks is refused, naming it', async ({ page }) => {
    await openBuilder(page);
    const message = await page.evaluate(async () => {
      const { attachBuilder } = await import('/@id/@keenmate/web-components-devkit/examples').catch(() => ({ attachBuilder: null }));
      if (!attachBuilder) return 'skipped';
      const container = document.createElement('div');
      container.append(document.createElement('web-playground'));
      document.body.append(container);
      return attachBuilder(container, { groups: [{ title: 'G', attributes: ['no-such-attribute'] }] }).then(
        () => 'attached',
        (error: Error) => error.message
      );
    });
    test.skip(message === 'skipped', 'the built site has no module path to import the kit from');
    expect(message).toBe("kmwc: the builder names what <web-playground>'s manifest doesn't have: no-such-attribute");
  });
});
