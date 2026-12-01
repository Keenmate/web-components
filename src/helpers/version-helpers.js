/**
 * Side layer: version and range arithmetic — pure, no npm. What npm publishes is the npm provider's.
 */

const VERSION_PATTERN = /(\d+)\.(\d+)\.(\d+)(?:-([0-9a-z.-]+))?/i;
const MINIMUM_VERSION_PATTERN = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/;

/** `^1.0.0-rc18` → { numbers: [1, 0, 0], prerelease: 'rc18' } (prerelease '' for a release); null without a full version. */
export function parseVersion(versionText) {
  const match = String(versionText || '').match(VERSION_PATTERN);
  return match ? { numbers: [Number(match[1]), Number(match[2]), Number(match[3])], prerelease: match[4] || '' } : null;
}

/** Sort order of two versions (< 0: `versionA` is older). A prerelease comes before its release, rc9 before rc18. */
export function compareVersions(versionA, versionB) {
  const [parsedA, parsedB] = [parseVersion(versionA), parseVersion(versionB)];
  for (let index = 0; index < 3; index++) {
    if (parsedA.numbers[index] !== parsedB.numbers[index]) return parsedA.numbers[index] - parsedB.numbers[index];
  }
  if (!parsedA.prerelease || !parsedB.prerelease) return Number(!parsedA.prerelease) - Number(!parsedB.prerelease);
  return parsedA.prerelease.localeCompare(parsedB.prerelease, 'en', { numeric: true });
}

/** The lowest version a range allows: `^7.3.0` → [7, 3, 0]; null without a version. */
function parseMinimumVersion(versionRange) {
  const match = String(versionRange || '').match(MINIMUM_VERSION_PATTERN);
  return match ? [Number(match[1]), Number(match[2] || 0), Number(match[3] || 0)] : null;
}

/**
 * Is `versionRange` inside `settledRange`? Same major, and a minimum no lower than the settled
 * one. A range that names no version (`*`, `latest`, a `file:` link) is not inside.
 */
export function isInsideSettledRange(versionRange, settledRange) {
  const minimumVersion = parseMinimumVersion(versionRange);
  const settledMinimumVersion = parseMinimumVersion(settledRange);
  if (!minimumVersion || !settledMinimumVersion) return false;
  if (minimumVersion[0] !== settledMinimumVersion[0]) return false;
  for (let index = 1; index < 3; index++) {
    if (minimumVersion[index] !== settledMinimumVersion[index]) return minimumVersion[index] > settledMinimumVersion[index];
  }
  return true;
}
