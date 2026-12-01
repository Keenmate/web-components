/**
 * Provider: the devkit's own files — its package.json (version, the tool ranges it settles), the
 * templates `kmwc sync` and `kmwc new` render and the examples kit's stylesheets.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVKIT_ROOT } from '../devkit-root.js';
import { getJsonFile } from '../helpers/file-system.js';

const TEMPLATES_DIRECTORY = join(DEVKIT_ROOT, 'templates');
const KIT_CSS_DIRECTORY = join(DEVKIT_ROOT, 'src', 'examples', 'css');

export function getDevkitPackageJson() {
  return getJsonFile(join(DEVKIT_ROOT, 'package.json'));
}

/** One of the devkit's own files (`README.md` …) as text. */
export function getDevkitFileText(relativePath) {
  return readFileSync(join(DEVKIT_ROOT, relativePath), 'utf8');
}

/** Write one of the devkit's own files. */
export function writeDevkitFile(relativePath, text) {
  writeFileSync(join(DEVKIT_ROOT, relativePath), text);
}

/** A template's text (`Makefile.tmpl`, `claude-block.md` …), by its path under templates/. */
export function getDevkitTemplate(templateName) {
  return readFileSync(join(TEMPLATES_DIRECTORY, templateName), 'utf8');
}

/** The examples kit's stylesheets (src/examples/css), as one text. */
export function getKitStylesheetsText() {
  return readdirSync(KIT_CSS_DIRECTORY)
    .map((fileName) => readFileSync(join(KIT_CSS_DIRECTORY, fileName), 'utf8'))
    .join('\n');
}
