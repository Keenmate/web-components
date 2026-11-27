/** Fixtures the unit tests share (not a test file: the runner picks up *.test.js only). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVKIT_ROOT } from '../src/devkit-root.js';
import { mapKmwcConfig } from '../src/config.js';

export const PLAYGROUND_ROOT = join(DEVKIT_ROOT, 'playground');
export const createPackageJson = (packageConfig = {}) => ({ name: '@keenmate/web-sample', version: '1.2.3', description: 'A sample', kmwc: packageConfig });
export const getPlaygroundConfig = () => mapKmwcConfig(JSON.parse(readFileSync(join(PLAYGROUND_ROOT, 'package.json'), 'utf8')), PLAYGROUND_ROOT);
