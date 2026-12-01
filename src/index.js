/**
 * `@keenmate/web-components-devkit` — the package's root entry: a component's resolved config
 * (for its vite / vitest / playwright configs) and the build constants its source references.
 * The presets live at `/vite` and `/playwright`, the examples kit at `/examples`.
 */
export { getKmwcConfig } from './managers/config-manager.js';
export { generateBuildDefines } from './mappers/config-mappers.js';
