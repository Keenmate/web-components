import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { test, expect, expectUnchanged, VIEWPORTS, attachClipboardRecorder, getClipboardText, setClipboardFailing, getRenderedColors, getRenderedContrast, getContrastRatio, getRelativeLuminance, waitForAnimations } from './fixtures';

import { findShadowOnlyRules } from '../../src/cli/features/pages/page-reports-provider.js';

/** The kit's theme and accent on the page root ('' accent: the site default). */
const setThemeAndAccent = (page: Page, theme: string, accentColor: string) =>
  page.evaluate(([themeName, accent]) => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeName);
    if (accent) root.style.setProperty('--kmwc-accent-color', accent);
    else root.style.removeProperty('--kmwc-accent-color');
  }, [theme, accentColor]);
// Sizes under test, not presets (rulebook C-TE-11): a desktop width with a short window, so the
// chapter nav and a jump to a chapter must scroll; and the narrowest phone the kit supports.
const SHORT_DESKTOP = { width: 1200, height: 500 };
const NARROWEST_PHONE = { width: 320, height: 700 };

// The devkit repo's own version (the playground links it via file:..).
const DEVKIT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

// Exercises the devkit examples kit as a component consumes it. Runs against
// the dev server (chromium, firefox, webkit projects) and the built examples site ("built").

