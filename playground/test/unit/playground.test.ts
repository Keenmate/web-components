// Unit tests through core /testing (rulebook testing.md "Unit tests", C-TE-16): mount, cleanup and
// the page-state reset come from core — no hand-written copies.
import { afterEach, expect, it } from 'vitest';
import { cleanup, listen, mount, resetPageState } from '@keenmate/web-components-core/testing';
import type { PlaygroundElement } from '../../src/index';
import '../../src/index';

afterEach(() => {
  cleanup();
  resetPageState();
});

it('parses the attributes into typed properties', async () => {
  const element = await mount<PlaygroundElement>('web-playground', { attrs: { label: 'From an attribute', active: true, locale: 'cs' } });
  expect(element.label).toBe('From an attribute');
  expect(element.isActive).toBe(true);
  expect(element.locale).toBe('cs');
});

it('a click toggles the active state, reflects it and fires change', async () => {
  const element = await mount<PlaygroundElement>('web-playground');
  const spy = listen(element, 'change');
  element.shadowRoot!.querySelector<HTMLElement>('.pg__root')!.click();
  expect(spy.log.map((entry) => entry.detail)).toMatchObject([{ isActive: true, toggleCount: 1 }]);
  expect(element.hasAttribute('active')).toBe(true);
  expect(element.getAttribute('toggle-count')).toBe('1');
});

it('UI strings: instance labels win, a translated state carries over to the tooltip', async () => {
  const element = await mount<PlaygroundElement>('web-playground', { attrs: { labels: { 'labels.off': 'Vypnuto' } } });
  const root = element.shadowRoot!.querySelector<HTMLElement>('.pg__root')!;
  expect(element.shadowRoot!.querySelector('.pg__state')!.textContent).toBe('Vypnuto');
  expect(root.title, 'tooltips.off follows the translated labels.off').toBe('Vypnuto');
});

it('the counter is formatted for the element locale', async () => {
  const element = await mount<PlaygroundElement>('web-playground', { attrs: { 'toggle-count': 12345, locale: 'de' } });
  const count = element.shadowRoot!.querySelector('.pg__count')!;
  expect(count.textContent).toBe('Toggles: 12.345');
  element.locale = 'en';
  await element.whenSettled();
  expect(count.textContent).toBe('Toggles: 12,345');
});
