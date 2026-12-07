import { test, expect, loadFixture, getRecordedEvents, expectPageErrors } from './fixtures';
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

  test('demo wiring: a call button waits for the element and each awaited step; its result shows; the log lists the events', async ({ page }) => {
    await loadFixture(page, 'demo-wiring');
    // Clicked before kmwc-probe is defined; open() resolves on a later task — scrollToIndex() throws if it ran first.
    await page.locator('#dw-jump').click();
    await expect(page.locator('#dw-log .log-line')).toHaveCount(2);
    expect(await page.evaluate(() => (document.getElementById('probe') as any).calls)).toEqual(['open', 'scrollToIndex:55']);
    await expect(page.locator('#dw-log .log-line').nth(0)).toContainText('open');
    await expect(page.locator('#dw-log .log-line').nth(1)).toContainText('"index": 55');

    await page.locator('#dw-read').click();
    await expect(page.locator('#dw-output')).toHaveText(JSON.stringify(['a', { b: 1 }], null, 2));
    await expect(page.locator('#dw-note')).toHaveText('undefined');
    await page.locator('#dw-set').click();
    await expect.poll(() => page.evaluate(() => (document.getElementById('probe') as any).note)).toBe('set by a call');
    // A readout of the element re-reads after a call on it — no event of the component needed.
    await expect(page.locator('#dw-note')).toHaveText('"set by a call"');

    await page.locator('#dw-clear').click();
    await expect(page.locator('#dw-log .log-line')).toHaveCount(0);

    // Markup added later works without a remount (one document listener).
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<button type="button" id="dw-late" data-kmwc-call="probe: scrollToIndex(3)">late</button>`));
    await page.locator('#dw-late').click();
    await expect(page.locator('#dw-log .log-line')).toHaveCount(1);
  });

  test('demo wiring: a call that names no method fails loudly with the attribute text', async ({ page, pageErrors }) => {
    await loadFixture(page, 'demo-wiring');
    await page.locator('#dw-broken').click();
    await expectPageErrors(pageErrors, [/data-kmwc-call="probe: noSuchMethod\(\)" — #probe has no method noSuchMethod\(\)/]);
  });

  test('demo wiring: #id arguments read the controls at the click; a log-panel output gets the call and its result; a missing control is named', async ({ page, pageErrors }) => {
    await loadFixture(page, 'demo-wiring');
    const getCalls = () => page.evaluate(() => (document.getElementById('probe') as any).calls.filter((call: string) => call.startsWith('reveal')));
    await page.locator('#dw-reveal').click();
    await expect(page.locator('#dw-call-log .log-line')).toHaveCount(1);
    expect(await getCalls()).toEqual(['reveal:7:{"block":"start","shouldHighlight":true,"speed":"slow"}']);
    await expect(page.locator('#dw-call-log .log-line')).toContainText('reveal(7, {"block":"start","shouldHighlight":true,"speed":"slow"})');
    await expect(page.locator('#dw-call-log .log-line')).toContainText('true');

    // Changed controls are read at the next click: a number, a select, an unchecked box, the radio group's checked one.
    await page.locator('#dw-index').fill('42');
    await page.locator('#dw-block').selectOption('center');
    await page.locator('#dw-highlight').uncheck();
    await page.locator('#dw-speed-fast').check();
    await page.locator('#dw-reveal').click();
    await expect(page.locator('#dw-call-log .log-line')).toHaveCount(2);
    expect((await getCalls())[1]).toBe('reveal:42:{"block":"center","shouldHighlight":false,"speed":"fast"}');

    await page.locator('#dw-reveal-broken').click();
    await expectPageErrors(pageErrors, [/data-kmwc-call="probe: reveal\(#dw-missing\)" — no element with id "dw-missing"/]);
    await page.evaluate(() => (window as any).fixture.controlsPersistence.clear());
  });

  test('demo wiring: one control sets several targets, and follows each; an empty radio removes the attribute', async ({ page }) => {
    await loadFixture(page, 'demo-wiring');
    const [probe, probeTwo] = [page.locator('#probe'), page.locator('#probe-2')];
    await page.locator('#dw-compact').check();
    await expect(probe).toHaveAttribute('compact', '');
    await expect(probeTwo).toHaveAttribute('compact', '');
    await page.locator('#dw-compact').uncheck();
    await expect(probe).not.toHaveAttribute('compact');
    await expect(probeTwo).not.toHaveAttribute('compact');
    await probeTwo.evaluate((element) => element.toggleAttribute('compact', true));
    await expect(page.locator('#dw-compact')).toBeChecked();

    await expect(probe).not.toHaveAttribute('data-theme');
    await page.locator('#dw-theme-dark').check();
    await expect(probe).toHaveAttribute('data-theme', 'dark');
    await page.locator('#dw-theme-auto').check();
    await expect(probe).not.toHaveAttribute('data-theme');
    await probe.evaluate((element) => element.setAttribute('data-theme', 'dark'));
    await expect(page.locator('#dw-theme-dark')).toBeChecked();
    await probe.evaluate((element) => element.removeAttribute('data-theme'));
    await expect(page.locator('#dw-theme-auto')).toBeChecked();
    await page.evaluate(() => (window as any).fixture.controlsPersistence.clear());
  });

  test('demo wiring: controls set the attributes at once, on change, and again after a reload (persistence)', async ({ page }) => {
    await loadFixture(page, 'demo-wiring');
    const probe = page.locator('#probe');
    // The start state applies without a change: unchecked → the unchecked value / removed; text and the checked radio set.
    await expect(probe).toHaveAttribute('multiple', 'false');
    await expect(probe).not.toHaveAttribute('disabled');
    await expect(probe).not.toHaveAttribute('display-mode');
    await expect(probe).toHaveAttribute('label', 'Start');
    await expect(probe).toHaveAttribute('size', 'small');

    await page.locator('#dw-multiple').check();
    await expect(probe).toHaveAttribute('multiple', 'true');
    await page.locator('#dw-disabled').check();
    await expect(probe).toHaveAttribute('disabled', '');
    await page.locator('#dw-mode').selectOption('chips');
    await expect(probe).toHaveAttribute('display-mode', 'chips');
    await page.locator('#dw-label').fill('');
    await expect(probe).not.toHaveAttribute('label');
    await page.locator('#dw-size-large').check();
    await expect(probe).toHaveAttribute('size', 'large');

    // The other way: the element changes the attribute itself (a component reflecting a click) — the controls follow.
    await probe.evaluate((element) => {
      element.setAttribute('multiple', 'false');
      element.toggleAttribute('disabled', false);
      element.setAttribute('display-mode', 'count');
      element.setAttribute('size', 'small');
    });
    await expect(page.locator('#dw-multiple')).not.toBeChecked();
    await expect(page.locator('#dw-disabled')).not.toBeChecked();
    await expect(page.locator('#dw-mode')).toHaveValue('count');
    await expect(page.locator('#dw-size-small')).toBeChecked();
    await page.locator('#dw-multiple').check();
    await expect(probe).toHaveAttribute('multiple', 'true');

    await loadFixture(page, 'demo-wiring');
    await expect(probe).toHaveAttribute('multiple', 'true');
    await expect(probe).toHaveAttribute('display-mode', 'count'); // persistence saves every control on a change, the followed one too
    await page.evaluate(() => (window as any).fixture.controlsPersistence.clear());
  });

  test('demo wiring: Reset puts the panel controls back to their markup values, and the attributes follow; controls outside stay', async ({ page }) => {
    await loadFixture(page, 'demo-wiring');
    const probe = page.locator('#probe');
    await page.locator('#dw-multiple').check();
    await page.locator('#dw-disabled').check();
    await page.locator('#dw-mode').selectOption('count');
    await page.locator('#dw-label').fill('Changed');
    await page.locator('#dw-reset').click();
    await expect(page.locator('#dw-multiple')).not.toBeChecked();
    await expect(page.locator('#dw-mode')).toHaveValue('');
    await expect(probe).toHaveAttribute('multiple', 'false');
    await expect(probe).not.toHaveAttribute('disabled');
    await expect(probe).not.toHaveAttribute('display-mode');
    await expect(page.locator('#dw-label'), 'outside the panel: not reset').toHaveValue('Changed');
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
