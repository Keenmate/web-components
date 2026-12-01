/**
 * kmwc check-release --tag latest|rc — gate a publish (publish-command.md).
 *
 *   - `latest` takes release versions only (no pre-release suffix);
 *     `rc` takes `-rcN` versions only — a mismatch publishes under the wrong tag.
 *   - The version must not already be on npm (`npm view` — a re-publish fails
 *     late, after the build, and leaves the CHANGELOG lying).
 *   - The topmost CHANGELOG heading should be this version (warning only).
 *
 * Exit 1 on a failed gate. `--offline` skips the npm lookup.
 */
import { join } from 'node:path';
import { getKmwcConfig } from '../../managers/config-manager.js';
import { getFileTextOrNull } from '../../helpers/file-system.js';
import { fetchNpmViewField } from '../../providers/npm-provider.js';

const RC_VERSION_PATTERN = /-rc\d+$/;
const PRE_RELEASE_PATTERN = /-/;
const DIST_TAGS = { latest: 'latest', rc: 'rc' };
const CHANGELOG_FILE = 'CHANGELOG.md';
const CHANGELOG_VERSION_PATTERN = /^## \[?([^\]\s]+)\]?/m;

/** Pure version-vs-tag verdict — exported for tests. Returns an error message or null. */
export function checkVersionForTag(version, distTag) {
  if (distTag === DIST_TAGS.latest && PRE_RELEASE_PATTERN.test(version)) {
    return `${version} is a pre-release — publish it with \`make publish-rc\` (dist-tag rc)`;
  }
  if (distTag === DIST_TAGS.rc && !RC_VERSION_PATTERN.test(version)) {
    return `${version} is not an -rcN version — bump to x.y.z-rcN, or publish a release with \`make publish\``;
  }
  if (!Object.values(DIST_TAGS).includes(distTag)) return `unknown dist-tag "${distTag}" (expected ${Object.values(DIST_TAGS).join(' or ')})`;
  return null;
}

const isPublished = (packageName, version) => fetchNpmViewField(`${packageName}@${version}`, 'version') === version;

function getTopChangelogVersion(root) {
  return getFileTextOrNull(join(root, CHANGELOG_FILE))?.match(CHANGELOG_VERSION_PATTERN)?.[1] ?? null;
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  const distTag = args.tag || DIST_TAGS.latest;
  const failures = [];

  const versionError = checkVersionForTag(config.version, distTag);
  if (versionError) failures.push(versionError);

  if (!args.offline && isPublished(config.packageName, config.version)) {
    failures.push(`${config.packageName}@${config.version} is already published — bump the version first`);
  }

  const changelogVersion = getTopChangelogVersion(config.root);
  if (changelogVersion !== config.version) {
    console.warn(`⚠ ${CHANGELOG_FILE}'s top entry is ${changelogVersion ?? '(none)'}, not ${config.version}`);
  }

  if (failures.length) {
    for (const failure of failures) console.error(`✗ ${failure}`);
    return 1;
  }
  console.log(`✓ ${config.packageName}@${config.version} can be published under "${distTag}"`);
  return 0;
}
