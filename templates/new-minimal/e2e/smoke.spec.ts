import { test, expect, loadFixture, getRoot } from './fixtures';

test.describe('<{{TAG}}>', () => {
  test('upgrades, renders its root and shows slotted content', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await expect(getRoot(page, 'subject')).toBeVisible();
    await expect(page.locator('#subject')).toHaveText('fixture');
    expect(await page.evaluate(() => !!customElements.get('{{TAG}}'))).toBe(true);
  });
});
