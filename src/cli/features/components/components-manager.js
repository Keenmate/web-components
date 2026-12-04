/**
 * Manager: a new component repo (`kmwc new`). Runs the intake (component-intake.md) against the
 * registry, the rulebook and npm, has the scaffold provider write the files, the sync manager
 * add the generated ones, and the registry provider register it — then returns what happened
 * for the command to report.
 *
 * Intake: the npm name must be free, and the CSS prefix must be 2–4 lowercase letters not
 * reserved in the rulebook's base-variables.md table or in components.json. A prefix is derived
 * only for hyphen-separated names (initials) or short single words (tech letter + first letter);
 * anything ambiguous needs --prefix, because word count is a meaning question
 * ("daterangepicker" is three words) a script can't answer.
 *
 * Adopting is for MIGRATING a component that is already registered: the id must be in
 * components.json, the port block (and prefix, unless the entry has none) come from its entry,
 * the npm-name check is skipped (the package may exist), and the registry is left alone.
 */
import { join, relative, resolve } from 'node:path';
import { CORE_PACKAGE_NAME, CORE_REGISTRY_ID, DEVKIT_PACKAGE_NAME, KEENMATE_GITHUB_URL, PORT_BLOCK_SIZE, REGISTRY_KINDS } from '../../../constants.js';
import { DEVKIT_ROOT } from '../../../devkit-root.js';
import { mapToPascalCase } from '../../../helpers/text.js';
import { mapToPosixPath } from '../../../helpers/url.js';
import { getKmwcConfig } from '../../../managers/config-manager.js';
import { getUnscopedName } from '../../../mappers/config-mappers.js';
import { getCheckoutRoot, getComponentPackageJson, writeComponentPackageJson } from '../../../providers/component-files-provider.js';
import { getDevkitPackageJson } from '../../../providers/devkit-provider.js';
import { fetchNpmViewField } from '../../../providers/npm-provider.js';
import { addRegistryEntry, getNextPortBlock, getRegistry, getRegistryEntry, getSiblingEntryRoot } from '../../../providers/registry-provider.js';
import { DEFAULT_RULEBOOK_PATH, getRulebookPrefix, getRulebookPrefixes } from '../../../providers/rulebook-provider.js';
import { syncComponentFiles } from '../sync/sync-manager.js';
import { generatePackageJson, INITIAL_VERSION } from './components-mappers.js';
import { isScaffoldTargetFree, writeScaffold } from './scaffold-provider.js';

const PREFIX_PATTERN = /^[a-z]{2,4}$/;
const TAG_PATTERN = /^[a-z][a-z0-9]*-[a-z0-9-]+$/;
/** Prefixes used outside component CSS that must not be taken either. */
const INFRASTRUCTURE_PREFIXES = ['kmwc', 'base'];
const SHORT_SINGLE_WORD_LENGTH = 6;
/** Core when neither a sibling checkout nor npm can say (--offline, no checkout): bump with a core release. */
const FALLBACK_CORE_VERSION = '1.0.0';

/** What became of the registry: a new entry written, an adopted one left alone, or not written. */
export const REGISTRATION_OUTCOMES = { registered: 'registered', adopted: 'adopted', unregistered: 'unregistered' };

/** Prefixes other components hold; one the rulebook reserved for `packageName` itself is its own, not a clash. */
export function getReservedPrefixes(registry = getRegistry(), rulebookPath = DEFAULT_RULEBOOK_PATH, { packageName } = {}) {
  const rulebookPrefixes = [...getRulebookPrefixes(rulebookPath)].filter(([reservedPackageName]) => reservedPackageName !== packageName).map(([, prefix]) => prefix);
  const registryPrefixes = registry.components.map((entry) => entry.prefix).filter(Boolean);
  return new Set([...rulebookPrefixes, ...registryPrefixes, ...INFRASTRUCTURE_PREFIXES]);
}

/**
 * component-intake.md "C — CSS prefix derivation", for the cases a script can
 * decide. Returns null when the word count is ambiguous (the caller asks for --prefix).
 */
export function generatePrefix(componentId) {
  const nameWords = componentId.replace(/^(web|svelte)-/, '').split('-').filter(Boolean);
  const techLetter = componentId.startsWith('svelte-') ? 's' : 'w';
  if (nameWords.length > 1) return nameWords.map((word) => word[0]).join('');
  if (nameWords[0].length <= SHORT_SINGLE_WORD_LENGTH) return techLetter + nameWords[0][0];
  return null;
}

/** Error message for an unusable prefix, or null. */
export function checkPrefix(prefix, reservedPrefixes) {
  if (!PREFIX_PATTERN.test(prefix)) return `prefix "${prefix}" must be 2–4 lowercase letters (component-intake.md)`;
  if (reservedPrefixes.has(prefix)) return `prefix "${prefix}" is already reserved — pick another (base-variables.md "Existing prefixes")`;
  return null;
}

