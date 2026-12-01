import { test, expect, loadFixture, getRecordedEvents, getLabel, getRoot } from './fixtures';

test.describe('<web-playground>', () => {
  test('renders the label and reacts to attribute changes', async ({ page }) => {
    await loadFixture(page, 'fixture');
    const label = getLabel(page, 'subject');
    await expect(label).toHaveText('fixture');

    await page.evaluate(() => document.getElementById('subject')!.setAttribute('label', 'changed'));
    await expect(label).toHaveText('changed');
  });

  test('click toggles the active state, reflects it and fires change', async ({ page }) => {
    await loadFixture(page, 'fixture');
    await getRoot(page, 'subject').click();
    await expect.poll(() => getRecordedEvents(page, 'change')).toMatchObject([{ name: 'change', target: '<web-playground#subject>', detail: { isActive: true } }]);
    await expect(page.locator('#subject')).toHaveAttribute('active', '');
    await expect(getRoot(page, 'subject')).toHaveClass(/pg__root--active/);
  });
});
