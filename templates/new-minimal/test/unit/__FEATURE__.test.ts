// Unit tests through core /testing (rulebook testing.md "Unit tests", C-TE-16): mount, cleanup and
// the page-state reset come from core — no hand-written copies.
import { afterEach, expect, it } from 'vitest';
import { cleanup, mount, resetPageState } from '@keenmate/web-components-core/testing';
import type { {{ELEMENT_CLASS}} } from '../../src/index';
import '../../src/index';

afterEach(() => {
  cleanup();
  resetPageState();
});

it('upgrades, renders its root and takes the standard inputs', async () => {
  const element = await mount<{{ELEMENT_CLASS}}>('{{TAG}}', { attrs: { locale: 'cs' } });
  expect(element.shadowRoot!.querySelector('.{{PREFIX}}__root')).not.toBeNull();
  expect(element.locale).toBe('cs');
});