const checkPackageNameTaken = (packageName) => fetchNpmViewField(packageName, 'name') === packageName;

/** The core version a new component depends on: the sibling checkout's, else npm's `latest`, else the fallback. */
function getCoreVersion({ isOffline }) {
  const coreEntry = getRegistryEntry(CORE_REGISTRY_ID);
  const coreRoot = coreEntry && getCheckoutRoot(getSiblingEntryRoot(DEVKIT_ROOT, coreEntry));
  if (coreRoot) return getComponentPackageJson(coreRoot).version;
  return (!isOffline && fetchNpmViewField(`${CORE_PACKAGE_NAME}@latest`, 'version')) || FALLBACK_CORE_VERSION;
}

/**
 * The devkit dependency a new repo gets: `^<version>` of the devkit running `kmwc new` when npm has
 * that version, else a `file:` link to this checkout — an rc being developed isn't installable
 * from npm yet. Offline nothing can be asked, so it's the version.
 */
function getDevkitRange(targetPath, devkitVersion, { isOffline }) {
  if (isOffline || fetchNpmViewField(`${DEVKIT_PACKAGE_NAME}@${devkitVersion}`, 'version') === devkitVersion) return `^${devkitVersion}`;
  return `file:${mapToPosixPath(relative(targetPath, DEVKIT_ROOT))}`;
}

/** The prefix the intake settles on: the adopted entry's, `--prefix`, the rulebook's, or a derived one. Throws on a clash. */
function getIntakePrefix({ componentId, packageName, featureName, requestedPrefix, adoptedEntry, registry }) {
  if (adoptedEntry?.prefix && requestedPrefix && requestedPrefix !== adoptedEntry.prefix) {
    throw new Error(`--prefix ${requestedPrefix} ≠ the registered prefix "${adoptedEntry.prefix}"`);
  }
  // The rulebook may have reserved one already, for a component planned before its repo existed.
  const rulebookPrefix = getRulebookPrefix(packageName);
  if (rulebookPrefix && requestedPrefix && requestedPrefix !== rulebookPrefix) {
    throw new Error(`--prefix ${requestedPrefix} ≠ "${rulebookPrefix}", the prefix base-variables.md reserves for ${packageName}`);
  }
  const prefix = adoptedEntry?.prefix || requestedPrefix || rulebookPrefix || generatePrefix(componentId);
  if (!prefix) {
    throw new Error(
      `cannot derive a CSS prefix for "${componentId}" — is "${featureName}" one English word or several? ` +
        `Pass --prefix (initials of each word, e.g. daterangepicker → drp; component-intake.md "C — CSS prefix derivation").`
    );
  }
  // An adopted component's own registered prefix isn't a clash with itself.
  const reservedPrefixes = getReservedPrefixes(registry, DEFAULT_RULEBOOK_PATH, { packageName });
  if (adoptedEntry?.prefix) reservedPrefixes.delete(adoptedEntry.prefix);
  const prefixError = checkPrefix(prefix, reservedPrefixes);
  if (prefixError) throw new Error(prefixError);
  return { prefix, isRulebookPrefix: prefix === rulebookPrefix };
}

/** The port block the intake settles on: the adopted entry's, `--port`, or the next free one. Throws on a clash. */
function getIntakePortBlock({ componentId, requestedPort, adoptedEntry, registry }) {
  if (adoptedEntry && requestedPort && Number(requestedPort) !== adoptedEntry.port) throw new Error(`--port ${requestedPort} ≠ the registered port block ${adoptedEntry.port}`);
  const devPort = adoptedEntry ? adoptedEntry.port : Number(requestedPort) || getNextPortBlock(registry);
  if (devPort % PORT_BLOCK_SIZE !== 0) throw new Error(`--port ${devPort} is not a port block (a multiple of ${PORT_BLOCK_SIZE})`);
  const portOwner = registry.components.find((entry) => entry.port === devPort && entry.id !== componentId);
  if (portOwner) throw new Error(`port block ${devPort} belongs to ${portOwner.id} — omit --port to take the next free block`);
  return devPort;
}

/**
 * Scaffold, sync and (when asked) register a component.
 *
 * @param {{ name: string, title?: string, tagline?: string, tag?: string, prefix?: string, directory?: string, port?: string | number,
 *   isMinimal?: boolean, isAdopting?: boolean, shouldRegister?: boolean, isOffline?: boolean }} request
 * @returns {{ componentId: string, targetPath: string, prefix: string, devPort: number, isMinimal: boolean,
 *   isRulebookPrefix: boolean, devkitRange: string, devkitVersion: string, syncResult: object,
 *   registryEntry: object, registrationOutcome: string, hasAdoptedEntryPrefix: boolean }}
 */
