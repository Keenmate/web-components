/**
 * Analytics: each published example site counts its own traffic — no two repos
 * share a Plausible site id.
 */
import { join } from 'node:path';
import { getSiblingEntryRoot } from '../../../../providers/registry-provider.js';
import { getCheckoutRoot, getComponentFileText, getComponentJsonFile } from '../../../../providers/component-files-provider.js';
import { getFileTextOrNull, getJsonFileOrNull } from '../../../../helpers/file-system.js';
import { CHECK_NAMES } from './findings.js';

/** The snippet repos carried before kmwc.analytics existed. */
const PLAUSIBLE_SNIPPET_FILE = 'plausible-snippet.html';
const SNIPPET_SITE_ID_PATTERN = /\/js\/(pa-[\w-]+)\.js/;

/** A repo's Plausible site id: kmwc.analytics.plausibleSiteId, else the legacy snippet's `pa-…` script, else null. */
export function getPlausibleSiteId(repoRoot) {
  const packageJson = getComponentJsonFile(repoRoot, 'package.json') || {};
  if (packageJson.kmwc?.analytics?.plausibleSiteId) return packageJson.kmwc.analytics.plausibleSiteId;
  return getComponentFileText(repoRoot, PLAUSIBLE_SNIPPET_FILE)?.match(SNIPPET_SITE_ID_PATTERN)?.[1] || null;
}

/** Siblings using the same Plausible site id (their traffic would be counted as this site's) → [id]. */
export function getSharedPlausibleSiteIds(config, registry, siteId) {
  if (!siteId) return [];
  return registry.components
    .filter((entry) => entry.id !== config.id)
    .filter((entry) => {
      const siblingRoot = getCheckoutRoot(getSiblingEntryRoot(config.root, entry));
      return siblingRoot && getPlausibleSiteId(siblingRoot) === siteId;
    })
    .map((entry) => entry.id);
}

/**
 * Doctor step: a published example site (kmwc.examples.canonicalOrigin) counts its traffic, with a
 * site id of its own. `"analytics": false` says the site counts nothing on purpose.
 */
export function checkAnalytics({ config, registry }, { addPass, addWarning, addError }) {
  if (config.packageJson.kmwc?.analytics === false) {
    addPass(CHECK_NAMES.analytics, 'analytics off on purpose (kmwc.analytics: false)');
    return;
  }
  const plausibleSiteId = getPlausibleSiteId(config.root);
  if (!plausibleSiteId && config.examples.canonicalOrigin) {
    addWarning(
      CHECK_NAMES.analytics,
      `the example site is published at ${config.examples.canonicalOrigin} but counts no traffic`,
      'set kmwc.analytics.plausibleSiteId to a Plausible site of its own, or "analytics": false'
    );
  }
  const sharingRepoIds = getSharedPlausibleSiteIds(config, registry, plausibleSiteId);
  if (sharingRepoIds.length) {
    addError(
      CHECK_NAMES.analytics,
      `Plausible site id ${plausibleSiteId} is also used by ${sharingRepoIds.join(', ')} — one site's traffic is counted as the other's`,
      "set kmwc.analytics.plausibleSiteId to this site's own id"
    );
  } else if (plausibleSiteId) addPass(CHECK_NAMES.analytics, `Plausible site id ${plausibleSiteId} is this repo's own`);
}