test.describe('examples kit', () => {
  test('injects page config, styles, copy-links and chapter nav', async ({ page }) => {
    await page.goto('/examples-basic.html');

    const pageConfig = await page.evaluate(() => window.__KMWC__);
    expect(pageConfig?.id).toBe('web-playground');

    // Shared styles applied (base layer page background, light theme by default).
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 249, 250)');

    // One copy-link per section heading.
    await expect(page.locator('.card h2 .kmwc-copy-link')).toHaveCount(3);

    // Chapter nav: 3 chapters, labels free of the copy-link's "Copied!" text.
    const navItems = page.locator('.kmwc-chapter-nav__item');
    await expect(navItems).toHaveCount(3);
    await expect(navItems.first()).toHaveText('BU01 · Label & active state');
  });

  test('no FOUC: the kit styles apply without any script running', async ({ browser, baseURL }) => {
    // With JavaScript off, only render-blocking stylesheets can style the page —
    // a script-injected stylesheet would leave it unstyled here (and flash on reload).
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto('/examples-basic.html');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 249, 250)');
    await expect(page.locator('.container > header')).not.toHaveCSS('background-image', 'none');
    await context.close();
  });

  test('chapter nav opens, positions and jumps', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    await page.locator('.kmwc-chapter-nav__toggle').click();
    await expect(page.locator('.kmwc-chapter-nav')).toHaveClass(/kmwc-chapter-nav--open/);
    const panel = page.locator('.kmwc-chapter-nav__panel');
    await expect(panel).toBeVisible();
    const panelBox = await panel.boundingBox();
    const toggleBox = await page.locator('.kmwc-chapter-nav__toggle').boundingBox();
    expect(panelBox && toggleBox && panelBox.x + panelBox.width <= toggleBox.x + 1).toBeTruthy(); // opens to the left of the tab

    await page.locator('.kmwc-chapter-nav__item', { hasText: 'BU02' }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/#bu02-declarative-markup$/);
    await expect(page.locator('.kmwc-chapter-nav__item', { hasText: 'BU02' })).toHaveClass(/kmwc-chapter-nav__item--active/);
  });

  test('copy-link copies a deep link to the section', async ({ page }) => {
    await attachClipboardRecorder(page);
    await page.goto('/examples-basic.html');
    const copyButton = page.locator('#bu01-label-active-state h2 .kmwc-copy-link');
    await page.locator('#bu01-label-active-state h2').hover();
    await copyButton.click();
    await expect(copyButton).toHaveClass(/kmwc-copy-link--copied/);
    const copiedUrl = await getClipboardText(page);
    // kmwc.examples.canonicalOrigin: the production link, on the dev server too.
    expect(copiedUrl).toBe('https://examples.web-playground.keenmate.dev/examples-basic.html#bu01-label-active-state');
  });

  test('a copy result is announced through one live region — copied, then failed on a second click', async ({ page }) => {
    await attachClipboardRecorder(page);
    await page.goto('/examples-basic.html');
    const liveRegion = page.getByRole('status').and(page.locator('.kmwc-live-region'));
    const copyButton = page.locator('#bu01-label-active-state h2 .kmwc-copy-link');
    await page.locator('#bu01-label-active-state h2').hover();
    await copyButton.click();
    await expect(liveRegion).toHaveText('Copied to the clipboard');
    // Visually hidden, still in the accessibility tree.
    expect(await liveRegion.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    await setClipboardFailing(page, true);
    await copyButton.click();
    await expect(liveRegion).toHaveText(/^Copy failed/);
    await expect(page.locator('.kmwc-live-region')).toHaveCount(1);
  });

  test('every page carries link-preview tags (Open Graph, Twitter card, canonical)', async ({ page }) => {
    const getContent = (key: string) => page.locator(`head meta[property="${key}"], head meta[name="${key}"]`).getAttribute('content');
    await page.goto('/examples-basic.html');
    expect(await getContent('og:title')).toBe('Basic Usage');
    expect(await getContent('og:site_name')).toBe('Web Playground');
    expect(await getContent('og:description')).toBeTruthy();
    expect(await getContent('og:url')).toBe('https://examples.web-playground.keenmate.dev/examples-basic.html');
    // social.png in the repo root (kmwc social-image) is the preview image, served by dev and built site.
    expect(await getContent('og:image')).toBe('https://examples.web-playground.keenmate.dev/social.png');
    expect(await getContent('twitter:card')).toBe('summary_large_image');
    const imageResponse = await page.request.get('/social.png');
    expect(imageResponse.status()).toBe(200);
    expect(imageResponse.headers()['content-type']).toBe('image/png');
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', 'https://examples.web-playground.keenmate.dev/examples-basic.html');
    await page.goto('/');
    expect(await getContent('og:url')).toBe('https://examples.web-playground.keenmate.dev/');
  });

  test('a component\'s phone sheet (core modal tier) covers the kit chrome', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    // Stand-in for web-multiselect's sheet: fixed, full screen, z-index from core's modal tier.
    await page.evaluate(() => {
      const sheet = document.createElement('div');
      sheet.id = 'test-sheet';
      sheet.style.cssText = 'position: fixed; inset: 0; z-index: var(--base-z-modal, 7000); background: white;';
      document.body.append(sheet);
    });
    for (const selector of ['.kmwc-theme-switch', '.kmwc-spotlight__trigger', '.kmwc-chapter-nav__toggle']) {
      const box = await page.locator(selector).boundingBox();
      const topId = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [box!.x + box!.width / 2, box!.y + box!.height / 2]);
      expect(topId, `${selector} must be under the sheet`).toBe('test-sheet');
    }
  });

  test('spotlight pins the body through core\'s shared scroll lock and restores the scroll position', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 400));
    // The kit's smooth scrolling animates the jump in WebKit: lock only once the page is there.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
    const getLock = () => page.evaluate(() => {
      const state = globalThis[Symbol.for('km-scroll-lock')];
      return { count: state?.count ?? 0, position: document.body.style.position, top: document.body.style.top, scrollY: window.scrollY };
    });

    await page.keyboard.press('Control+k');
    await expect(page.locator('.kmwc-spotlight__container')).toBeVisible();
    expect(await getLock()).toMatchObject({ count: 1, position: 'fixed', top: '-400px' });
    await page.keyboard.press('Escape');
    await expect(page.locator('.kmwc-spotlight__container')).toBeHidden();
    expect(await getLock()).toEqual({ count: 0, position: '', top: '', scrollY: 400 });

    // Another holder of the shared lock (a component's sheet) keeps the body pinned after the spotlight closes.
    await page.evaluate(() => { globalThis[Symbol.for('km-scroll-lock')].count = 1; });
    await page.keyboard.press('Control+k');
    await page.keyboard.press('Escape');
    expect(await getLock()).toMatchObject({ count: 1, position: '' });
  });

  test("spotlight's Mod follows the page setting window.components.os, like core", async ({ page }) => {
    // Set before core and the kit load — core adopts it, and the kit reads the same setting.
    await page.addInitScript(() => {
      (window as any).components = { os: 'macos' };
    });
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger-key')).toHaveText('⌘K');
    await page.keyboard.press('Meta+k');
    await expect(page.locator('.kmwc-spotlight__container')).toBeVisible();
  });

  test('spotlight searches every page by code or title and jumps (wcp keyboard map)', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible(); // kit mounted
    const container = page.locator('.kmwc-spotlight__container');
    const input = page.locator('.kmwc-spotlight__input');
    const items = page.locator('.kmwc-spotlight__item');
    const activeItem = page.locator('.kmwc-spotlight__item--active');

    // Ctrl+K opens; the empty query lists this page first, then every other page.
    await page.keyboard.press('Control+k');
    await expect(container).toBeVisible();
    await expect(input).toBeFocused();
    await expect(page.locator('.kmwc-spotlight__home-heading').first()).toHaveText('Basic Usage · this page');
    // Every section of every page (a new page or section changes this number).
    await expect(items).toHaveCount(58);
    const lastIndex = String((await items.count()) - 1);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden'); // body scroll locked

    // wcp keys: ↑ wraps to the end, PgDn steps 8, Home back to the top.
    await page.keyboard.press('ArrowUp');
    await expect(activeItem).toHaveAttribute('data-index', lastIndex);
    await page.keyboard.press('Home');
    await page.keyboard.press('PageDown');
    await expect(activeItem).toHaveAttribute('data-index', '8');

    // An exact code ranks first, padding optional; text hits come from other pages too.
    await input.fill('th2');
    await expect(items.first()).toContainText('TH02');
    await input.fill('summary');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toHaveAttribute('href', 'examples-devkit.html#summary');
    await expect(items.first().locator('mark')).toHaveText('Summary');
    await input.fill('no such chapter');
    await expect(page.locator('.kmwc-spotlight__empty')).toBeVisible();

    // Same page: Enter scrolls to the chapter by its short code link; focus and scroll come back.
    await input.fill('bu03');
    await page.keyboard.press('Enter');
    await expect(container).toBeHidden();
    await expect(page).toHaveURL(/examples-basic.html#bu03$/);
    await expect(page.locator('.kmwc-chapter-nav__item', { hasText: 'BU03' })).toHaveClass(/kmwc-chapter-nav__item--active/);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');

    // Another page: the trigger button opens, ↓ picks, Enter navigates — the short link resolves on arrival.
    await page.locator('.kmwc-spotlight__trigger').click();
    await input.fill('dk');
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toHaveClass(/kmwc-spotlight__item--active/);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/examples-devkit.html#dk02$/);
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible(); // the new page's kit mounted
    await expect(page.locator('h2', { hasText: 'DK02' })).toBeInViewport();

    // Esc and a backdrop click close; Ctrl+K toggles.
    await page.keyboard.press('Control+k');
    await page.keyboard.press('Escape');
    await expect(container).toBeHidden();
    await page.keyboard.press('Control+k');
    await page.locator('.kmwc-spotlight__backdrop').click({ position: { x: 10, y: 10 } });
    await expect(container).toBeHidden();
    await page.keyboard.press('Control+k');
    await expect(container).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(container).toBeHidden();
  });

  test('spotlight closes with wcp\'s exit animation, re-opens mid-close, and opens on Mod+K only', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    const container = page.locator('.kmwc-spotlight__container');
    // Escape (and Ctrl+K right after, when asked) in one task, so the classes are read before the 0.2s animation ends.
    const pressEscape = (shouldReopen: boolean) => page.evaluate((isReopening) => {
      const input = document.querySelector('.kmwc-spotlight__input')!;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (isReopening) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }));
      const classes = (selector: string) => document.querySelector(selector)!.className;
      return { root: classes('.kmwc-spotlight'), container: classes('.kmwc-spotlight__container'), backdrop: classes('.kmwc-spotlight__backdrop') };
    }, shouldReopen);

    await page.keyboard.press('Control+k');
    await expect(container).toBeVisible();
    const closing = await pressEscape(false);
    expect(closing.root).toContain('kmwc-spotlight--active'); // still drawn while it animates out
    expect(closing.container).toContain('kmwc-spotlight__container--closing');
    expect(closing.backdrop).toContain('kmwc-spotlight__backdrop--closing');
    await expect(container).toBeHidden();
    await expect(container).not.toHaveClass(/--closing/);

    // Re-opened while closing: the exit animation stops, the dialog is open again.
    await page.keyboard.press('Control+k');
    await expect(container).toBeVisible();
    const reopened = await pressEscape(true);
    expect(reopened.container).not.toContain('--closing');
    expect(reopened.root).toContain('kmwc-spotlight--active');
    await expect(page.locator('.kmwc-spotlight__input')).toBeFocused();

    // Reduced motion: no exit animation — hidden at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const instant = await pressEscape(false);
    expect(instant.root).not.toContain('kmwc-spotlight--active');

    // Mod+K exactly (core matchesShortcut): another modifier on top is not the chord.
    for (const chord of ['Control+Shift+k', 'Control+Alt+k']) {
      await page.keyboard.press(chord);
      await expect(page.locator('.kmwc-spotlight'), chord).not.toHaveClass(/kmwc-spotlight--active/);
    }
  });

  test('spotlight phone sheet: core\'s sheet chrome — a 44px round close chip that closes it', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: VIEWPORTS.phonePortrait, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/examples-basic.html');
    const trigger = page.locator('.kmwc-spotlight__trigger');
    await trigger.click();
    await expect(page.locator('.kmwc-spotlight')).toHaveClass(/kmwc-spotlight--fullscreen/);
    const close = page.locator('.kmwc-spotlight__close');
    await expect(close).toBeVisible();
    await expect(close).toHaveCSS('width', '44px');
    await expect(close).toHaveCSS('border-radius', '50%');
    await close.click();
    await expect(page.locator('.kmwc-spotlight__container')).toBeHidden();
    await expect(trigger).toBeFocused();
    await context.close();
  });

  test('chapter nav by keyboard: aria-expanded follows, Esc closes and returns focus, a click outside closes', async ({ page, browserName }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    const toggle = page.locator('.kmwc-chapter-nav__toggle');
    const panel = page.locator('.kmwc-chapter-nav__panel');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const panelId = await toggle.getAttribute('aria-controls');
    await expect(panel).toHaveAttribute('id', panelId!);

    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('navigation', { name: 'On this page' })).toHaveAttribute('id', panelId!);
    // Tab walks into the links — not in WebKit, whose Tab skips links (Safari's default; its Option+Tab isn't emulated).
    if (browserName !== 'webkit') {
      await page.keyboard.press('Tab');
      expect(await panel.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();

    await page.keyboard.press('Space');
    await expect(panel).toBeVisible();
    await page.locator('.container > header').click({ position: { x: 10, y: 10 } });
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('spotlight for a screen reader: dialog, combobox and listbox roles, the active row as aria-activedescendant, the count announced', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toHaveAttribute('aria-label', 'Search chapters (Ctrl+K)');
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search chapters' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    const input = dialog.getByRole('combobox', { name: 'Search chapters' });
    const listbox = dialog.getByRole('listbox');
    await expect(input).toHaveAttribute('aria-controls', (await listbox.getAttribute('id'))!);
    const options = listbox.getByRole('option');
    await expect(options).toHaveCount(58);

    // The input names the active row, and only that row is selected — the class alone says nothing to a screen reader.
    const expectActiveRow = async (index: number) => {
      const row = options.nth(index);
      await expect(input).toHaveAttribute('aria-activedescendant', (await row.getAttribute('id'))!);
      await expect(row).toHaveAttribute('aria-selected', 'true');
      await expect(listbox.locator('[aria-selected="true"]')).toHaveCount(1);
    };
    await expectActiveRow(0);
    await page.keyboard.press('ArrowDown');
    await expectActiveRow(1);
    await page.keyboard.press('End');
    await expectActiveRow((await options.count()) - 1);
    await expect(options.last()).toBeInViewport(); // the list scrolls to the active row

    const liveRegion = dialog.locator('[aria-live="polite"]');
    await expect(liveRegion).toHaveText('58 chapters');
    await input.fill('summary');
    await expect(liveRegion).toHaveText('1 chapters');
    await input.fill('no such chapter');
    await expect(liveRegion).toHaveText('0 chapters');
    await expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  test('spotlight returns focus where it was on every close, into a shadow root too, and Tab never leaves it', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    const container = page.locator('.kmwc-spotlight__container');
    const input = page.locator('.kmwc-spotlight__input');
    const themeSwitch = page.locator('.kmwc-theme-switch');
    const closeWays: Record<string, () => Promise<void>> = {
      'Escape': () => page.keyboard.press('Escape'),
      'Ctrl+K': () => page.keyboard.press('Control+k'),
      'backdrop click': () => page.locator('.kmwc-spotlight__backdrop').click({ position: { x: 10, y: 10 } }),
    };
    for (const [way, closeSpotlight] of Object.entries(closeWays)) {
      await themeSwitch.focus();
      await page.keyboard.press('Control+k');
      await expect(input).toBeFocused();
      for (const key of ['Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect(input, `${key} stays in the input`).toBeFocused();
      }
      await closeSpotlight();
      await expect(container).toBeHidden();
      await expect(themeSwitch, way).toBeFocused();
    }

    // A component's inner input: focus goes back into its shadow root, not to the host.
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'shadow-host';
      host.attachShadow({ mode: 'open' }).innerHTML = '<input id="inner" aria-label="inner">';
      document.querySelector('.container > .card')!.prepend(host);
      host.shadowRoot!.querySelector('input')!.focus();
    });
    await page.keyboard.press('Control+k');
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(container).toBeHidden();
    expect(await page.evaluate(() => document.activeElement?.shadowRoot?.activeElement?.id)).toBe('inner');
  });

  test('spotlight phone sheet: Tab from the close chip comes back to the input', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: VIEWPORTS.phonePortrait, hasTouch: true });
    const page = await context.newPage();
    await page.goto('/examples-basic.html');
    await page.locator('.kmwc-spotlight__trigger').click();
    const input = page.locator('.kmwc-spotlight__input');
    await expect(input).toBeFocused();
    await page.locator('.kmwc-spotlight__close').focus();
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    await page.locator('.kmwc-spotlight__close').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(input).toBeFocused();
    await context.close();
  });

  test('every kit button draws a visible 2px focus ring on keyboard focus', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-basic.html');
    const buttons = {
      'theme switch': page.locator('.kmwc-theme-switch'),
      'spotlight trigger': page.locator('.kmwc-spotlight__trigger'),
      'chapter nav toggle': page.locator('.kmwc-chapter-nav__toggle'),
      'copy-link': page.locator('#bu01-label-active-state h2 .kmwc-copy-link'),
    };
    for (const [name, button] of Object.entries(buttons)) {
      await page.keyboard.press('Shift'); // the last input was a key: programmatic focus is :focus-visible
      await button.focus();
      await waitForAnimations(button);
      // outline-color is set even when the outline is off — read the style and width.
      const ring = await button.evaluate((element) => {
        const style = getComputedStyle(element);
        return { isFocusVisible: element.matches(':focus-visible'), style: style.outlineStyle, width: parseFloat(style.outlineWidth), opacity: style.opacity };
      });
      expect(ring.isFocusVisible, name).toBe(true);
      expect(ring.style, `${name}: outline-style`).not.toBe('none');
      expect(ring.width, `${name}: outline-width`).toBeGreaterThanOrEqual(2);
      expect(ring.opacity, `${name}: shown`).toBe('1');
    }
  });

  test('spotlight: an IME composition and a page handler that calls preventDefault() keep Ctrl+K', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    const root = page.locator('.kmwc-spotlight');
    const pressCtrlK = (isComposing: boolean) => page.evaluate((isComposingKey) => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, isComposing: isComposingKey, bubbles: true, cancelable: true }));
    }, isComposing);
    await pressCtrlK(false); // the same event without a composition opens it
    await expect(root).toHaveClass(/kmwc-spotlight--active/);
    await page.keyboard.press('Escape');
    await expect(root).not.toHaveClass(/kmwc-spotlight--active/);

    await pressCtrlK(true); // the IME's key (core bindShortcuts skips it too)
    await page.evaluate(() => document.addEventListener('keydown', (event) => event.key === 'k' && event.preventDefault(), { capture: true }));
    await page.keyboard.press('Control+k'); // the page's own handler took the key first
    expect(await expectUnchanged(() => root.getAttribute('class'))).not.toMatch(/kmwc-spotlight--active/);
  });

  test('isSpotlightEnabled: false — no spotlight, and Ctrl+K stays the page\'s', async ({ page }) => {
    // The page config (window.__KMWC__) as a component that owns Ctrl+K sets it in package.json#kmwc.examples.
    await page.addInitScript(() => {
      let pageConfig: Record<string, unknown> | undefined;
      Object.defineProperty(window, '__KMWC__', {
        configurable: true,
        get: () => pageConfig,
        set: (value) => { pageConfig = { ...value, isSpotlightEnabled: false }; },
      });
    });
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-chapter-nav__toggle')).toBeVisible(); // the kit mounted
    await expect(page.locator('.kmwc-spotlight__trigger, .kmwc-spotlight')).toHaveCount(0);
    const isPrevented = await page.evaluate(() => {
      const event = new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(isPrevented).toBe(false);
  });

  test('mountExamplesKit() again after late content: one of everything, and new sections get their copy-link', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'built', 'the kit module is imported from the devkit source, which only the dev server serves');
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    const kitModuleUrl = `/@fs/${fileURLToPath(new URL('../../src/examples/kit.js', import.meta.url)).replace(/\\/g, '/').replace(/^\//, '')}`;
    await page.evaluate(async (moduleUrl) => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = '<h2>BU99 · Rendered later</h2><p>late</p>';
      document.querySelector('.container')!.append(card);
      const { mountExamplesKit } = await import(moduleUrl);
      mountExamplesKit();
      mountExamplesKit();
    }, kitModuleUrl);
    for (const selector of ['.kmwc-spotlight__trigger', '.kmwc-spotlight', '.kmwc-theme-switch', '.kmwc-chapter-nav', '.kmwc-page-footer']) {
      await expect(page.locator(selector), selector).toHaveCount(1);
    }
    const headings = page.locator('.container > .card > h2');
    await expect(page.locator('.container > .card > h2 .kmwc-copy-link')).toHaveCount(await headings.count()); // one each, the late one too
    await expect(page.locator('.kmwc-chapter-nav__item', { hasText: 'BU99' })).toHaveCount(1);
    await page.keyboard.press('Control+k'); // one listener: a press opens (two would toggle it shut again)
    await expect(page.locator('.kmwc-spotlight__container')).toBeVisible();
  });

  test('section anchors: a repeated heading gets -2, an id the page set is kept', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.querySelector('.container')!.insertAdjacentHTML(
          'beforeend',
          '<div class="card"><h2>Twin chapter</h2></div><div class="card"><h2>Twin chapter</h2></div><div class="card" id="kept-id"><h2>Kept</h2></div>'
        );
      });
    });
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-chapter-nav__toggle')).toBeAttached();
    const ids = await page.locator('.container > .card').evaluateAll((cards) => cards.slice(-3).map((card) => card.id));
    expect(ids).toEqual(['twin-chapter', 'twin-chapter-2', 'kept-id']);
    const hrefs = await page.locator('.kmwc-chapter-nav__item').evaluateAll((links) => links.slice(-3).map((link) => link.getAttribute('href')));
    expect(hrefs).toEqual(['#twin-chapter', '#twin-chapter-2', '#kept-id']);
  });

  test('building blocks: the kit wires controls, call buttons, logs and clears on a real page (no page script)', async ({ page }) => {
    await page.goto('/examples-blocks.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const controlsSubject = page.locator('#bb-controls');
    await expect(controlsSubject).toHaveAttribute('label', 'Driven by the row');
    await page.locator('#bb-controls-active').check();
    await expect(controlsSubject).toHaveAttribute('active', '');
    // The component toggles itself: the checkbox follows the reflected attribute.
    await controlsSubject.click();
    await expect(controlsSubject).not.toHaveAttribute('active');
    await expect(page.locator('#bb-controls-active')).not.toBeChecked();

    await page.locator('[data-kmwc-call^="bb-actions:"]').nth(0).click();
    await expect(page.locator('#bb-actions-result')).toHaveText('true');
    await expect(page.locator('#bb-actions')).toHaveAttribute('active', '');
    await page.locator('[data-kmwc-call^="bb-actions:"]').nth(1).click();
    await expect(page.locator('#bb-actions .pg__label')).toHaveText('Set by a button'); // a property: the component re-renders

    // BB04: a control panel framed like a pure-admin card — header (title … actions at its end), the
    // columns, footer (actions at its end); Reset puts the switches back; the log keeps its distance.
    const panel = page.locator('.control-panel:has(#bb-full-active)');
    const layout = await panel.evaluate((element) => {
      const box = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
      const log = document.getElementById('bb-full-log')!;
      return {
        headerActionsRight: box('.control-panel__header .control-actions').right,
        footerActionsRight: box('.control-panel__footer .control-actions').right,
        panelRight: element.getBoundingClientRect().right,
        titleLeft: box('.control-panel__title').left,
        titleSize: parseFloat(getComputedStyle(element.querySelector('.control-panel__title')!).fontSize),
        panelLeft: element.getBoundingClientRect().left,
        logGap: log.getBoundingClientRect().top - log.previousElementSibling!.getBoundingClientRect().bottom,
      };
    });
    expect(layout.headerActionsRight).toBeCloseTo(layout.panelRight, 0);
    expect(layout.footerActionsRight).toBeCloseTo(layout.panelRight, 0);
    expect(layout.titleLeft).toBeCloseTo(layout.panelLeft, 0);
    expect(layout.titleSize, 'a label for the switches, not a section heading (.card h3)').toBeLessThan(16);
    expect(layout.logGap).toBeGreaterThanOrEqual(11);
    // The log below the component, its Clear log in the panel's footer.
    await page.locator('#bb-full').click();
    await expect(page.locator('#bb-full-log .log-line')).toHaveCount(1);
    await expect(page.locator('#bb-full-log .log-line')).toContainText('"isActive": true');
    await panel.locator('.control-panel__footer').getByRole('button', { name: 'Clear log' }).click();
    await expect(page.locator('#bb-full-log .log-line')).toHaveCount(0);
    await page.locator('#bb-full-label').fill('Changed');
    await expect(page.locator('#bb-full')).toHaveAttribute('label', 'Changed');
    await panel.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('#bb-full-label')).toHaveValue('The whole section');
    await expect(page.locator('#bb-full')).toHaveAttribute('label', 'The whole section');
    await page.evaluate(() => localStorage.clear());
  });

  test('a control panel: fieldset columns with legends on one line, normal-size switches, wrapping on a phone, wired to the component', async ({ page }) => {
    await page.goto('/examples-blocks.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const panel = page.locator('.control-row:has(#sel-multiple)');
    const getStyles = () =>
      panel.evaluate((row) => ({
        legendTops: [...row.querySelectorAll('legend')].map((legend) => Math.round(legend.getBoundingClientRect().top)),
        legendSize: parseFloat(getComputedStyle(row.querySelector('legend')!).fontSize),
        switchSize: parseFloat(getComputedStyle(row.querySelector('fieldset > label')!).fontSize),
        border: getComputedStyle(row.querySelector('fieldset')!).borderTopStyle,
      }));
    const desktop = await getStyles();
    expect(new Set(desktop.legendTops).size, 'every heading on one line').toBe(1);
    expect(desktop.switchSize, 'switches keep the text size; only the heading is small').toBeGreaterThan(desktop.legendSize);
    expect(desktop.border).toBe('none');

    const picker = page.locator('#ex-selection');
    await expect(picker).toHaveAttribute('multiple', 'true');
    await page.locator('#sel-multiple').uncheck();
    await expect(picker).toHaveAttribute('multiple', 'false'); // on by default: unticked says so
    await page.locator('#sel-dir-rtl').check();
    await expect(picker).toHaveAttribute('dir', 'rtl');

    await page.setViewportSize(VIEWPORTS.phonePortrait);
    expect(new Set((await getStyles()).legendTops).size, 'the columns wrap to rows').toBeGreaterThan(1);
    await page.evaluate(() => localStorage.clear());
  });

  test('a .controls row under a component keeps its distance; after a paragraph the spacing is the paragraph\'s', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.querySelector('.container')!.insertAdjacentHTML(
          'beforeend',
          '<div class="card" id="row-spacing"><web-playground id="row-field"></web-playground><div class="controls" id="row-under-field"><button type="button">Jump</button></div>' +
            '<p id="row-text">Text above a row.</p><div class="controls" id="row-under-text"><button type="button">Go</button></div></div>'
        );
      });
    });
    await page.goto('/examples-basic.html');
    const getGap = (aboveSelector: string, rowSelector: string) =>
      page.evaluate(([above, row]) => document.querySelector(row)!.getBoundingClientRect().top - document.querySelector(above)!.getBoundingClientRect().bottom, [aboveSelector, rowSelector]);
    // BU10 in web-multiselect: the jump buttons sat flush against the picker.
    expect(await getGap('#row-field', '#row-under-field')).toBeGreaterThanOrEqual(11);
    const paragraphMargin = await page.locator('#row-text').evaluate((paragraph) => parseFloat(getComputedStyle(paragraph).marginBottom));
    expect(paragraphMargin).toBeGreaterThan(12);
    expect(await getGap('#row-text', '#row-under-text'), 'margins collapse: no extra space after a paragraph').toBeCloseTo(paragraphMargin, 0);
  });

  test('columns under a log keep their distance; with --align-end their components sit level whatever wraps above them', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const buttons = (count: number) => Array.from({ length: count }, (_, index) => `<button type="button">A long action label ${index}</button>`).join('');
        document.querySelector('.container')!.insertAdjacentHTML(
          'beforeend',
          // Inside a demo area, as in a <kmwc-demo> preview: the log panel has no margin of its own there.
          '<div class="card"><div class="demo-area"><div class="log-panel" id="cols-log" data-empty="(nothing yet)"></div>' +
            `<div class="field-row field-row--align-end" id="cols" style="width: 640px"><div class="field-grow"><div class="controls">${buttons(1)}</div><web-playground id="cols-left"></web-playground></div>` +
            `<div class="field-grow"><div class="controls">${buttons(4)}</div><web-playground id="cols-right"></web-playground></div></div></div></div>`
        );
      });
    });
    await page.goto('/examples-basic.html');
    const getBox = (selector: string) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().toJSON());
    expect((await getBox('#cols')).top - (await getBox('#cols-log')).bottom).toBeGreaterThanOrEqual(11);
    const [left, right] = [await getBox('#cols-left'), await getBox('#cols-right')];
    expect(right.top, 'the right column wraps its buttons to more rows').toBeGreaterThan(left.top - 1);
    expect(right.bottom).toBeCloseTo(left.bottom, 0);
  });

  test('controls persistence writes checkbox: / value: ids and still restores the pre-rc20 chk: / val: ones', async ({ page }) => {
    const storageKey = 'web-playground:examples:controls:basic';
    await page.goto('/examples-basic.html');
    await page.evaluate((key) => {
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify({ 'chk:bu-active': true, 'val:bu-label': 'Old ids' }));
    }, storageKey);
    await page.reload();
    await expect(page.locator('#bu-active')).toBeChecked();
    await expect(page.locator('#bu-label')).toHaveValue('Old ids');
    await expect(page.locator('#ex-basic')).toHaveAttribute('active', '');
    await page.locator('#bu-label').fill('New ids');
    const getSaved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), storageKey);
    await expect.poll(getSaved).toMatchObject({ 'checkbox:bu-active': true, 'value:bu-label': 'New ids' });
    expect(Object.keys(await getSaved()).filter((id) => /^(chk|val):/.test(id))).toEqual([]);
  });

  test('localStorage unavailable (private mode, a sandbox): the kit still mounts, the theme switch and controls still work', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
    });
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    await page.locator('.kmwc-theme-switch').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('#bu-active').check();
    await expect(page.locator('#ex-basic')).toHaveAttribute('active', '');
  });

  test("theme 'auto' follows the OS colour scheme, live", async ({ page }) => {
    await page.goto('/examples-devkit.html');
    await page.evaluate(() => localStorage.setItem('kmwc:examples:theme', 'auto'));
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'auto');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 23, 42)');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 249, 250)');
  });

  test('copy-link: when the async clipboard API fails, the execCommand fallback copies and it is announced', async ({ page }) => {
    await attachClipboardRecorder(page, { shouldFail: ['writeText'] });
    await page.goto('/examples-basic.html');
    const copyButton = page.locator('#bu01-label-active-state h2 .kmwc-copy-link');
    await page.locator('#bu01-label-active-state h2').hover();
    await copyButton.click();
    await expect(copyButton).toHaveClass(/kmwc-copy-link--copied/);
    expect(await getClipboardText(page)).toBe('https://examples.web-playground.keenmate.dev/examples-basic.html#bu01-label-active-state');
    await expect(page.locator('.kmwc-live-region')).toHaveText('Copied to the clipboard');
  });

  test('a short code link resolves on arrival (#th2 → TH02)', async ({ page }) => {
    await page.setViewportSize(SHORT_DESKTOP);
    await page.goto('/examples-devkit.html#summary');
    await expect(page.locator('h2', { hasText: 'Summary' })).toBeInViewport();
    await page.goto('/examples-theming.html#th2');
    await expect(page.locator('h2', { hasText: 'TH02' })).toBeInViewport();
  });

  test('controls persistence restores and re-applies across reloads', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.locator('#bu-label').fill('Persisted!');
    await page.locator('#bu-active').check();
    await page.reload();
    await expect(page.locator('#bu-label')).toHaveValue('Persisted!');
    await expect(page.locator('#ex-basic .pg__label')).toHaveText('Persisted!');
    await expect(page.locator('#ex-basic')).toHaveAttribute('active', '');
    const storageKeys = await page.evaluate(() => Object.keys(localStorage));
    expect(storageKeys).toContain('web-playground:examples:controls:basic');
  });

  test('controls persistence skips a saved select value no option offers', async ({ page }) => {
    // The page has no select of its own: add one to .controls before the page's script runs.
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const controls = document.querySelector('.controls');
        if (!controls) return;
        observer.disconnect();
        controls.insertAdjacentHTML('beforeend', '<select id="bu-mode"><option value="single">single</option><option value="multiple" selected>multiple</option></select>');
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/examples-basic.html');
    // 'multi' = a value saved before the option was renamed.
    await page.evaluate(() => localStorage.setItem('web-playground:examples:controls:basic', JSON.stringify({ 'value:bu-mode': 'multi', 'value:bu-label': 'Still restored' })));
    await page.reload();
    await expect(page.locator('#bu-mode')).toHaveValue('multiple');
    await expect(page.locator('#bu-label')).toHaveValue('Still restored');
    // A value that still exists is restored — from state saved before rc20 (`val:`) too.
    await page.evaluate(() => localStorage.setItem('web-playground:examples:controls:basic', JSON.stringify({ 'val:bu-mode': 'single' })));
    await page.reload();
    await expect(page.locator('#bu-mode')).toHaveValue('single');
  });

  test('an index card lifts on hover, but not with reduced motion', async ({ page }) => {
    await page.goto('/index.html');
    const card = page.locator('.kmwc-index__card').first();
    const getTransform = () => card.evaluate((element) => getComputedStyle(element).transform);
    await card.hover();
    await expect.poll(getTransform).not.toBe('none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.mouse.move(0, 0);
    await card.hover();
    await expect.poll(getTransform).toBe('none');
  });

  test('index page renders from the registry, with cross-page nav', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.kmwc-index__header h1')).toHaveText('Web Playground');
    await expect(page.locator('.kmwc-index__card')).toHaveCount(9);
    await expect(page.locator('.kmwc-index__version')).toHaveText(/^v0\.1\.0/);
    // Footer: the devkit that built the page, next to the Keenmate / GitHub links.
    const devkitLink = page.locator('.kmwc-index__footer .kmwc-index__devkit');
    await expect(devkitLink).toHaveText(`web-components-devkit v${DEVKIT_VERSION}`);
    await expect(devkitLink).toHaveAttribute('href', 'https://github.com/keenmate/web-components');
    await expect(page.locator('.kmwc-chapter-nav__item')).toHaveCount(9);
    await expect(page.locator('.kmwc-copy-link')).toHaveCount(0);
    // The index keeps its own footer; the kit's page footer is for the other pages.
    await expect(page.locator('.kmwc-page-footer')).toHaveCount(0);
  });

  test('every example page ends with the footer', async ({ page }) => {
    await page.goto('/examples-basic.html');
    const footer = page.locator('.kmwc-page-footer');
    await expect(footer).toHaveCount(1);
    // Inside the layout's container, after the page's own content.
    await expect(page.locator('body > .container > .kmwc-page-footer:last-child')).toHaveCount(1);
    await expect(footer).toContainText('Created by Keenmate s.r.o.');
    const devkitLink = footer.locator('.kmwc-page-footer__devkit');
    await expect(devkitLink).toHaveText(`web-components-devkit v${DEVKIT_VERSION}`);
    await expect(devkitLink).toHaveAttribute('href', 'https://github.com/keenmate/web-components');
  });

  test('form controls: one height, accent states, opt-out with .kmwc-native', async ({ page }) => {
    await page.goto('/examples-forms.html');
    // A page's own row (no .controls): buttons, select and input line up at --kmwc-control-height.
    const heights = await page.locator('#fc-row').evaluate((row) =>
      [...row.querySelectorAll('button, select, input')].map((element) => element.getBoundingClientRect().height));
    expect(new Set(heights)).toEqual(new Set([36]));
    await expect(page.locator('#fc-row')).toHaveCSS('display', 'flex'); // examples-local.css is linked
    // Checked checkbox / switch fill with the accent (the registry's accent for web-playground, #78716c).
    await expect(page.locator('.card').nth(3).locator('input:checked:not(:disabled)')).toHaveCSS('background-color', 'rgb(120, 113, 108)');
    await expect(page.locator('#fc-indeterminate')).toHaveCSS('background-color', 'rgb(120, 113, 108)');
    await expect(page.locator('input[role="switch"]:checked')).toHaveCSS('background-color', 'rgb(120, 113, 108)');
    // Focus: the focus colour (--kmwc-focus-color: the accent moved just far enough for 3:1, not the raw fill).
    const focusColor = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('span'));
      probe.style.color = 'var(--kmwc-focus-color)';
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    await page.locator('#fc-text').focus();
    await expect(page.locator('#fc-text')).toHaveCSS('border-top-color', focusColor);
    // .kmwc-native keeps the browser's controls.
    await expect(page.locator('.kmwc-native input[type="checkbox"]')).toHaveCSS('appearance', 'auto');
    await expect(page.locator('.kmwc-native select')).not.toHaveCSS('height', '36px');
    // The scaffold component's CSS no longer resets box-sizing on the page.
    await expect(page.locator('.card').first()).toHaveCSS('box-sizing', 'border-box');
  });

  test('tables: any table styled, modifiers, compact controls, opt-out', async ({ page }) => {
    await page.goto('/examples-tables.html');
    const headerFill = await page.locator('#tb-bare th').first().evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(headerFill).not.toBe('rgba(0, 0, 0, 0)');
    await expect(page.locator('#tb-bare td').first()).toHaveCSS('border-bottom-style', 'solid');
    await expect(page.locator('#tb-bare td.num').first()).toHaveCSS('text-align', 'end');
    // .reference-table keeps its full width and boxed cells.
    const widths = await page.locator('#tb-reference').evaluate((table) => {
      const style = getComputedStyle(table.parentElement!);
      return [table.getBoundingClientRect().width, table.parentElement!.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)];
    });
    expect(Math.abs(widths[0] - widths[1])).toBeLessThan(1);
    await expect(page.locator('#tb-reference td').first()).toHaveCSS('border-left-style', 'solid');
    // Its first column keeps names whole (code elsewhere breaks anywhere).
    await expect(page.locator('#tb-reference td:first-child code').first()).toHaveCSS('white-space', 'nowrap');
    await expect(page.locator('#tb-reference td:nth-child(3) code').first()).not.toHaveCSS('white-space', 'nowrap');
    // No code in a table splits mid-word to squeeze a column (`fals|e`): each is one line box.
    const splitCodes = await page.locator('#tb-reference code').evaluateAll((codes) =>
      codes.filter((code) => code.getClientRects().length > 1).map((code) => code.textContent));
    expect(splitCodes).toEqual([]);
    // .table-compact lowers the control height for the controls in it.
    for (const selector of ['input[type="text"]', 'select', 'button']) {
      await expect(page.locator(`#tb-compact ${selector}`).first()).toHaveCSS('height', '28px');
    }
    // kmwc-native: no kit fill.
    await expect(page.locator('table.kmwc-native th').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });

  test('tables: on a phone a reference table stacks into labelled cards, .table-scroll keeps its grid', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    await page.goto('/examples-tables.html');
    // Stacked: no header row, every row a card, each cell labelled with its column's header.
    await expect(page.locator('#tb-reference thead')).toHaveCSS('display', 'none');
    await expect(page.locator('#tb-reference tbody tr').first()).toHaveCSS('display', 'block');
    const typeCell = page.locator('#tb-reference tbody tr').first().locator('td').nth(1);
    await expect(typeCell).toHaveAttribute('data-label', 'Type');
    expect(await typeCell.evaluate((cell) => getComputedStyle(cell, '::before').content)).toBe('"Type"');
    // The title cell shows no label; display: block mustn't cost the table its semantics.
    expect(await page.locator('#tb-reference tbody td:first-child').first().evaluate((cell) => getComputedStyle(cell, '::before').content)).toBe('none');
    await expect(page.locator('#tb-reference')).toHaveAttribute('role', 'table');
    await expect(typeCell).toHaveAttribute('role', 'cell');
    await expect(page.locator('#tb-reference th').first()).toHaveAttribute('role', 'columnheader');
    // .table-stack opts another table in; a label the page wrote wins.
    await expect(page.locator('#tb-stack tbody tr').first()).toHaveCSS('display', 'block');
    await expect(page.locator('#tb-stack tbody tr').nth(1).locator('td').nth(2)).toHaveAttribute('data-label', 'Fires');
    // Rows a page script writes after load (a live readout) are labelled too.
    await page.locator('#tb-stack tbody').evaluate((body) => {
      body.innerHTML = '<tr><td><code>open</code></td><td><code>{}</code></td><td>Late row.</td></tr>';
    });
    await expect(page.locator('#tb-stack tbody td').nth(1)).toHaveAttribute('data-label', 'Detail');
    await expect(page.locator('#tb-stack tbody tr').first()).toHaveAttribute('role', 'row');
    // .table-scroll stays a grid that scrolls inside its card.
    await expect(page.locator('#tb-scroll tbody tr').first()).toHaveCSS('display', 'table-row');
    await expect(page.locator('#tb-scroll')).toHaveCSS('overflow-x', 'auto');
    await expect(page.locator('#tb-scroll td').first()).not.toHaveAttribute('data-label');
    // A phone's overlay scrollbar is drawn inside the box: room for it under the last row.
    const scrollbarRoom = await page.locator('#tb-scroll').evaluate((table) =>
      table.getBoundingClientRect().bottom - table.querySelector('tbody tr:last-child')!.getBoundingClientRect().bottom);
    expect(scrollbarRoom).toBeGreaterThanOrEqual(8);
    // Nothing widens the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test('demo code: on a phone the code scrolls sideways under its copy button, which stays put', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    await page.goto('/examples-tables.html');
    const codeBlock = page.locator('.card', { has: page.locator('#tb-striped') }).locator('.kmwc-demo__code');
    const getButtonOffset = () => codeBlock.evaluate((block) =>
      block.getBoundingClientRect().right - block.querySelector('.kmwc-demo__copy')!.getBoundingClientRect().right);
    const offsetBefore = await getButtonOffset();
    // Swipe whichever box scrolls (the block itself was the bug).
    const scrolled = await codeBlock.evaluate((block) => {
      const scroller = [block, block.querySelector('pre')!].find((element) => element.scrollWidth > element.clientWidth)!;
      scroller.scrollLeft = 200;
      return scroller.scrollLeft;
    });
    expect(scrolled).toBeGreaterThan(0); // the code is wider than the phone
    expect(await getButtonOffset()).toBe(offsetBefore);
  });

  test('widgets: log panels, event log, pills, status dots, CSS-variable readout', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    // Light and dark log panels differ; the dark one is the console background.
    const backgrounds = await page.evaluate(() => ['wg-log-light', 'wg-log-dark', 'wg-event-log'].map((id) =>
      getComputedStyle(document.getElementById(id)!).backgroundColor));
    expect(backgrounds[0]).not.toBe(backgrounds[1]);
    expect(backgrounds[2]).toBe(backgrounds[1]);
    // The legacy .event-log is a .log-panel--dark: same text colour, size and timeline rows.
    for (const property of ['color', 'font-size', 'padding-left'] as const) {
      const [panelValue, eventLogValue] = await page.evaluate((name) => ['wg-log-dark', 'wg-event-log'].map((id) =>
        getComputedStyle(document.getElementById(id)!)[name]), property);
      expect(eventLogValue, property).toBe(panelValue);
    }
    await expect(page.locator('#wg-event-log .event-entry').first()).toHaveCSS('display', 'flex');
    const detailLefts = await page.locator('#wg-event-log .event-name').evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().left));
    expect(new Set(detailLefts).size).toBe(1); // the time column has one width
    // A wrapped detail stays in its column: the warn entry is taller, the time cell keeps one line.
    const warnEntry = page.locator('#wg-event-log .event-entry.log-line--warn');
    const timeHeight = await warnEntry.locator('.event-time').evaluate((cell) => cell.getBoundingClientRect().height);
    expect(timeHeight).toBeLessThan(25);
    await expect(warnEntry.locator('.event-name')).toHaveCSS('color', 'rgb(252, 211, 77)');
    await expect(page.locator('#wg-log-light')).toHaveCSS('overflow-y', 'auto');
    // Each pill / dot tone is its own colour.
    const pillColors = await page.locator('#wg-pills .pill').evaluateAll((pills) => pills.map((pill) => getComputedStyle(pill).color));
    expect(new Set(pillColors).size).toBe(5); // --muted is the neutral default
    const dotColors = await page.locator('#wg-dots .status-dot').evaluateAll((dots) => dots.map((dot) => getComputedStyle(dot).backgroundColor));
    expect(new Set(dotColors).size).toBe(5);
    // The sliders restyle the box and the readout follows.
    await expect(page.locator('#wg-sliders')).toHaveCSS('display', 'grid');
    await page.locator('#wg-padding').fill('30');
    await expect(page.locator('#wg-padding-value')).toHaveText('30px');
    await expect(page.locator('#wg-box')).toHaveCSS('padding-left', '30px');
    await expect(page.locator('#wg-inner')).toHaveText(/^\d+px$/);
  });

  test('log lines: tones per theme, indentation, timeline columns, text log and empty placeholder', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const toneColors = (panelId: string) => page.locator(`#${panelId} .log-line`).evaluateAll((lines) =>
      lines.map((line) => getComputedStyle(line).color));
    // Five tones plus the untoned lines: every tone its own colour, on both panels.
    for (const panelId of ['wg-log-light', 'wg-log-dark']) {
      expect(new Set(await toneColors(panelId)).size).toBe(6);
    }
    // The dark panel uses the console tints, not the light theme's dark text.
    const [lightWarn, darkWarn] = await Promise.all(['wg-log-light', 'wg-log-dark'].map((panelId) =>
      page.locator(`#${panelId} .log-line--warn`).evaluate((line) => getComputedStyle(line).color)));
    expect(lightWarn).not.toBe(darkWarn);
    expect(darkWarn).toBe('rgb(252, 211, 77)');
    // Indentation survives; the action line is bold.
    await expect(page.locator('#wg-log-light .log-line').nth(2)).toHaveCSS('white-space', 'pre-wrap');
    await expect(page.locator('#wg-log-light .log-line--action')).toHaveCSS('font-weight', '600');
    // Timeline: a line with cells is a row; the name takes the line's tone; the panel grows.
    const timelineLine = page.locator('#wg-timeline .log-line').nth(2);
    await expect(timelineLine).toHaveCSS('display', 'flex');
    await expect(page.locator('#wg-timeline .log-line--action')).toHaveCSS('display', 'block');
    const nameColor = await timelineLine.locator('.log-line__name').evaluate((cell) => getComputedStyle(cell).color);
    expect(nameColor).toBe(await timelineLine.evaluate((line) => getComputedStyle(line).color));
    await expect(page.locator('#wg-timeline')).toHaveCSS('max-height', 'none');
    const seqLefts = await page.locator('#wg-timeline .log-line__time').evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().left));
    expect(new Set(seqLefts).size).toBe(1); // the columns line up
    // On a wide screen the detail sits beside the cells.
    const hookLine = page.locator('#wg-timeline .log-line--info');
    const besideTops = await hookLine.evaluate((line) => [line.querySelector('.log-line__name')!, line.lastElementChild!].map((cell) => cell.getBoundingClientRect().top));
    expect(besideTops[1]).toBe(besideTops[0]);
    // A text log keeps its line breaks; the placeholder shows only while empty.
    const textLog = page.locator('#wg-text-log');
    const placeholder = () => textLog.evaluate((log) => getComputedStyle(log, '::before').content);
    expect(await placeholder()).toBe('"(nothing yet)"');
    await page.locator('#wg-text-append').click();
    await expect(textLog).toContainText('  width:');
    expect(await placeholder()).toBe('none');
    const lineHeight = await textLog.evaluate((log) => parseFloat(getComputedStyle(log).lineHeight));
    const textHeight = await textLog.evaluate((log) => log.scrollHeight - parseFloat(getComputedStyle(log).paddingTop) * 2);
    expect(Math.round(textHeight / lineHeight)).toBe(2);
    // .mono: the monospace font without the code chip.
    const monoFont = await page.locator('#wg-mono').evaluate((element) => getComputedStyle(element).fontFamily);
    expect(monoFont).toBe(await page.locator('#wg-json').evaluate((element) => getComputedStyle(element).fontFamily));
    expect(monoFont).not.toBe(await page.locator('h1').evaluate((element) => getComputedStyle(element).fontFamily));
  });

  test('appendLogLine: timeline lines with variants and JSON detail; an indented innerHTML entry shows no gaps', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const log = page.locator('#wg-append-log');
    for (let click = 0; click < 4; click += 1) await page.locator('#wg-append-log-button').click();
    const lines = log.locator('.log-line');
    await expect(lines).toHaveCount(4);
    // A timeline row: time, name, then the detail.
    await expect(lines.first()).toHaveCSS('display', 'flex');
    await expect(lines.first().locator('.log-line__name')).toHaveText('change');
    await expect(lines.first().locator('.log-line__time')).toHaveText(/\d/);
    // A JSON detail is pretty-printed and keeps its line breaks.
    const detail = lines.first().locator('> :last-child');
    await expect(detail).toHaveText(/\{\n {2}"value": \[/);
    const [detailHeight, lineHeight] = await detail.evaluate((cell) => [cell.getBoundingClientRect().height, parseFloat(getComputedStyle(cell).lineHeight)]);
    expect(detailHeight).toBeGreaterThan(lineHeight * 3);
    // variant → the line's modifier; the name takes the line's colour.
    expect(await lines.evaluateAll((elements) => elements.map((element) => element.className))).toEqual([
      'log-line', 'log-line log-line--info', 'log-line log-line--warn', 'log-line log-line--ok',
    ]);
    const warning = lines.nth(2);
    expect(await warning.locator('.log-line__name').evaluate((cell) => getComputedStyle(cell).color))
      .toBe(await warning.evaluate((line) => getComputedStyle(line).color));
    // A page's own entry built from an indented template: its whitespace doesn't render as gaps.
    const heights = await page.locator('#wg-event-log').evaluate((panel) => {
      const add = (html: string) => { panel.insertAdjacentHTML('beforeend', html); return (panel.lastElementChild as HTMLElement).getBoundingClientRect().height; };
      const indented = add(`
        <div class="event-log-item">
          <div>
            <span class="event-time">21:12:33</span>
            <span class="event-name">close</span>
          </div>
        </div>`);
      const compact = add('<div class="event-log-item"><div><span class="event-time">21:12:33</span> <span class="event-name">close</span></div></div>');
      return { indented, compact };
    });
    expect(heights.indented).toBe(heights.compact);
  });

  test('notes: the four variants are the contract roles, each its own colour', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const edgeColors = await page.locator('#wg-notes .note').evaluateAll((notes) => notes.map((note) => getComputedStyle(note).borderLeftColor));
    expect(new Set(edgeColors).size).toBe(5); // accent + info / success / warning / danger
    const danger = page.locator('#wg-notes .note.danger');
    expect(await danger.evaluate((note) => getComputedStyle(note).borderLeftColor))
      .toBe(await danger.locator('.note-title').evaluate((title) => getComputedStyle(title).color));
  });

  test('theming control panel: header on one line, small uppercase section titles with a rule', async ({ page }) => {
    await page.goto('/examples-forms.html');
    const header = page.locator('#fc-control-panel .controls-header');
    await expect(header).toHaveCSS('display', 'flex');
    const [titleTop, buttonTop] = await header.evaluate((row) => [row.querySelector('h2')!, row.querySelector('button')!].map((element) => element.getBoundingClientRect().top));
    expect(Math.abs(titleTop - buttonTop)).toBeLessThan(20); // same line
    const sectionTitle = page.locator('#fc-control-colors h3');
    await expect(sectionTitle).toHaveCSS('text-transform', 'uppercase');
    await expect(sectionTitle).toHaveCSS('border-bottom-style', 'solid');
    await expect(page.locator('#fc-control-colors .section-desc')).toHaveCSS('font-size', '12px');
    await expect(page.locator('#fc-control-panel .control-section').last()).toHaveCSS('margin-bottom', '0px');
  });

  test('check list and a highlighted table cell', async ({ page }) => {
    await page.goto('/examples-forms.html');
    const boxes = await page.locator('#fc-check-list input').evaluateAll((inputs) => inputs.map((input) => input.getBoundingClientRect().left));
    expect(new Set(boxes).size).toBe(1); // one per line, aligned
    const rows = await page.locator('#fc-check-list > label').evaluateAll((labels) => labels.map((label) => label.getBoundingClientRect().top));
    expect(rows[0]).toBeLessThan(rows[1]);
    await page.goto('/examples-tables.html');
    const highlighted = await page.locator('#tb-cell td.is-highlight').first().evaluate((cell) => getComputedStyle(cell).backgroundColor);
    const plain = await page.locator('#tb-cell td:not(.is-highlight)').nth(1).evaluate((cell) => getComputedStyle(cell).backgroundColor);
    expect(highlighted).not.toBe(plain);
  });

  test('on a phone no example page is wider than the screen (tables scroll in their card)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    for (const pageName of ['examples-basic', 'examples-theming', 'examples-devkit', 'examples-forms', 'examples-tables', 'examples-widgets']) {
      await page.goto(`/${pageName}.html`);
      await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(widths[0], `${pageName} is wider than the phone`).toBeLessThanOrEqual(widths[1]);
    }
    await page.goto('/examples-tables.html');
    await expect(page.locator('#tb-striped')).toHaveCSS('overflow-x', 'auto');
  });

  test('on a phone a wide pre in a grid item and long code in a .controls button stay inside the screen', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    await page.goto('/examples-basic.html');
    await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
    const longCode = 'element.setAttribute("a-very-long-attribute-name", "a-very-long-attribute-value")';
    await page.evaluate((code) => {
      const card = document.querySelector('.card')!;
      for (const gridClass of ['grid', 'grid-2', 'card-grid']) {
        card.insertAdjacentHTML('beforeend', `<div class="${gridClass}"><div><pre>${code} ${code}</pre></div></div>`);
      }
      card.insertAdjacentHTML('beforeend', `<div class="controls"><button type="button"><code>${code.replaceAll(' ', '')}</code></button></div>`);
    }, longCode);
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
  });

  test('on a phone a timeline detail drops under its cells instead of being squeezed', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phonePortrait);
    await page.goto('/examples-widgets.html');
    const hookLine = page.locator('#wg-timeline .log-line--info'); // long source name
    const [nameBox, detailBox, lineBox] = await hookLine.evaluate((line) =>
      [line.querySelector('.log-line__name')!, line.lastElementChild!, line].map((element) => element.getBoundingClientRect().toJSON()));
    expect(detailBox.top).toBeGreaterThanOrEqual(nameBox.bottom - 0.5); // its own line (sub-pixel rounding differs per engine)
    expect(detailBox.width).toBeGreaterThan(lineBox.width * 0.9); // at full width
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
  });

  test('at 320px long inline code breaks instead of widening any page', async ({ page }) => {
    await page.setViewportSize(NARROWEST_PHONE);
    for (const pageName of ['examples-basic', 'examples-theming', 'examples-devkit', 'examples-forms', 'examples-tables', 'examples-widgets']) {
      await page.goto(`/${pageName}.html`);
      await expect(page.locator('.kmwc-spotlight__trigger')).toBeVisible();
      // A heading and a paragraph with one long identifier each (no break opportunity).
      // A heading naming an API outside <code>, and a 250px widget (an inline calendar) in a
      // demo card's demo area — two boxes deep inside the card.
      await page.evaluate(() => document.querySelector('.card')!.insertAdjacentHTML('afterbegin',
        '<h2><code>resolvePresentation(mode,environment,map)</code></h2><p><code>window.components.renderLoaderCallback</code></p>' +
          '<h2>EV05 · getMonthDataCallback&amp;beforeMonthChangeCallback</h2>' +
          '<div class="demo-card"><div class="demo-area"><div style="width: 250px; height: 4px"></div></div></div>'));
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(widths[0], `${pageName} is wider than 320px`).toBeLessThanOrEqual(widths[1]);
    }
    // Code in a pre keeps its lines (the pre scrolls instead).
    await expect(page.locator('pre code').first()).toHaveCSS('overflow-wrap', 'normal');
  });

  test('keys, search matches, field widths, push-end and the readout spacing', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const key = page.locator('#wg-keys kbd').first();
    await expect(key).toHaveCSS('border-bottom-width', '2px');
    await expect(key).toHaveCSS('font-weight', '600');
    const mark = page.locator('#wg-mark mark').first();
    await expect(mark).toHaveCSS('font-weight', '600');
    await expect(mark).toHaveCSS('padding-left', '0px'); // a match inside a word doesn't split it
    expect(await mark.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgb(255, 255, 0)'); // not the browser yellow
    // The spotlight's own key hint keeps its look (its class wins over the kit's kbd).
    await expect(page.locator('.kmwc-spotlight__trigger-key')).toHaveCSS('border-bottom-width', '1px');
    await expect(page.locator('#wg-readout')).toHaveCSS('margin-top', '12px');

    await page.goto('/examples-forms.html');
    const widthOf = (selector: string) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().width);
    expect(await widthOf('#fc-width-number')).toBe(112); // 7rem
    expect(await widthOf('#fc-width-xs')).toBe(64);
    expect(await widthOf('#fc-width-md')).toBe(144);
    expect(await widthOf('#fc-width-select')).toBe(96);
    expect(await widthOf('#fc-name')).toBeGreaterThan(200); // a form group still stretches its field
    const [rowRight, buttonRight] = await page.evaluate(() => [
      document.getElementById('fc-widths')!.getBoundingClientRect().right,
      document.getElementById('fc-push-end')!.getBoundingClientRect().right,
    ]);
    expect(Math.round(buttonRight)).toBe(Math.round(rowRight));
  });

  test('every log tone on both panels passes WCAG AA (4.5:1) in both themes', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.reload();
      for (const panelId of ['wg-log-light', 'wg-log-dark']) {
        for (const line of await page.locator(`#${panelId} .log-line`).all()) {
          const label = `${colorScheme}: ${panelId} ${await line.getAttribute('class')}`;
          expect(await getRenderedContrast(line), label).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('inline code passes WCAG AA (4.5:1) on its chip whatever the accent, light and dark', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    // treeview's mid-dark green read at ~3:1 on the old neutral #2b2b2b chip; navy is the hard case
    // in dark, amber and sky blue in light (the raw accent on the pale chip was ~2–3:1).
    for (const [theme, accentColor] of ['light', 'dark'].flatMap((theme) => ['', '#059669', '#1e3a8a', '#fbbf24', '#38bdf8'].map((accent) => [theme, accent]))) {
      await setThemeAndAccent(page, theme, accentColor);
      const ratio = await getRenderedContrast(page.locator('.card p code').first());
      expect(ratio, `${theme}, accent ${accentColor || 'site default'}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('the accent as text and focus ring stays readable whatever the accent, light and dark', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    // Keenmate navy (web-components-core) is the hard case in dark: its footer links and focus rings
    // were navy on the navy-slate page; amber and sky blue are the hard cases in light.
    await page.locator('.kmwc-theme-switch').focus();
    for (const [theme, accentColor] of ['light', 'dark'].flatMap((theme) => ['', '#041e42', '#1e3a8a', '#fbbf24', '#38bdf8'].map((accent) => [theme, accent]))) {
      await setThemeAndAccent(page, theme, accentColor);
      const themeSwitch = page.locator('.kmwc-theme-switch');
      // The ring is drawn outside the button: measure it against what is behind the button.
      const { foreground: ringColor } = await getRenderedColors(themeSwitch, { foregroundProperty: 'outline-color' });
      const { background: behindSwitch } = await getRenderedColors(themeSwitch.locator('xpath=..'));
      const ratios = {
        footerLink: await getRenderedContrast(page.locator('.kmwc-page-footer a').first()),
        focusRing: getContrastRatio(ringColor, behindSwitch),
      };
      const label = `${theme}, accent ${accentColor || 'site default'}`;
      expect(ratios.footerLink, `${label}: footer link`).toBeGreaterThanOrEqual(4.5);
      expect(ratios.focusRing, `${label}: focus ring (non-text, WCAG 3:1)`).toBeGreaterThanOrEqual(3);
    }
  });

  test('a focused field and checkbox show a 3:1 focus mark whatever the accent, light and dark', async ({ page }) => {
    await page.goto('/examples-forms.html');
    // The input halo was a 3px ring of 5 % accent and the checkbox ring 15 % — next to invisible; both
    // now continue the border in --kmwc-focus-color (base-css-variables 2.3.0): one 2px line, 3:1.
    const textField = page.locator('.card input[type="text"]:not(.kmwc-native)').first();
    const checkbox = page.locator('.card input[type="checkbox"]:not(.kmwc-native)').first();
    for (const [theme, accentColor] of ['light', 'dark'].flatMap((theme) => ['', '#041e42', '#fbbf24', '#38bdf8'].map((accent) => [theme, accent]))) {
      await setThemeAndAccent(page, theme, accentColor);
      const label = `${theme}, accent ${accentColor || 'site default'}`;
      for (const [name, control] of [['text field', textField], ['checkbox', checkbox]] as const) {
        await control.focus();
        await waitForAnimations(control); // the border colour transitions in
        // The mark is the border plus a ring of the same colour outside it: one line, at least 2px.
        const mark = await control.evaluate((element) => {
          const style = getComputedStyle(element);
          const ring = style.boxShadow.match(/^(.+?) 0px 0px 0px ([\d.]+)px$/);
          return { borderColor: style.borderTopColor, borderWidth: parseFloat(style.borderTopWidth), ringColor: ring?.[1], ringWidth: Number(ring?.[2] ?? 0) };
        });
        expect(mark.ringColor, `${label}: ${name} ring in the border colour`).toBe(mark.borderColor);
        expect(mark.borderWidth + mark.ringWidth, `${label}: ${name} focus line width`).toBeGreaterThanOrEqual(2);
        const { foreground: markColor } = await getRenderedColors(control, { foregroundProperty: 'border-top-color' });
        const { background: behindControl } = await getRenderedColors(control.locator('xpath=..'));
        expect(getContrastRatio(markColor, behindControl), `${label}: ${name} focus mark`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test('buttons: kmwc-native opts out; .btn-icon is a control-height square, .btn-sm smaller', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await page.evaluate(() => {
      const card = document.querySelector('.container > .card')!;
      card.insertAdjacentHTML('beforeend', `
        <button id="kit-button">Kit</button>
        <button id="native-button" class="kmwc-native">Native</button>
        <div class="kmwc-native"><button id="inside-native">Inside</button></div>
        <button id="icon-button" class="btn-icon btn-ghost">✕</button>
        <button id="small-icon-button" class="btn-icon btn-sm">✕</button>
        <button id="small-button" class="btn-sm">Small</button>`);
    });
    const readStyle = (id: string) => page.locator(`#${id}`).evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height };
    });
    const kitButton = await readStyle('kit-button');
    expect((await readStyle('native-button')).background).not.toBe(kitButton.background);
    expect((await readStyle('inside-native')).background).not.toBe(kitButton.background);
    const iconButton = await readStyle('icon-button');
    expect(iconButton.width).toBe(iconButton.height);
    expect(iconButton.height).toBe(kitButton.height);
    expect(iconButton.background, 'ghost: no fill').toBe('rgba(0, 0, 0, 0)');
    const smallIconButton = await readStyle('small-icon-button');
    expect(smallIconButton.width).toBe(smallIconButton.height);
    expect(smallIconButton.height).toBeLessThan(kitButton.height);
    expect((await readStyle('small-button')).height).toBe(smallIconButton.height);
  });

  test('hidden hides a kit-styled element; the last .form-group leaves no gap below it', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await page.evaluate(() => {
      document.querySelector('.container > .card')!.insertAdjacentHTML('beforeend', `
        <span id="hidden-pill" class="pill" hidden>Hidden</span>
        <div id="form-groups"><div class="form-group">First</div><div class="form-group" id="last-group">Last</div></div>`);
    });
    await expect(page.locator('#hidden-pill')).toBeHidden();
    const margins = await page.locator('#form-groups .form-group').evaluateAll((groups) => groups.map((group) => getComputedStyle(group).marginBottom));
    expect(margins).toEqual(['24px', '0px']);
  });

  test('a section with data-theme="dark" gets the dark kit colours on a light page', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await setThemeAndAccent(page, 'light', '');
    await page.evaluate(() => {
      const card = document.querySelector('.container > .card')!;
      const darkCard = card.cloneNode(true) as HTMLElement;
      darkCard.id = 'scoped-dark-card';
      darkCard.setAttribute('data-theme', 'dark');
      card.after(darkCard);
    });
    const lightColors = await getRenderedColors(page.locator('.container > .card').first().locator('p').first());
    const darkColors = await getRenderedColors(page.locator('#scoped-dark-card p').first());
    expect(getRelativeLuminance(lightColors.background)).toBeGreaterThan(0.8);
    expect(getRelativeLuminance(darkColors.background), 'the card surface follows the section').toBeLessThan(0.1);
    expect(getContrastRatio(darkColors.foreground, darkColors.background), 'and its text stays readable').toBeGreaterThanOrEqual(4.5);
  });

  test('a resize frame drags horizontally; its width readout follows the measured box and turns narrow below the threshold', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const frame = page.locator('#wg-resize-frame');
    const target = page.locator('#wg-resize-target');
    const readout = page.locator('[data-kmwc-width-readout="wg-resize-target"]');
    await expect(frame).toHaveCSS('resize', 'horizontal');
    await expect(frame).toHaveCSS('border-top-style', 'dashed');
    const getTargetWidth = () => target.evaluate((element) => Math.round(element.getBoundingClientRect().width));

    await expect(readout.locator('strong')).toHaveText(`${await getTargetWidth()}px`);
    await expect(readout).not.toHaveClass(/width-readout--narrow/);

    await frame.evaluate((element) => { element.style.width = '300px'; });
    await expect(readout.locator('strong')).toHaveText(`${await getTargetWidth()}px`);
    await expect(readout).toHaveClass(/width-readout--narrow/);

    await frame.evaluate((element) => { element.style.width = '700px'; });
    await expect(readout.locator('strong')).toHaveText(`${await getTargetWidth()}px`);
    await expect(readout).not.toHaveClass(/width-readout--narrow/);
  });

  test('CSS-variable controls set their variable on the target, show it, list it and reset it — no page script', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const box = page.locator('#wg-box');
    const readout = page.locator('#wg-css-variables');
    // The markup's start values apply on mount.
    await expect(box).toHaveCSS('padding-left', '12px');
    await expect(readout).toHaveText(/#wg-box \{\s*--box-padding: 12px;\s*--box-radius: 6px;\s*\}/);

    await page.locator('#wg-radius').fill('20');
    await expect(page.locator('#wg-radius-value')).toHaveText('20px');
    await expect(box).toHaveCSS('border-top-left-radius', '20px');
    await expect(readout).toContainText('--box-radius: 20px;');
    // Only the target: the page root doesn't get the variable.
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--box-radius'))).toBe('');

    await page.locator('#wg-css-reset').click();
    await expect(page.locator('#wg-radius')).toHaveValue('6');
    await expect(page.locator('#wg-radius-value')).toHaveText('6px');
    await expect(box).toHaveCSS('border-top-left-radius', '6px');
  });



  test('a value readout follows a component on the example page (WG12)', async ({ page }) => {
    await page.goto('/examples-widgets.html');
    const readout = page.locator('[data-kmwc-value-readout="wg-value-source"]');
    await expect(readout).toHaveText('false');
    await page.locator('#wg-value-source').click();
    await expect(readout).toHaveText('true');
  });

  test('a resize frame never starts wider than a phone screen', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: NARROWEST_PHONE });
    const page = await context.newPage();
    await page.goto(`${baseURL}/examples-widgets.html`);
    const isOverflowing = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(isOverflowing).toBe(false);
    await context.close();
  });

  test('the control height leaves the kit copy buttons small', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    const copyLinkHeight = await page.locator('.kmwc-copy-link').first().evaluate((element) => element.getBoundingClientRect().height);
    const demoCopyHeight = await page.locator('.kmwc-demo__copy').first().evaluate((element) => element.getBoundingClientRect().height);
    expect(copyLinkHeight).toBeLessThan(30);
    expect(demoCopyHeight).toBeLessThan(30);
  });

  test('form controls and tables follow a --base-* theme', async ({ page }) => {
    await page.goto('/examples-forms.html');
    await page.evaluate(() => {
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--base-input-border-color', '#ff8800');
      rootStyle.setProperty('--base-input-bg', '#fffbeb');
    });
    await expect(page.locator('#fc-search')).toHaveCSS('border-top-color', 'rgb(255, 136, 0)');
    await expect(page.locator('#fc-search')).toHaveCSS('background-color', 'rgb(255, 251, 235)');
    // (The accent is the site's kmwc.theme.accentColor here, which wins over --base-primary-color.)
    // Dark mode: fields sit on the dark input surface, not the light default.
    await page.evaluate(() => {
      document.documentElement.removeAttribute('style');
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await expect(page.locator('#fc-search')).toHaveCSS('background-color', 'rgb(30, 41, 59)');
  });

  test('theme tokens, local overrides and version badge', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    // The registry's accent (components.json web-playground #78716c) → buttons + header gradient.
    await expect(page.locator('#accent-button')).toHaveCSS('background-color', 'rgb(120, 113, 108)');
    const headerBackground = await page.locator('header').evaluate((element) => getComputedStyle(element).backgroundImage);
    expect(headerBackground).toContain('rgb(120, 113, 108)');
    // Unlayered local CSS beats the layered kit.
    await expect(page.locator('#local-override')).toHaveCSS('color', 'rgb(200, 0, 0)');
    // Badge is stripped from the chapter label.
    await expect(page.locator('.kmwc-chapter-nav__item').first()).toHaveText('DK01 · Accent tokens');
    await expect(page.locator('#page-version')).toHaveText(/^v0\.1\.0/);
    // kmwc.theme styles the demo UI only: the component keeps the contract's default accent.
    const componentAccent = await page.locator('#dk-component').evaluate((element) => getComputedStyle(element).getPropertyValue('--pg-accent-color').trim());
    expect(componentAccent).toBe('#3b82f6');
  });

  test('neutral fills keep their own text colour under a light primary', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    // A light primary flips the on-accent text to black; the secondary button must not follow.
    const colors = await page.evaluate(() => {
      document.documentElement.style.setProperty('--kmwc-accent-color', '#fde047');
      const button = document.createElement('button');
      button.className = 'btn-secondary';
      document.body.append(button);
      return {
        onAccent: getComputedStyle(document.querySelector('header')!).color,
        onNeutral: getComputedStyle(button).color,
      };
    });
    expect(colors.onAccent).toBe('color(srgb 0 0 0)');
    expect(colors.onNeutral).toBe('color(srgb 1 1 1)');
  });

  test('the grey secondary button passes WCAG AA (4.5:1) in both themes, hovered too', async ({ page }) => {
    await page.goto('/examples-forms.html');
    const button = page.locator('button.btn-secondary').first();
    const getRatio = () => getRenderedContrast(button);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme);
      await page.mouse.move(0, 0);
      await waitForAnimations(button); // the background transition
      expect(await getRatio(), `${theme}`).toBeGreaterThanOrEqual(4.5);
      await button.hover();
      await waitForAnimations(button);
      expect(await getRatio(), `${theme} hover`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('theme switch cycles light → dark → auto, persists, and reaches the component', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const html = page.locator('html');
    const themeSwitch = page.locator('.kmwc-theme-switch');
    const componentBackground = () => page.locator('#dk-component').evaluate((element) => getComputedStyle(element).backgroundColor);

    await expect(html).toHaveAttribute('data-theme', 'light');
    expect(await componentBackground()).toBe('rgb(255, 255, 255)');

    await themeSwitch.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 23, 42)');
    await expect(page.locator('#dk-component')).toHaveAttribute('data-context-theme', 'dark'); // core reads the page signal
    expect(await componentBackground()).toBe('rgb(30, 41, 59)');

    await page.reload(); // applied before first paint by the injected bootstrap script
    await expect(html).toHaveAttribute('data-theme', 'dark');

    await themeSwitch.click();
    await expect(html).toHaveAttribute('data-theme', 'auto');
  });

  test('a page that forces window.components.theme keeps its components there; the switch flips only the kit', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const component = page.locator('#dk-component');
    await page.evaluate(() => { (window as unknown as { components: { theme: string } }).components.theme = 'light'; });

    await page.locator('.kmwc-theme-switch').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(15, 23, 42)');
    await expect(component).toHaveAttribute('data-context-theme', 'light'); // forced beats the page signal (color-scheme.md #2)
    expect(await component.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');

    await page.evaluate(() => { (window as unknown as { components: { theme: string } }).components.theme = 'auto'; });
    await expect(component).toHaveAttribute('data-context-theme', 'dark'); // 'auto' hands it back to the switch
  });

  test('fragment pages get the shared layout', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    await expect(page).toHaveTitle('Devkit kit — Web Playground');
    await expect(page.locator('.container > header h1')).toHaveText('Devkit kit');
    await expect(page.locator('.container > header .subtitle')).toHaveText(/^Layout, includes, demos/);
    await expect(page.locator('.container > header .back-link')).toHaveAttribute('href', 'index.html');
    await expect(page.locator('body')).toHaveClass('devkit-page');
    // <link> moved from the fragment into <head> (in a build Vite rewrites its
    // href to a hashed asset — the rule still applies, see the overrides test).
    await expect(page.locator('body link[rel="stylesheet"]')).toHaveCount(0);
    expect(await page.locator('head link[rel="stylesheet"]').count()).toBeGreaterThan(0);
  });

  test('includes: parameters, inner content, nesting, unknown placeholders kept', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    const callout = page.locator('#callout-one');
    await expect(callout).toHaveCount(1);
    await expect(callout.locator('.note .note-title')).toHaveText('From a partial');
    await expect(callout.locator('.note')).toContainText('Inner content goes to {{content}}.');
    await expect(callout.locator('.unknown-placeholder')).toHaveText('{{notAParameter}}');
  });

  test('demos: live markup, generated code blocks, shown script runs, copy works', async ({ page }) => {
    await attachClipboardRecorder(page);
    await page.goto('/examples-devkit.html');
    const demo = page.locator('.kmwc-demo').filter({ has: page.locator('#dk-demo') });
    const codeBlocks = demo.locator('.kmwc-demo__code code');
    await expect(codeBlocks).toHaveCount(2);
    await expect(codeBlocks.nth(0)).toHaveText('<web-playground id="dk-demo" label="Off"></web-playground>');
    await expect(codeBlocks.nth(1)).toContainText("const demo = document.getElementById('dk-demo');");
    await expect(codeBlocks.nth(1)).not.toContainText('data-kmwc-show');

    // The shown script is also the one that runs.
    await page.locator('#dk-demo .pg__root').click();
    await expect(page.locator('#dk-demo .pg__label')).toHaveText('On');

    await demo.locator('.kmwc-demo__copy').first().click();
    expect(await getClipboardText(page)).toBe('<web-playground id="dk-demo" label="Off"></web-playground>');

    // "Copied!" passes WCAG AA on the code surface, which is dark in both themes
    // (the page's success colour is dark green in light mode).
    for (const theme of ['light', 'dark']) {
      const block = demo.locator('.kmwc-demo__code').first();
      await block.evaluate((element, name) => {
        document.documentElement.setAttribute('data-theme', name);
        element.querySelector('.kmwc-demo__copy')!.classList.add('kmwc-demo__copy--copied');
      }, theme);
      const ratio = await getRenderedContrast(block.locator('.kmwc-demo__copy'));
      expect(ratio, theme).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('demo code tabs: one panel at a time, arrow keys move the selection, Hide code is remembered for every demo', async ({ page }) => {
    await page.goto('/examples-devkit.html');
    await page.evaluate(() => localStorage.removeItem('kmwc:examples:demo-code-hidden'));
    await page.reload();
    const demo = page.locator('.kmwc-demo').filter({ has: page.locator('#dk-demo') });
    const tabs = demo.getByRole('tab');
    await expect(tabs).toHaveText(['HTML', 'JS']);
    await expect(demo.getByRole('tabpanel')).toHaveCount(1);
    await expect(demo.getByRole('tabpanel')).toContainText('<web-playground id="dk-demo"');

    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(demo.getByRole('tabpanel')).toContainText("const demo = document.getElementById('dk-demo');");
    await page.keyboard.press('ArrowRight');   // wraps to the first tab, focus follows
    await expect(tabs.nth(0)).toBeFocused();
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');

    // Hide code hides every demo's code, survives a reload; a tab shows that demo's code again.
    await demo.getByRole('button', { name: 'Hide code' }).click();
    await expect(page.locator('.kmwc-demo__code:visible')).toHaveCount(0);
    await expect(demo.getByRole('button', { name: 'Show code' })).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await expect(page.locator('.kmwc-demo__code:visible')).toHaveCount(0);
    await demo.getByRole('tab', { name: 'HTML' }).click();
    await expect(demo.getByRole('tabpanel')).toBeVisible();
    await demo.getByRole('button', { name: 'Hide code' }).click();
    await demo.getByRole('button', { name: 'Show code' }).click();
    expect(await page.evaluate(() => localStorage.getItem('kmwc:examples:demo-code-hidden'))).toBeNull();
    await expect(page.locator('.kmwc-demo').first().getByRole('tabpanel')).toBeVisible();
  });

  test('code highlighting: demo code and opted-in blocks are coloured by the kit tokens, readable in both themes', async ({ page }) => {
    await attachClipboardRecorder(page);
    await page.goto('/examples-devkit.html');
    const demoCode = page.locator('.kmwc-demo').filter({ has: page.locator('#dk-demo') }).locator('.kmwc-demo__code code');
    await expect(demoCode.nth(1).locator('span[style*="--kmwc-code-keyword-color"]').first()).toHaveText('const');
    await expect(page.locator('#dk-highlighted span[style*="--kmwc-code-tag-color"]').first()).toHaveText('script');
    await expect(page.locator('#dk-highlighted')).toContainText('{#if isOpen}');
    await expect(page.locator('#dk-plain span')).toHaveCount(0); // no data-language: left as written

    // A block that names its language gets the Copy button and copies the code as written; a plain one gets none.
    await expect(page.locator('#dk-command .kmwc-demo__copy')).toHaveCount(1);
    await expect(page.locator('#dk-plain button')).toHaveCount(0);
    await page.locator('#dk-highlighted .kmwc-demo__copy').click();
    expect(await getClipboardText(page)).toBe(
      [
        '<script>',
        "    // Closed again by the modal's onclose.",
        '    let isOpen = $state(false);',
        '</script>',
        '',
        '{#if isOpen}',
        '    <Modal title="Settings" onclose={() => (isOpen = false)} />',
        '{/if}',
      ].join('\n'));

    for (const theme of ['light', 'dark']) {
      await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme);
      const failing: string[] = [];
      for (const span of await page.locator('.code-block span[style]').all()) {
        const ratio = await getRenderedContrast(span);
        if (ratio < 4.5) failing.push(`${await span.textContent()} ${await span.getAttribute('style')}: ${ratio.toFixed(2)}`);
      }
      expect(failing, theme).toEqual([]);
    }
  });

});