export function createComponent(request) {
  const unscopedName = getUnscopedName(request.name);
  const componentId = unscopedName.startsWith('web-') ? unscopedName : `web-${unscopedName}`;
  const packageName = `@keenmate/${componentId}`;
  const tag = request.tag || componentId;
  if (!TAG_PATTERN.test(tag)) throw new Error(`"${tag}" is not a valid custom-element tag (needs a dash)`);
  const featureName = tag.replace(/^web-/, '');
  const logicClassName = mapToPascalCase(componentId);
  const title = request.title || mapToPascalCase(componentId).replace(/^Web/, 'Web ');
  const tagline = request.tagline || `${title} — a framework-agnostic web component.`;
  const targetPath = resolve(request.directory || join(DEVKIT_ROOT, '..', componentId));
  const isOffline = !!request.isOffline;

  // ── intake ───────────────────────────────────────────────────────────────
  const registry = getRegistry();
  const adoptedEntry = getRegistryEntry(componentId, registry);
  if (request.isAdopting && !adoptedEntry) throw new Error(`--adopt: "${componentId}" is not in components.json — register it, or drop --adopt for a new component`);
  if (!request.isAdopting && adoptedEntry) throw new Error(`"${componentId}" is already in components.json (migrating it? add --adopt)`);
  if (request.isAdopting && request.shouldRegister) throw new Error('--adopt never edits the registry — drop --register');
  if (!isScaffoldTargetFree(targetPath)) throw new Error(`${targetPath} exists and is not empty`);
  const intakeEntry = request.isAdopting ? adoptedEntry : null;
  const { prefix, isRulebookPrefix } = getIntakePrefix({ componentId, packageName, featureName, requestedPrefix: request.prefix, adoptedEntry: intakeEntry, registry });
  if (!request.isAdopting && !isOffline && checkPackageNameTaken(packageName)) throw new Error(`${packageName} already exists on npm (component-intake.md "B")`);
  const devPort = getIntakePortBlock({ componentId, requestedPort: request.port, adoptedEntry: intakeEntry, registry });
  const coreVersion = getCoreVersion({ isOffline });
  const today = new Date().toISOString().slice(0, 10);

  // ── scaffold ─────────────────────────────────────────────────────────────
  const variables = {
    ID: componentId,
    TAG: tag,
    FEATURE: featureName,
    ELEMENT_CLASS: `${mapToPascalCase(featureName)}Element`,
    LOGIC_CLASS: logicClassName,
    CONFIG_TYPE: `${mapToPascalCase(featureName)}Config`,
    LABELS_TYPE: `${mapToPascalCase(featureName)}Labels`,
    EVENT_DETAIL_TYPE: `${mapToPascalCase(featureName)}EventDetail`,
    EVENTS_TYPE: `${mapToPascalCase(featureName)}Events`,
    PREFIX: prefix,
    LOG_NAME: featureName.replace(/-/g, '_').toUpperCase(),
    TITLE: title,
    TITLE_UPPER: title.toUpperCase(),
    TAGLINE: tagline,
    PACKAGE_NAME: packageName,
    FILE_NAME: componentId,
    VERSION: INITIAL_VERSION,
    CORE_VERSION: coreVersion,
    TODAY: today,
    YEAR: today.slice(0, 4),
    DEV_PORT: devPort,
  };
  const isMinimal = !!request.isMinimal;
  writeScaffold(targetPath, variables, { featureName, isMinimal });

  const devkitPackageJson = getDevkitPackageJson();
  const devkitRange = getDevkitRange(targetPath, devkitPackageJson.version, { isOffline });
  const packageJson = generatePackageJson({ componentId, packageName, tagline, tag, prefix, title, devPort, coreVersion, devkitRange, logicClassName, devkitPackageJson });
  writeComponentPackageJson(targetPath, packageJson);

  // ── generated files (Dockerfile, Makefile, CLAUDE.md block, scripts) ─────
  const syncResult = syncComponentFiles(getKmwcConfig(targetPath));

  // ── registry ─────────────────────────────────────────────────────────────
  const registryEntry = {
    id: componentId,
    kind: REGISTRY_KINDS.component,
    prefix,
    path: mapToPosixPath(relative(DEVKIT_ROOT, targetPath)),
    npm: packageName,
    repo: `${KEENMATE_GITHUB_URL}/${componentId}`,
    port: devPort,
  };
  let registrationOutcome = REGISTRATION_OUTCOMES.unregistered;
  if (request.isAdopting) registrationOutcome = REGISTRATION_OUTCOMES.adopted;
  else if (request.shouldRegister) {
    addRegistryEntry(registryEntry);
    registrationOutcome = REGISTRATION_OUTCOMES.registered;
  }

  return {
    componentId,
    targetPath,
    prefix,
    devPort,
    isMinimal,
    isRulebookPrefix,
    devkitRange,
    devkitVersion: devkitPackageJson.version,
    syncResult,
    registryEntry,
    registrationOutcome,
    hasAdoptedEntryPrefix: !!adoptedEntry?.prefix,
  };
}
