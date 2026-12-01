/**
 * Provider: the devkit's own files — its package.json (version, the tool ranges it settles) and
 * the templates `kmwc sync` and `kmwc new` render.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVKIT_ROOT } from '../devkit-root.js';
import { getJsonFile } from '../helpers/file-system.js';

const TEMPLATES_DIRECTORY = join(DEVKIT_ROOT, 'templates');

export function getDevkitPackageJson() {
  return getJsonFile(join(DEVKIT_ROOT, 'package.json'));
}

/** A template's text (`Makefile.tmpl`, `claude-block.md` …), by its path under templates/. */
export function getDevkitTemplate(templateName) {
  return readFileSync(join(TEMPLATES_DIRECTORY, templateName), 'utf8');
}
