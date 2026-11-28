import { test, expect, loadFixture, getRecordedEvents } from './fixtures';

test.describe('<{{TAG}}>', () => {
  test('renders the label and reacts to attribute changes', async ({ page }) => {
    await loadFixture(page, 'fixture');
    const label = page.locator('#subject .{{PREFIX}}__label');
    await expect(label).toHaveText('fixture');

    await page.evaluate(() => document.getElementById('subject')!.setAttribute('label', 'changed'));
    await expect(label).toHaveText('changed');
  });

  test('click toggles the active state, reflects it and fires change', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await page.locator('#subject .{{PREFIX}}__root').click();
    await expect.poll(() => getRecordedEvents(page, 'change')).toMatchObject([{ name: 'change', target: '<{{TAG}}#subject>', detail: { isActive: true } }]);
    await expect(page.locator('#subject')).toHaveAttribute('active', '');
    await expect(page.locator('#subject .{{PREFIX}}__root')).toHaveClass(/{{PREFIX}}__root--active/);
  });
});
