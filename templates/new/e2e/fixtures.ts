// The suite's base test (rulebook testing.md): the devkit's — page-error guard, console capture,
// fixed-clock option — plus this repo's own fixtures. Specs import test / expect from here.
import { test as base } from '@keenmate/web-components-devkit/playwright';

export * from '@keenmate/web-components-devkit/playwright';
export * from './helpers';

export const test = base.extend<{}>({});
