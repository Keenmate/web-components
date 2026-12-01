/**
 * Manager: a component's resolved config. Asks the providers — the repo's package.json and
 * files, its registry entry, the rulebook above it — and maps the answers (config-mappers.js).
 * The Vite and Playwright presets and every `kmwc` command read the config through here.
 */
import { resolve } from 'node:path';
import { SOCIAL_IMAGE_FILE } from '../constants.js';
import { getComponentId, mapKmwcConfig } from '../mappers/config-mappers.js';
import { getComponentPackageJson, hasComponentFile } from '../providers/component-files-provider.js';
import { getRegistry, getRegistryEntry } from '../providers/registry-provider.js';
import { DEFAULT_RULEBOOK_PATH, getRulebookPath } from '../providers/rulebook-provider.js';

/**
 * The resolved `package.json#kmwc` of the component rooted at `root`.
 *
 * @param {string} [root] component root (defaults to `process.cwd()`)
 * @param {{ packageJson?: Record<string, any>, registry?: { components: Array<Record<string, any>> } }} [sources]
 *   a package.json to use instead of the repo's (tests), a registry instead of components.json
 * @returns {import('../index.js').KmwcConfig}
 */
export function getKmwcConfig(root = process.cwd(), { packageJson, registry = getRegistry() } = {}) {
  const resolvedRoot = resolve(root);
  const componentPackageJson = packageJson ?? getComponentPackageJson(resolvedRoot);
  return mapKmwcConfig(componentPackageJson, {
    root: resolvedRoot,
    registryEntry: getRegistryEntry(getComponentId(componentPackageJson), registry),
    rulebookPath: getRulebookPath(resolvedRoot) ?? DEFAULT_RULEBOOK_PATH,
    rulebookPathOverride: process.env.KMWC_RULEBOOK_PATH || '',
    hasSocialImage: hasComponentFile(resolvedRoot, SOCIAL_IMAGE_FILE),
  });
}
