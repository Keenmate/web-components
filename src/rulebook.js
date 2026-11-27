/**
 * Where the BlissFramework rulebook (`guidelines/web-components`) is checked
 * out. The devkit runs its checks and reads its prefix table; it never copies
 * a rule.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DEVKIT_ROOT } from './devkit-root.js';

const RULEBOOK_RELATIVE_PATH = join('BlissFramework', 'guidelines', 'web-components');

/**
 * The nearest BlissFramework rulebook checkout: `<ancestor>/BlissFramework/
 * guidelines/web-components` for the first ancestor of `startPath` that has one
 * (e.g. C:\Git\KM\web-editor → C:\Git\BlissFramework\…), or null. Searching
 * from the component (not a fixed path from the devkit) is what keeps it
 * working when the devkit is installed into node_modules from npm.
 */
export function getRulebookPath(startPath) {
  let directory = resolve(startPath);
  for (;;) {
    const candidatePath = join(directory, RULEBOOK_RELATIVE_PATH);
    if (existsSync(candidatePath)) return candidatePath;
    const parentDirectory = dirname(directory);
    if (parentDirectory === directory) return null;
    directory = parentDirectory;
  }
}

/** Fallback rulebook location: the nearest checkout above the devkit, else next to the KM folder. */
export const DEFAULT_RULEBOOK_PATH = getRulebookPath(DEVKIT_ROOT) ?? resolve(DEVKIT_ROOT, '..', '..', RULEBOOK_RELATIVE_PATH);
