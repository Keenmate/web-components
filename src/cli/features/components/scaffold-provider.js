/**
 * Provider: the scaffold — renders the devkit's `templates/new` (and the `templates/new-minimal`
 * overlay) into a new component's folder.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEVKIT_ROOT } from '../../../devkit-root.js';
import { getFilesRecursive } from '../../../helpers/file-system.js';
import { renderTemplate } from '../../../helpers/template.js';

const SCAFFOLD_ROOT = join(DEVKIT_ROOT, 'templates', 'new');
/** Files that replace the scaffold's with empty-skeleton versions (`kmwc new --minimal`). */
const MINIMAL_OVERLAY_ROOT = join(DEVKIT_ROOT, 'templates', 'new-minimal');
/** Template file names → generated names. */
const FILE_NAME_PLACEHOLDERS = { _gitignore: '.gitignore' };

/** Is `targetPath` free for a scaffold — missing, or an empty folder? */
export function isScaffoldTargetFree(targetPath) {
  return !existsSync(targetPath) || readdirSync(targetPath).length === 0;
}

/** Render every template under `templateRoot` into `targetPath` (later calls overwrite earlier files). */
function renderTemplateFolder(templateRoot, targetPath, variables, featureName) {
  for (const templateFile of getFilesRecursive(templateRoot)) {
    const relativePath = templateFile
      .replace(/__FEATURE__/g, featureName)
      .replace(/__VERSION__/g, variables.VERSION)
      .split('/')
      .map((segment) => FILE_NAME_PLACEHOLDERS[segment] || segment)
      .join('/');
    const targetFilePath = join(targetPath, relativePath);
    mkdirSync(dirname(targetFilePath), { recursive: true });
    writeFileSync(targetFilePath, renderTemplate(readFileSync(join(templateRoot, templateFile), 'utf8'), variables));
  }
}

/** Write the scaffold into `targetPath`; `isMinimal` lays the empty-skeleton overlay on top. */
export function writeScaffold(targetPath, variables, { featureName, isMinimal = false }) {
  renderTemplateFolder(SCAFFOLD_ROOT, targetPath, variables, featureName);
  if (isMinimal) renderTemplateFolder(MINIMAL_OVERLAY_ROOT, targetPath, variables, featureName);
}
