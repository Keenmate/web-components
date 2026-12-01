/**
 * Page-level config. The Vite plugin injects `window.__KMWC__` (PAGE_CONFIG_GLOBAL)
 * into every example page's <head> (id, title, version, build timestamp, canonical
 * origin, …). Reading it through here gives sane defaults when a page is
 * opened outside the plugin (e.g. a fixture page or a plain static copy).
 */
import { PAGE_CONFIG_GLOBAL, PAGE_MODES } from './constants.js';

const DEFAULT_ID = 'component';

export function getPageConfig() {
  const injectedConfig = (typeof window !== 'undefined' && window[PAGE_CONFIG_GLOBAL]) || {};
  return {
    id: injectedConfig.id || DEFAULT_ID,
    title: injectedConfig.title || document.title || '',
    tagline: injectedConfig.tagline || '',
    version: injectedConfig.version || '',
    packageName: injectedConfig.packageName || '',
    buildTimestamp: injectedConfig.buildTimestamp || null,
    mode: injectedConfig.mode || PAGE_MODES.dev,
    canonicalOrigin: injectedConfig.canonicalOrigin || '',
    storagePrefix: injectedConfig.storagePrefix || injectedConfig.id || DEFAULT_ID,
    isSpotlightEnabled: injectedConfig.isSpotlightEnabled ?? true,
    repository: injectedConfig.repository || '',
    homepage: injectedConfig.homepage || '',
    devkitVersion: injectedConfig.devkitVersion || '',
    devkitHomepage: injectedConfig.devkitHomepage || '',
  };
}
