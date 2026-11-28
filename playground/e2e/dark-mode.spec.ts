import { test, expect, loadFixture } from './fixtures';

// Dark-mode signals (rulebook color-scheme.md): the page signal core mirrors onto the
// host as data-context-theme, a theme-source section, the per-instance data-theme
// attribute (wins over the page), and an inherited page color-scheme.
const DARK_BACKGROUND = 'rgb(30, 41, 59)';
const LIGHT_BACKGROUND = 'rgb(255, 255, 255)';

test.describe('<web-playground> dark mode', () => {
  test('defaults to light, per-instance data-theme="dark" goes dark', async ({ page }) => {
    await loadFixture(page, 'dark-mode');
    await expect(page.locator('#light-default')).toHaveCSS('background-color', LIGHT_BACKGROUND);
    await expect(page.locator('#dark-instance')).toHaveCSS('background-color', DARK_BACKGROUND);
  });

  test('a dark page signal reaches the component live; per-instance data-theme="light" still wins', async ({ page }) => {
    await loadFixture(page, 'dark-mode');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await expect(page.locator('#light-default')).toHaveAttribute('data-context-theme', 'dark');
    await expect(page.locator('#light-default')).toHaveCSS('background-color', DARK_BACKGROUND);
    await expect(page.locator('#light-instance')).toHaveCSS('background-color', LIGHT_BACKGROUND);
  });

  test('theme-source names the element whose theme it follows — not an ancestor, so only data-context-theme can reach it', async ({ page }) => {
    await loadFixture(page, 'dark-mode');
    await expect(page.locator('#dark-source')).toHaveAttribute('data-context-theme', 'dark');
    await expect(page.locator('#dark-source')).toHaveCSS('background-color', DARK_BACKGROUND);
  });

  test('a page color-scheme of dark is inherited', async ({ page }) => {
    await loadFixture(page, 'dark-mode');
    await page.evaluate(() => (document.documentElement.style.colorScheme = 'dark'));
    await expect(page.locator('#light-default')).toHaveCSS('background-color', DARK_BACKGROUND);
  });

  test('--base-* themes the component', async ({ page }) => {
    await loadFixture(page, 'dark-mode');
    await expect(page.locator('#base-themed')).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  });
});
