import { test, expect, loadFixture } from './fixtures';

test.describe('<{{TAG}}>', () => {
  test('upgrades, renders its root and shows slotted content', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await expect(page.locator('#subject .{{PREFIX}}__root')).toBeVisible();
    await expect(page.locator('#subject')).toHaveText('fixture');
    expect(await page.evaluate(() => !!customElements.get('{{TAG}}'))).toBe(true);
  });
});
