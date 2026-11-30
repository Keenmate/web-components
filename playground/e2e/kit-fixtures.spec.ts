import { test, expect, loadFixture, getRecordedEvents } from './fixtures';
import { FONT_LINK_LOAD_EVENT } from '../../src/examples/constants.js';

// The examples kit's page tools on test/*.html fixture pages. The built examples site has no
// fixtures, so the "built" project ignores this spec (playwright.config.ts).

test.describe('examples kit on fixture pages', () => {
  test('CSS-variable controls: an empty value removes the variable; a font link loads, fills its family input and is announced', async ({ page }) => {
    await loadFixture(page, 'css-variables');
    // WebKit re-serializes a custom property's quotes as double quotes: compare with single ones.
    const getRootVariable = (name: string) =>
      page.evaluate((name) => document.documentElement.style.getPropertyValue(name), name).then((value) => value.replaceAll('"', "'"));
    // No target: the variable goes on :root; the start value applies.
    expect(await getRootVariable('--cv-size')).toBe('1.4');
    await page.locator('#cv-number').fill('');
    expect(await getRootVariable('--cv-size')).toBe('');
    await expect(page.locator('#cv-readout')).not.toContainText('--cv-size');

    // A pasted <link> tag: its href loads, the family input is filled, the page hears it.
    await page.route('https://fonts.example.test/**', (route) => route.fulfill({ contentType: 'text/css', body: '/* font */' }));
    await page.locator('#cv-font-link').fill('<link href="https://fonts.example.test/css2?family=Fira+Sans:wght@400" rel="stylesheet">');
    await page.locator('#cv-font-load').click();
    await expect(page.locator('#kmwc-font-link')).toHaveAttribute('href', 'https://fonts.example.test/css2?family=Fira+Sans:wght@400');
    await expect(page.locator('#cv-family')).toHaveValue("'Fira Sans', sans-serif");
    expect(await getRootVariable('--cv-font-family')).toBe("'Fira Sans', sans-serif");
    expect((await getRecordedEvents(page, FONT_LINK_LOAD_EVENT)).map((event) => event.detail)).toEqual([{ url: 'https://fonts.example.test/css2?family=Fira+Sans:wght@400', fontFamily: "'Fira Sans', sans-serif" }]);

    // Reset: every control back to its start value, the font unloaded and announced as gone.
    await page.locator('#cv-reset').click();
    await expect(page.locator('#cv-number')).toHaveValue('1.4');
    expect(await getRootVariable('--cv-size')).toBe('1.4');
    await expect(page.locator('#kmwc-font-link')).toHaveCount(0);
    await expect(page.locator('#cv-font-link')).toHaveValue('');
    expect(await getRootVariable('--cv-font-family')).toBe('');
    expect((await getRecordedEvents(page, FONT_LINK_LOAD_EVENT)).at(-1)?.detail).toEqual({ url: '', fontFamily: '' });
  });

  test('CSS-variable controls: a radio group sets the checked radio\'s value; an empty one removes it', async ({ page }) => {
    await loadFixture(page, 'css-variables');
    const getMotion = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--cv-motion'));
    // The checked radio is the empty "default": the unchecked ones (applied after it) don't override it.
    expect(await getMotion()).toBe('');
    await page.locator('#cv-motion-smooth').check();
    expect(await getMotion()).toBe('smooth');
    await expect(page.locator('#cv-readout')).toContainText('--cv-motion: smooth;');
    await page.locator('#cv-motion-default').check();
    expect(await getMotion()).toBe('');
    await expect(page.locator('#cv-readout')).not.toContainText('--cv-motion');
  });

  test('CSS-variable controls: a start-is-default control stays unset until changed, and Reset unsets it again', async ({ page }) => {
    await loadFixture(page, 'css-variables');
    const getAccent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--cv-accent'));
    // A colour input can't be empty: its start value only shows the default, so the theme keeps working.
    expect(await getAccent()).toBe('');
    await expect(page.locator('#cv-accent-value')).toHaveText('#3b82f6');
    await expect(page.locator('#cv-readout')).not.toContainText('--cv-accent');
    await page.locator('#cv-accent').fill('#ff0000');
    expect(await getAccent()).toBe('#ff0000');
    await expect(page.locator('#cv-readout')).toContainText('--cv-accent: #ff0000;');
    await page.locator('#cv-reset').click();
    expect(await getAccent()).toBe('');
    await expect(page.locator('#cv-accent')).toHaveValue('#3b82f6');
    await expect(page.locator('#cv-readout')).not.toContainText('--cv-accent');
  });

  test('a value readout shows the property as JSON at first and after each event', async ({ page }) => {
    await loadFixture(page, 'css-variables');
    await expect(page.locator('#cv-value')).toHaveText('"first"');
    await page.locator('#cv-source').fill('second');
    await expect(page.locator('#cv-value')).toHaveText('"second"');
  });

  test('CSS-variable controls survive a reload through controls persistence', async ({ page }) => {
    await loadFixture(page, 'css-variables');
    await page.locator('#cv-gap').fill('24');
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--cv-gap'))).toBe('24px');
    await loadFixture(page, 'css-variables');
    await expect(page.locator('#cv-gap')).toHaveValue('24');
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--cv-gap'))).toBe('24px');
    await expect(page.locator('#cv-gap-value')).toHaveText('24px');
    await page.evaluate(() => (window as any).fixture.controlsPersistence.clear());
  });

  test('test fixtures stay bare (no kit injected)', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await expect(page.locator('#subject .pg__label')).toHaveText('fixture');
    expect(await page.evaluate(() => window.__KMWC__)).toBeUndefined();
    await expect(page.locator('.kmwc-chapter-nav')).toHaveCount(0);
    await expect(page.locator('.kmwc-theme-switch')).toHaveCount(0);
  });
});
