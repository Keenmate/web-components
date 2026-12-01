import {
  test,
  expect,
  loadFixture,
  waitForFixtureReady,
  getRecordedEvents,
  getRecordedCalls,
  getRecordedTimeline,
  clearRecordings,
  getLogLines,
  getProperty,
  setProperty,
  setAttribute,
  callMethod,
  attachEventRecorder,
  attachCallRecorder,
  attachClipboardRecorder,
  attachFixtureInitScript,
  expectUnchanged,
  waitForAnimations,
  waitForFrames,
  expectSettled,
  getRecordedSteps,
  getFocusedElement,
  checkApplePlatform,
  pressModChord,
  getModKeycap,
  UNCHANGED_DURATION,
  setClipboardFailing,
  getClipboardText,
  getRenderedColors,
  getRenderedContrast,
  getRelativeLuminance,
  getRgbaColors,
  getContrastRatio,
  parseColor,
} from './fixtures';

// The devkit's fixture kit (rulebook testing.md): the ready signal, the recorders, the spec
// helpers and the base test's fixtures — test:e2e:all runs it in chromium, firefox and webkit.

test.describe('fixture kit', () => {
  test('loadFixture waits until every element is defined and settled; deferred elements are skipped', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    await expect(page.locator('html')).toHaveAttribute('data-fixture-ready', '');
    // Defined 300 ms after the page's script ran, and settled 300 ms after connecting — the signal waited for both.
    expect(await page.locator('#late').textContent()).toBe('defined');
    expect(await page.locator('#slow').textContent()).toBe('settled');
    expect(await page.locator('#deferred').textContent()).toBe('');
  });

  test('a page that never gets ready fails loadFixture with what it waited for', async ({ page }) => {
    await expect(loadFixture(page, 'fixture-kit?stuck')).rejects.toThrow(/not ready after 500 ms — waiting for definition of .*pg-never-defined/);
  });

  test("a page hook under a reserved key (events, calls, clipboard, kit) fails loadFixture with the key", async ({ page }) => {
    await expect(loadFixture(page, 'fixture-kit?reserved')).rejects.toThrow(/window\.fixture\.events is the devkit's list/);
  });

  test('attachFixtureInitScript runs before the page with its arg; the page keeps the hooks', async ({ page }) => {
    await attachFixtureInitScript(
      page,
      (hooks, arg) => {
        hooks.fromInitScript = { arg, readyState: document.readyState };
      },
      { greeting: 'hi' }
    );
    await loadFixture(page, 'fixture-kit');
    const hooks = await page.evaluate(() => ({ ...(window as any).fixture }));
    expect(hooks.fromInitScript).toEqual({ arg: { greeting: 'hi' }, readyState: 'loading' });
    expect(hooks.madeByPage).toBe(true);
  });

  test('expectUnchanged returns a value that held still, and fails on the first change', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const readCounter = () => page.evaluate(() => (window as any).fixture.counter);
    await page.evaluate(() => ((window as any).fixture.counter = 0));
    const startedAt = Date.now();
    expect(await expectUnchanged(readCounter)).toBe(0);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(UNCHANGED_DURATION);

    await page.evaluate(() => setTimeout(() => ((window as any).fixture.counter = 1), 100));
    await expect(expectUnchanged(readCounter, { message: 'counter' })).rejects.toThrow(/counter/);
  });

  test('waitForAnimations waits for transitions in the light DOM and shadow trees, not for endless ones', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const readOpacities = () =>
      page.evaluate(() => [
        getComputedStyle(document.getElementById('fade-light')!).opacity,
        getComputedStyle(document.getElementById('fade-shadow')!.shadowRoot!.querySelector('div')!).opacity,
      ]);
    await page.locator('#fade-in').click();
    // Mid-transition right after the click: the wait below is what makes them 1.
    expect((await readOpacities()).map(Number).every((opacity) => opacity < 1)).toBe(true);
    await waitForAnimations(page.locator('#fade-host'));
    expect(await readOpacities()).toEqual(['1', '1']);
  });

  test('expectSettled waits for the value, then fails if it moves on', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const readCounter = () => page.evaluate(() => (window as any).fixture.counter);
    await page.evaluate(() => {
      (window as any).fixture.counter = 0;
      setTimeout(() => ((window as any).fixture.counter = 1), 100);
    });
    await expectSettled(readCounter, 1);

    await page.evaluate(() => {
      setTimeout(() => ((window as any).fixture.counter = 2), 50);
      setTimeout(() => ((window as any).fixture.counter = 3), 200);
    });
    await expect(expectSettled(readCounter, 2, { message: 'counter' })).rejects.toThrow(/counter/);
  });

  test('getRecordedSteps labels the timeline; getFocusedElement follows focus into shadow roots', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const holder = page.locator('#holder');
    await attachEventRecorder(holder, ['ping']);
    await attachCallRecorder(holder, 'onPing');
    await clearRecordings(page);
    await holder.evaluate((element: any) => {
      element.onPing('first');
      element.dispatchEvent(new CustomEvent('ping'));
    });
    expect(await getRecordedSteps(page)).toEqual(['onPing', 'ping event']);
    expect(await getRecordedSteps(page, { mapEntry: (entry) => `${entry.kind}:${entry.name}` })).toEqual(['call:onPing', 'event:ping']);

    await holder.evaluate((element) => {
      const host = element.appendChild(document.createElement('div'));
      host.attachShadow({ mode: 'open' }).innerHTML = '<button id="deep-button" class="deep">deep</button>';
      host.shadowRoot!.querySelector('button')!.focus();
    });
    expect(await getFocusedElement(page)).toEqual({ tagName: 'button', id: 'deep-button', className: 'deep', text: 'deep' });
  });

  test('pressModChord presses the modifier the page reports; getModKeycap draws it', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const isApple = await checkApplePlatform(page);
    await page.evaluate(() => {
      document.addEventListener('keydown', (event) => {
        if (event.key.toLowerCase() === 'k') (window as any).fixture.chord = { metaKey: event.metaKey, ctrlKey: event.ctrlKey };
      });
    });
    await pressModChord(page, 'k');
    await expect.poll(() => page.evaluate(() => (window as any).fixture.chord)).toEqual({ metaKey: isApple, ctrlKey: !isApple });
    expect(await getModKeycap(page, 'k')).toBe(isApple ? '⌘K' : 'Ctrl+K');
  });

  test("checkApplePlatform decides in core's order: window.components.os, Client Hints, navigator.platform, then the user agent", async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const setNavigator = (navigatorValues: { platform: string; userAgent: string; clientHintsPlatform?: string }) =>
      page.evaluate(({ platform, userAgent, clientHintsPlatform }) => {
        Object.defineProperty(navigator, 'platform', { get: () => platform, configurable: true });
        Object.defineProperty(navigator, 'userAgent', { get: () => userAgent, configurable: true });
        Object.defineProperty(navigator, 'userAgentData', { get: () => (clientHintsPlatform ? { platform: clientHintsPlatform } : undefined), configurable: true });
      }, navigatorValues);
    const macUserAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
    // Playwright's WebKit on Windows: a Mac user agent, the host in navigator.platform → Ctrl, as core decides.
    await setNavigator({ platform: 'Win32', userAgent: macUserAgent });
    expect(await checkApplePlatform(page)).toBe(false);
    await setNavigator({ platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' });
    expect(await checkApplePlatform(page)).toBe(true);
    await setNavigator({ platform: 'MacIntel', userAgent: macUserAgent, clientHintsPlatform: 'Windows' });
    expect(await checkApplePlatform(page)).toBe(false);
    await setNavigator({ platform: '', userAgent: macUserAgent });
    expect(await checkApplePlatform(page)).toBe(true);
    // The page setting wins over everything the browser reports; 'auto' detects again.
    await setNavigator({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' });
    await page.evaluate(() => {
      // Core's own accessor when core is on the page; a plain value a page sets before core loads otherwise.
      (window as any).components ??= {};
      (window as any).components.os = 'macos';
    });
    expect(await checkApplePlatform(page)).toBe(true);
    await page.evaluate(() => {
      (window as any).components.os = 'auto';
    });
    expect(await checkApplePlatform(page)).toBe(false);
  });

  test('waitForFrames waits for the given number of animation frames', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    // A page-side frame counter: the wait must span at least `count` frames of it.
    await page.evaluate(() => {
      const hooks = (window as any).fixture;
      hooks.frameCount = 0;
      const countFrame = () => {
        hooks.frameCount++;
        requestAnimationFrame(countFrame);
      };
      requestAnimationFrame(countFrame);
    });
    const readFrameCount = () => page.evaluate(() => (window as any).fixture.frameCount as number);
    const framesBefore = await readFrameCount();
    await waitForFrames(page, 5);
    expect((await readFrameCount()) - framesBefore).toBeGreaterThanOrEqual(5);

    // The default two frames cover a render scheduled one frame ahead (the double-rAF pattern).
    await page.evaluate(() => requestAnimationFrame(() => requestAnimationFrame(() => ((window as any).fixture.isPainted = true))));
    await waitForFrames(page);
    expect(await page.evaluate(() => (window as any).fixture.isPainted)).toBe(true);
  });

  test('waitForAnimations on a shadow host waits for the transition inside its shadow tree', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const readShadowOpacity = () =>
      page.evaluate(() => getComputedStyle(document.getElementById('fade-shadow')!.shadowRoot!.querySelector('div')!).opacity);
    await page.locator('#fade-in').click();
    expect(Number(await readShadowOpacity())).toBeLessThan(1);
    await waitForAnimations(page.locator('#fade-shadow'));
    expect(await readShadowOpacity()).toBe('1');
  });

  test('waitForFixtureReady waits for the signal again after a reload', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    await page.reload();
    await waitForFixtureReady(page);
    expect(await page.locator('#slow').textContent()).toBe('settled');
  });

  test('ensureFixtureHooks keeps a hooks object the page made itself and adds the lists', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    expect(await page.evaluate(() => (window as any).fixture.madeByPage)).toBe(true);
    await page.locator('#subject .pg__root').click();
    await expect.poll(async () => (await getRecordedEvents(page, 'change')).length).toBe(1);
  });

  test('attachEventRecorder records the event, its target and flags, and prints it in the log', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    await page.locator('#subject .pg__root').click();
    await expect.poll(() => getRecordedEvents(page, 'change')).toEqual([
      expect.objectContaining({ name: 'change', target: '<web-playground#subject>', currentTarget: '<web-playground#subject>', detail: { isActive: true, toggleCount: 1 } }),
    ]);
    const [record] = await getRecordedEvents(page, 'change');
    expect(record).toEqual(expect.objectContaining({ bubbles: expect.any(Boolean), composed: expect.any(Boolean), order: expect.any(Number) }));
    expect(await getLogLines(page, 'fixture-kit')).toEqual(['change: {"isActive":true,"toggleCount":1}']);
    await clearRecordings(page);
    expect(await getRecordedEvents(page)).toEqual([]);
    expect(await getLogLines(page, 'fixture-kit')).toEqual([]);
  });

  test('mapDetail projects what is recorded; logTestId picks the log; renderLogLine writes the line', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    await page.locator('#second .pg__root').click();
    await expect.poll(() => getLogLines(page, 'fixture-kit-second')).toEqual(['change:on']);
    expect(await getLogLines(page, 'fixture-kit')).toEqual([]);
    expect((await getRecordedEvents(page, 'change')).map((event) => event.detail)).toEqual(['on']);
  });

  test('a spec-side recorder listens on an element or on the document', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    await attachEventRecorder(page.locator('#holder'), ['ping']);
    await attachEventRecorder(page, ['ping']);
    await page.locator('#holder').evaluate((holder) => holder.dispatchEvent(new CustomEvent('ping', { detail: 1, bubbles: true })));
    expect(await getRecordedEvents(page, 'ping')).toEqual([
      expect.objectContaining({ target: '<div#holder>', currentTarget: '<div#holder>', detail: 1, bubbles: true }),
      expect.objectContaining({ target: '<div#holder>', currentTarget: '[#document]', detail: 1, bubbles: true }),
    ]);
    // A filter keeps one recorder's records: by where it listens ('#id', '<tag#id>', '[#document]') or what dispatched.
    expect((await getRecordedEvents(page, { name: 'ping', currentTarget: '#holder' })).map((event) => event.currentTarget)).toEqual(['<div#holder>']);
    expect((await getRecordedEvents(page, { currentTarget: '[#document]' })).map((event) => event.name)).toEqual(['ping']);
    expect(await getRecordedEvents(page, { target: '<span#holder>' })).toEqual([]);
  });

  test('shouldPrintToLog: false records without printing — a log the spec reads line by line stays as it was', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const holder = page.locator('#holder');
    await attachEventRecorder(holder, ['ping'], { shouldPrintToLog: false });
    await attachCallRecorder(holder, 'onPing', { shouldPrintToLog: false });
    await holder.evaluate((element: any) => {
      element.onPing(1);
      element.dispatchEvent(new CustomEvent('ping', { detail: 1 }));
    });
    expect((await getRecordedTimeline(page)).map((entry) => `${entry.kind}:${entry.name}`)).toEqual(['call:onPing', 'event:ping']);
    expect(await getLogLines(page, 'fixture-kit')).toEqual([]);
    // the default still prints
    await attachEventRecorder(holder, ['pong']);
    await holder.evaluate((element) => element.dispatchEvent(new CustomEvent('pong', { detail: 2 })));
    expect(await getLogLines(page, 'fixture-kit')).toEqual(['pong: 2']);
  });

  test("createCallRecorder records calls, returns the implementation's result and shares the timeline with events", async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    expect(await page.evaluate(() => (window as any).fixture.formatLabel('abc'))).toBe('ABC');
    expect(await getRecordedCalls(page, 'formatLabel')).toEqual([{ name: 'formatLabel', args: ['abc'], order: expect.any(Number) }]);
    await page.locator('#subject .pg__root').click();
    await expect.poll(async () => (await getRecordedTimeline(page)).map((entry) => `${entry.kind}:${entry.name}`)).toEqual(['call:formatLabel', 'event:change']);
  });

  test('attachCallRecorder records a callback property from the spec and returns its returnValue', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const holder = page.locator('#holder');
    await attachCallRecorder(holder, 'onPing', { returnValue: false, mapArgs: (ping: { count: number }) => [ping.count] });
    // mapDetail reaches what serializing the detail loses — here a non-enumerable property.
    await attachEventRecorder(holder, ['ping'], { mapDetail: (detail: any) => ({ hidden: detail.hidden }) });
    const returned = await holder.evaluate((element: any) => {
      const result = element.onPing({ count: 1 }, element);
      element.dispatchEvent(new CustomEvent('ping', { detail: Object.defineProperty({}, 'hidden', { value: 'seen', enumerable: false }) }));
      return result;
    });
    expect(returned).toBe(false);
    expect(await getRecordedCalls(page, 'onPing')).toEqual([{ name: 'onPing', args: [1], order: expect.any(Number) }]);
    expect((await getRecordedEvents(page, 'ping'))[0].detail).toEqual({ hidden: 'seen' });
    expect((await getRecordedTimeline(page)).map((entry) => `${entry.kind}:${entry.name}`)).toEqual(['call:onPing', 'event:ping']);
  });

  test('getProperty / setProperty / setAttribute / callMethod drive the element', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const subject = page.locator('#subject');
    await setProperty(subject, 'label', 'set by spec');
    expect(await getProperty(subject, 'label')).toBe('set by spec');
    // setProperty awaited whenSettled(): the render is done, no polling needed.
    expect(await subject.locator('.pg__label').textContent()).toBe('set by spec');
    await setAttribute(subject, 'label', 'set by attribute');
    expect(await subject.locator('.pg__label').textContent()).toBe('set by attribute');
    expect(await callMethod(subject, 'getAttribute', 'label')).toBe('set by attribute');
    await setAttribute(subject, 'data-flag', null);
    expect(await callMethod(subject, 'hasAttribute', 'data-flag')).toBe(false);
  });

  test("getProperty / callMethod carry values page.evaluate alone can't (Set, File, Map)", async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const holder = page.locator('#holder');
    expect(await getProperty(holder, 'paths')).toEqual(['b', 'a']);
    expect(await getProperty(holder, 'file')).toEqual({ name: 'a.txt', size: 3, type: 'text/plain' });
    expect(await callMethod(holder, 'getLookup')).toEqual({ one: 1 });
  });

  test.describe('clipboard recorder', () => {
    test('records writeText and the execCommand fallback; readText returns the last text', async ({ page }) => {
      await attachClipboardRecorder(page);
      await loadFixture(page, 'fixture-kit');
      await page.locator('#copy-api').click();
      await expect(page.locator('#copy-status')).toHaveText('copied');
      expect(await getClipboardText(page)).toBe('copied by the API');
      await page.locator('#copy-fallback').click();
      expect(await getClipboardText(page)).toBe('copied by the fallback');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('copied by the fallback');
    });

    test('shouldFail / setClipboardFailing drive the "copy failed" path', async ({ page }) => {
      await attachClipboardRecorder(page, { shouldFail: true });
      await loadFixture(page, 'fixture-kit');
      await page.locator('#copy-api').click();
      await expect(page.locator('#copy-status')).toHaveText('failed');
      await page.locator('#copy-status').evaluate((status) => (status.textContent = ''));
      await page.locator('#copy-fallback').click();
      await expect(page.locator('#copy-status')).toHaveText('failed');
      expect(await getClipboardText(page)).toBeNull();
      await setClipboardFailing(page, false);
      await page.locator('#copy-api').click();
      await expect(page.locator('#copy-status')).toHaveText('copied');
    });

    test("shouldFail: ['writeText'] fails only the async API — the execCommand fallback still records", async ({ page }) => {
      await attachClipboardRecorder(page, { shouldFail: ['writeText'] });
      await loadFixture(page, 'fixture-kit');
      await page.locator('#copy-with-fallback').click();
      await expect(page.locator('#copy-status')).toHaveText('copied by the fallback');
      expect(await getClipboardText(page)).toBe('copied with a fallback');
      await setClipboardFailing(page, ['writeText', 'execCommand']);
      await page.locator('#copy-with-fallback').click();
      await expect(page.locator('#copy-status')).toHaveText('failed');
    });

    test('a test can still replace the stub', async ({ page }) => {
      await attachClipboardRecorder(page);
      await loadFixture(page, 'fixture-kit');
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error('replaced'));
      });
      await page.locator('#copy-api').click();
      await expect(page.locator('#copy-status')).toHaveText('failed');
    });
  });

  test('foregroundProperty measures a focus ring (a color(srgb) outline) instead of the text', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const ring = page.locator('#contrast-ring');
    expect(await getRenderedContrast(ring)).toBeCloseTo(1, 1); // black text on black
    const { foreground } = await getRenderedColors(ring, { foregroundProperty: 'outline-color' });
    // color(srgb 0.2 0.4 0.9) → 51, 102, 229.5 at full precision (a canvas rounds to 8 bits).
    [51, 102, 229.5, 1].forEach((channel, index) => expect(foreground[index]).toBeCloseTo(channel, 0));
    expect(await getRenderedContrast(ring, { foregroundProperty: 'outline-color' })).toBeCloseTo(getContrastRatio([51, 102, 229.5, 1], [0, 0, 0, 1]), 1);
    // getRgbaColors resolves var() / light-dark() in the element's tree, which a canvas can't read at all.
    await ring.evaluate((element) => element.style.setProperty('--ring-color', 'light-dark(rgb(1 2 3), rgb(250 251 252))'));
    expect(await getRgbaColors(ring, ['var(--ring-color)'])).toEqual(['rgba(1, 2, 3, 1)']);
  });

  test('contrast helpers read oklch / color-mix colours and stacked translucent backgrounds', async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    expect(await getRenderedContrast(page.locator('#contrast-text'))).toBeGreaterThan(7);
    // White on 50% black over white = white on mid grey (the canvas rounds alpha to 128/255), about 4.0.
    expect(await getRenderedContrast(page.locator('#contrast-stacked'))).toBeCloseTo(4, 1);
    const [converted] = await getRgbaColors(page, ['oklch(1 0 0)']);
    expect(parseColor(converted)).toEqual([255, 255, 255, 1]);
    expect(getContrastRatio('#000', '#fff')).toBeCloseTo(21, 5);
    expect(getContrastRatio('rgb(0 0 0 / 0)', '#fff')).toBeCloseTo(1, 5);
  });

  test("getRenderedColors ends on the page's canvas: white in light mode, dark in dark mode, or the given colour", async ({ page }) => {
    await loadFixture(page, 'fixture-kit');
    const text = page.locator('#contrast-on-canvas');
    expect((await getRenderedColors(text)).background).toEqual([255, 255, 255, 1]);
    expect(await getRenderedContrast(text, { canvasColor: '#121212' })).toBeGreaterThan(15);
    await page.evaluate(() => (document.documentElement.style.colorScheme = 'dark'));
    const { foreground, background } = await getRenderedColors(text);
    expect(getRelativeLuminance(background)).toBeLessThan(0.1);
    expect(foreground).toEqual([255, 255, 255, 1]);
  });

  test("consoleMessages collects the page's console output", async ({ page, consoleMessages }) => {
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => console.warn('fixture-kit warning'));
    await expect.poll(() => consoleMessages.filter((message) => message.type === 'warning').map((message) => message.text)).toContain('fixture-kit warning');
  });

  test('pageErrors collects uncaught errors (emptied here: this test provokes one)', async ({ page, pageErrors }) => {
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('provoked');
      });
    });
    await expect.poll(() => [...pageErrors]).toEqual([expect.stringContaining('provoked')]);
    pageErrors.length = 0;
  });

  test('pageErrors fails a test that otherwise passed (the guard bites)', async ({ page, pageErrors }) => {
    // Expected to fail: the body passes, the page threw, and the guard must turn that into a failure.
    test.fail();
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('left in the list on purpose');
      });
    });
    await expect.poll(() => pageErrors.length).toBe(1);
  });

  test.describe('with ignored page errors', () => {
    test.use({ ignoredPageErrors: [/browser noise/] });

    test('ignoredPageErrors lets a matching error pass, and only that one', async ({ page, pageErrors }) => {
      await loadFixture(page, 'fixture-kit');
      await page.evaluate(() => {
        setTimeout(() => {
          throw new Error('browser noise');
        });
        setTimeout(() => {
          throw new Error('a real error');
        }, 50);
      });
      await expect.poll(() => [...pageErrors]).toEqual([expect.stringContaining('a real error')]);
      pageErrors.length = 0;
    });
  });

  test('consoleErrors collects console.error, not warnings (emptied here: this test logs one)', async ({ page, consoleErrors }) => {
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => {
      console.warn('a warning is not an error');
      console.error('logged on purpose');
    });
    await expect.poll(() => [...consoleErrors]).toEqual(['logged on purpose']);
    consoleErrors.length = 0;
  });

  test('consoleErrors fails a test that otherwise passed (the guard bites)', async ({ page, consoleErrors }) => {
    // Expected to fail: the body passes, the page logged an error, and the guard must turn that into a failure.
    test.fail();
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => console.error('left in the list on purpose'));
    await expect.poll(() => consoleErrors.length).toBe(1);
  });

  test('consoleErrors catches an error logged while the page loads, and a failed request', async ({ page, consoleErrors }) => {
    // The listener is attached before the first navigation: an error logged before any page script counts.
    await page.addInitScript(() => console.error('logged before the page ran'));
    await page.route('**/fixture-kit-missing.png', (route) => route.fulfill({ status: 404 }));
    await loadFixture(page, 'fixture-kit');
    await page.evaluate(() => {
      const image = document.createElement('img');
      image.src = '/fixture-kit-missing.png';
      document.body.append(image);
    });
    // The browser logs the failed request as a console error of its own.
    await expect.poll(() => [...consoleErrors]).toEqual(['logged before the page ran', expect.stringContaining('404')]);
    consoleErrors.length = 0;
  });

  test.describe('with ignored console errors', () => {
    test.use({ ignoredConsoleErrors: [/browser noise/] });

    test('ignoredConsoleErrors lets a matching error pass, and only that one', async ({ page, consoleErrors }) => {
      await loadFixture(page, 'fixture-kit');
      await page.evaluate(() => {
        console.error('browser noise');
        console.error('a real error');
      });
      await expect.poll(() => [...consoleErrors]).toEqual(['a real error']);
      consoleErrors.length = 0;
    });
  });

  test.describe('with a fixed clock', () => {
    test.use({ fixedTime: '2026-01-15T10:00:00Z' });

    test('fixedTime fixes "today" for every page', async ({ page }) => {
      await loadFixture(page, 'fixture-kit');
      expect(await page.evaluate(() => (window as any).fixture.today)).toBe('2026-01-15');
    });

    test('page.clock.install() still drives timers after fixedTime', async ({ page }) => {
      await loadFixture(page, 'fixture-kit');
      await page.clock.install();
      await page.evaluate(() => setTimeout(() => ((window as any).fixture.timerFired = true), 60_000));
      await page.clock.runFor(61_000);
      expect(await page.evaluate(() => (window as any).fixture.timerFired)).toBe(true);
    });
  });
});
