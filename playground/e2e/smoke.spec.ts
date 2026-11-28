import { test, expect, loadFixture, getRecordedEvents } from './fixtures';

test.describe('<web-playground>', () => {
  test('renders the label and reacts to attribute changes', async ({ page }) => {
    await loadFixture(page, 'fixture');
    const label = page.locator('#subject .pg__label');
    await expect(label).toHaveText('fixture');

    await page.evaluate(() => document.getElementById('subject')!.setAttribute('label', 'changed'));
    await expect(label).toHaveText('changed');
  });

  test('click toggles the active state, reflects it and fires change', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await page.locator('#subject .pg__root').click();
    await expect.poll(() => getRecordedEvents(page, 'change')).toMatchObject([{ name: 'change', target: '<web-playground#subject>', detail: { isActive: true } }]);
    await expect(page.locator('#subject')).toHaveAttribute('active', '');
    await expect(page.locator('#subject .pg__root')).toHaveClass(/pg__root--active/);
  });
});