test.describe('built site only', () => {
  test('version badge carries the build stamp', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'built', 'build-only');
    await page.goto('/index.html');
    await expect(page.locator('.kmwc-index__version')).toHaveText(/^v0\.1\.0 \(built \d{4}-\d\d-\d\dT\d\d:\d\dZ\)$/);
  });
});

/** Run a process without blocking this one (a server in the test must keep answering) → { status, stdout }. */
function runProcess(command: string, commandArgs: string[]): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, commandArgs);
    let stdout = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.on('error', rejectRun);
    child.on('close', (status) => resolveRun({ status, stdout }));
  });
}

test.describe('kmwc check-pages', () => {
  // The CLI itself, against this project's server (dev, or the built site): every
  // playground page is clean at a phone width. (Catching problems is unit-tested via getPageProblems.)
  test('reports every playground page clean at 320px', async ({ baseURL }) => {
    test.setTimeout(120_000);
    const devkitCli = fileURLToPath(new URL('../../src/cli/kmwc.js', import.meta.url));
    const playgroundRoot = fileURLToPath(new URL('..', import.meta.url));
    const result = spawnSync(process.execPath, [devkitCli, 'check-pages', '--url', baseURL!, '--widths', '320', '--root', playgroundRoot], { encoding: 'utf8' });
    expect(result.stdout).toContain('✓ examples-widgets.html');
    expect(result.stdout).toContain('✓ 0 problem(s)');
    expect(result.status).toBe(0);
  });

  test('reports each problem on a broken page and exits 1', async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'serves its own fixture repo — once is enough');
    test.setTimeout(120_000);
    // A repo under test-results (so @playwright/test resolves from the playground) with one clean
    // page and one that breaks every rule, served by a bare static server.
    const repoRoot = testInfo.outputPath('check-pages-repo');
    const brokenPage = [
      '<!doctype html><html><head><title>Broken</title></head><body>',
      '<script>console.error("logged on purpose")</script>',
      '<script>throw new Error("thrown on purpose")</script>',
      '<img src="missing.png" alt="">',
      '<web-never-defined></web-never-defined>',
      '<web-later data-kmwc-undefined></web-later>',
      '<div style="width: 2000px">wider than a phone</div>',
      '</body></html>',
    ].join('\n');
    mkdirSync(repoRoot, { recursive: true });
    writeFileSync(join(repoRoot, 'package.json'), JSON.stringify({ name: '@keenmate/web-check-pages-fixture', version: '1.0.0', kmwc: { ports: { dev: 17390 } } }));
    writeFileSync(join(repoRoot, 'examples-broken.html'), brokenPage);
    writeFileSync(join(repoRoot, 'examples-clean.html'), '<!doctype html><html><head><title>Clean</title></head><body><p>fine</p></body></html>');
    const server = createServer((request, response) => {
      const filePath = join(repoRoot, decodeURIComponent(new URL(request.url!, 'http://x').pathname));
      if (!existsSync(filePath)) return void response.writeHead(404).end();
      response.writeHead(200, { 'content-type': 'text/html' }).end(readFileSync(filePath));
    });
    await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    try {
      const { port } = server.address() as AddressInfo;
      const devkitCli = fileURLToPath(new URL('../../src/cli/kmwc.js', import.meta.url));
      const { status, stdout } = await runProcess(process.execPath, [devkitCli, 'check-pages', '--url', `http://127.0.0.1:${port}`, '--widths', '320', '--root', repoRoot]);
      expect(stdout).toContain('✓ examples-clean.html');
      expect(stdout).toContain('✗ examples-broken.html');
      expect(stdout).toContain('@320px page error: thrown on purpose');
      expect(stdout).toContain('@320px console error: logged on purpose');
      expect(stdout).toMatch(/@320px HTTP 404: http:\/\/127\.0\.0\.1:\d+\/missing\.png/);
      expect(stdout).toContain('@320px never defined: <web-never-defined> (left undefined on purpose?');
      expect(stdout).not.toContain('web-later');
      expect(stdout).toMatch(/@320px page is \d+px wide in a 320px viewport — widest: div/);
      // The 404 also reaches the console as Chromium's own "Failed to load resource" error.
      expect(stdout).toContain('✗ 6 problem(s)');
      expect(status).toBe(1);
    } finally {
      server.close();
    }
  });

  test('finds page CSS that only matches inside a shadow root', async ({ page }) => {
    await page.goto('/examples-basic.html');
    await page.locator('web-playground').first().waitFor();
    // .pg__root is the button the element renders in its shadow root; .card is page markup.
    const found = await page.evaluate(findShadowOnlyRules, [
      { selector: '.demo .pg__root:hover', subject: '.pg__root' },
      { selector: '.card', subject: '.card' },
      { selector: '.never-rendered', subject: '.never-rendered' },
    ]);
    expect(found).toEqual([{ selector: '.demo .pg__root:hover', host: 'web-playground' }]);
  });
});
