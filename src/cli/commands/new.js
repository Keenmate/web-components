/**
 * kmwc new <name> — scaffold a component repo in the rulebook shape.
 *
 *   kmwc new web-colorpicker --prefix cpk [--title "Web Color Picker"] [--tag web-colorpicker]
 *        [--directory ../web-colorpicker] [--port 13200] [--minimal] [--register] [--offline]
 *   kmwc new web-editor --adopt --directory /tmp/web-editor [--prefix …]
 *
 * Default: a small working sample (a toggle with `label` / `active` inputs and
 * a `change` event) to rename or replace. `--minimal`: an empty skeleton — no
 * inputs, no events, a slotted root, stub feature CSS — with the same
 * structure and the same passing rulebook checks.
 *
 * Runs the intake (component-intake.md): the npm name must be free, and the
 * CSS prefix must be 2–4 lowercase letters not reserved in the rulebook's
 * base-variables.md table or in components.json. A prefix is derived only for
 * hyphen-separated names (initials) or short single words (tech letter + first
 * letter); anything ambiguous needs --prefix, because word count is a meaning
 * question ("daterangepicker" is three words) a script can't answer.
 *
 * Produces Element / Logic / Side-layer sources, the canonical CSS set, a
 * Custom Elements Manifest config, README + docs/, CHANGELOG, LICENSE,
 * `.claude/commands/publish.md`, examples, fixtures + e2e specs, then the
 * `kmwc sync` files. The port block (dev = block, image = +10) is the next free
 * one in the component range (see PORT_RANGES in config.js; `--port` overrides).
 *
 * `--adopt` is for MIGRATING a component that is already registered: the id must
 * be in components.json, the port block (and prefix, unless the entry has none —
 * then `--prefix`) come from its entry, the npm-name check is skipped (the package
 * may exist), and the registry is left alone. Scaffold into a scratch `--directory`,
 * then move the component's own code into the generated shape.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { getDevkitPackageJson, getUnscopedName } from '../../config.js';
import { DEVKIT_ROOT } from '../../devkit-root.js';
import { CORE_PACKAGE_NAME, CORE_REGISTRY_ID, DEFAULT_LICENSE, DEVKIT_PACKAGE_NAME, KEENMATE_AUTHOR, KEENMATE_GITHUB_URL, PACKAGE_FILES_EXCLUSIONS, REGISTRY_KINDS } from '../../constants.js';
import { addRegistryEntry, getNextPortBlock, getPortsForBlock, getRegistry, getRegistryEntry, getSiblingCheckoutRoot, PORT_BLOCK_SIZE } from '../../registry.js';
import { DEFAULT_RULEBOOK_PATH } from '../../rulebook.js';
import { renderTemplate } from '../../helpers/template.js';
import { getFileTextOrNull, getFilesRecursive, getJsonFile, writeJsonFile } from '../../helpers/file-system.js';
import { fetchNpmViewField } from '../../helpers/npm.js';
import { mapToPascalCase } from '../../helpers/text.js';
import { mapToPosixPath } from '../../helpers/url.js';
import { run as runSync } from './sync.js';

const SCAFFOLD_ROOT = join(DEVKIT_ROOT, 'templates', 'new');
/** --minimal: rendered over the full scaffold, replacing only the files that differ. */
const MINIMAL_OVERLAY_ROOT = join(DEVKIT_ROOT, 'templates', 'new-minimal');
const PREFIX_PATTERN = /^[a-z]{2,4}$/;
/** Prefixes used outside component CSS that must not be taken either. */
const INFRASTRUCTURE_PREFIXES = ['kmwc', 'base'];
const SHORT_SINGLE_WORD_LENGTH = 6;
/** Template file names → generated names. */
const FILE_NAME_PLACEHOLDERS = { _gitignore: '.gitignore' };
/** Core when neither a sibling checkout nor npm can say (--offline, no checkout): bump with a core release. */
const FALLBACK_CORE_VERSION = '1.0.0-rc26';
const INITIAL_VERSION = '0.1.0';

/** Prefixes reserved in the rulebook (base-variables.md "Existing prefixes" table) — empty when not checked out. */
/** The rulebook's prefix table (base-variables.md "Existing prefixes") → Map packageName → prefix. */
function getRulebookPrefixes(rulebookPath = DEFAULT_RULEBOOK_PATH) {
  const baseVariablesText = getFileTextOrNull(join(rulebookPath, 'base-variables.md'));
  if (!baseVariablesText) return new Map();
  const tableRows = baseVariablesText.matchAll(/^\|\s*`(@keenmate\/[^`]+)`\s*\|\s*`([a-z]+)`\s*\|/gm);
  return new Map([...tableRows].map((match) => [match[1], match[2]]));
}

/** The prefix the rulebook reserved for `packageName` (a component planned before its repo exists), or null. */
export function getRulebookPrefix(packageName, rulebookPath = DEFAULT_RULEBOOK_PATH) {
  return getRulebookPrefixes(rulebookPath).get(packageName) ?? null;
}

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

const isPackageNameTaken = (packageName) => fetchNpmViewField(packageName, 'name') === packageName;

/** Render every template under `templateRoot` into `targetPath` (later calls overwrite earlier files). */
function generateScaffoldFiles(templateRoot, targetPath, variables, featureName) {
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

/** The core version a new component depends on: the sibling checkout's, else npm's `rc`, else the fallback. */
function getCoreVersion({ isOffline }) {
  const coreEntry = getRegistryEntry(CORE_REGISTRY_ID);
  const coreRoot = coreEntry && getSiblingCheckoutRoot(DEVKIT_ROOT, coreEntry);
  if (coreRoot) return getJsonFile(join(coreRoot, 'package.json')).version;
  return (!isOffline && fetchNpmViewField(`${CORE_PACKAGE_NAME}@rc`, 'version')) || FALLBACK_CORE_VERSION;
}

/**
 * The devkit dependency a new repo gets: `^<version>` of the devkit running `kmwc new` when npm has
 * that version, else a `file:` link to this checkout — an rc being developed isn't installable
 * from npm yet. Offline nothing can be asked, so it's the version.
 */
function getDevkitRange(targetPath, { isOffline }) {
  const { version } = getDevkitPackageJson();
  if (isOffline || fetchNpmViewField(`${DEVKIT_PACKAGE_NAME}@${version}`, 'version') === version) return `^${version}`;
  return `file:${mapToPosixPath(relative(targetPath, DEVKIT_ROOT))}`;
}

export function generatePackageJson({ componentId, packageName, tagline, tag, prefix, title, devPort, coreVersion, devkitRange, logicClassName }) {
  // Test / build tools and Node as the devkit settles them (rulebook C-TE-15), never a second list here.
  const { peerDependencies: settledRanges, engines: settledEngines } = getDevkitPackageJson();
  return {
    name: packageName,
    version: INITIAL_VERSION,
    description: tagline,
    type: 'module',
    license: DEFAULT_LICENSE,
    author: KEENMATE_AUTHOR,
    homepage: `${KEENMATE_GITHUB_URL}/${componentId}`,
    repository: { type: 'git', url: `git+${KEENMATE_GITHUB_URL}/${componentId}.git` },
    keywords: ['web-components', 'custom-elements', 'keenmate', 'bliss', tag],
    main: `./dist/${componentId}.umd.js`,
    module: `./dist/${componentId}.js`,
    types: './dist/index.d.ts',
    customElements: 'custom-elements.json',
    'web-types': 'web-types.json',
    exports: {
      '.': { types: './dist/index.d.ts', import: `./dist/${componentId}.js`, require: `./dist/${componentId}.umd.js` },
      './style.css': './dist/style.css',
      './manifest': './component-variables.manifest.json',
      './component-variables.manifest.json': './component-variables.manifest.json',
      './custom-elements.json': './custom-elements.json',
      './package.json': './package.json',
    },
    files: [
      'dist',
      'docs',
      // Only the notes of the version being published ship (rulebook C-RN-8); /publish moves the entry.
      `release-notes/${INITIAL_VERSION}.md`,
      'component-variables.manifest.json',
      'custom-elements.json',
      'web-types.json',
      'vscode.html-custom-data.json',
      'vscode.css-custom-data.json',
      // Never ship AI-assistant guidance, even if a directory above gets added.
      ...PACKAGE_FILES_EXCLUSIONS,
    ],
    sideEffects: ['./dist/*.js', './dist/*.css', './src/index.ts', './src/web-component.ts', './src/css/*.css'],
    kmwc: {
      title,
      tagline,
      tag,
      prefix,
      library: { globalName: logicClassName, fileName: componentId },
      ports: { dev: devPort, image: getPortsForBlock(devPort).image },
      // The example site's public origin: copy-links and link previews (og:url) need it.
      examples: { canonicalOrigin: `https://examples.${componentId}.keenmate.dev` },
    },
    scripts: {
      dev: 'vite',
      analyze: 'cem analyze',
      build: 'npm run check:vars && npm run analyze && tsc --noEmit && vite build',
      'build:examples': 'vite build --mode examples',
      'preview:examples': 'vite preview --mode examples',
      typecheck: 'tsc --noEmit',
      'check:vars': 'kmwc check-vars --strict',
      doctor: 'kmwc doctor',
      prepublishOnly: 'npm run clean:dist && npm run build',
    },
    dependencies: {
      [CORE_PACKAGE_NAME]: `^${coreVersion}`,
    },
    devDependencies: {
      '@custom-elements-manifest/analyzer': '^0.11.0',
      [DEVKIT_PACKAGE_NAME]: devkitRange,
      '@playwright/test': settledRanges['@playwright/test'],
      'custom-element-jet-brains-integration': '^1.7.0',
      'custom-element-vs-code-integration': '^1.5.0',
      'happy-dom': settledRanges['happy-dom'],
      typescript: '^5.9.3',
      vite: settledRanges.vite,
      vitest: settledRanges.vitest,
    },
    engines: { node: settledEngines.node },
  };
}

export async function run(args) {
  const requestedName = args._[0];
  if (!requestedName) {
    throw new Error('usage: kmwc new <name> --prefix <2-4 letters> [--title "…"] [--tag …] [--directory …] [--port …] [--register] [--offline] [--adopt]');
  }

  const unscopedName = getUnscopedName(requestedName);
  const componentId = unscopedName.startsWith('web-') ? unscopedName : `web-${unscopedName}`;
  const packageName = `@keenmate/${componentId}`;
  const tag = args.tag || componentId;
  if (!/^[a-z][a-z0-9]*-[a-z0-9-]+$/.test(tag)) throw new Error(`"${tag}" is not a valid custom-element tag (needs a dash)`);
  const featureName = tag.replace(/^web-/, '');
  const elementClassName = `${mapToPascalCase(featureName)}Element`;
  const logicClassName = mapToPascalCase(componentId);
  const title = args.title || mapToPascalCase(componentId).replace(/^Web/, 'Web ');
  const tagline = args.tagline || `${title} — a framework-agnostic web component.`;
  const targetPath = resolve(args.directory || join(DEVKIT_ROOT, '..', componentId));

  // ── intake ───────────────────────────────────────────────────────────────
  const registry = getRegistry();
  const isAdopting = !!args.adopt;
  const adoptedEntry = getRegistryEntry(componentId, registry);
  if (isAdopting && !adoptedEntry) throw new Error(`--adopt: "${componentId}" is not in components.json — register it, or drop --adopt for a new component`);
  if (!isAdopting && adoptedEntry) throw new Error(`"${componentId}" is already in components.json (migrating it? add --adopt)`);
  if (isAdopting && args.register) throw new Error('--adopt never edits the registry — drop --register');
  if (existsSync(targetPath) && readdirSync(targetPath).length) throw new Error(`${targetPath} exists and is not empty`);

  if (isAdopting && adoptedEntry.prefix && args.prefix && args.prefix !== adoptedEntry.prefix) {
    throw new Error(`--prefix ${args.prefix} ≠ the registered prefix "${adoptedEntry.prefix}"`);
  }
  // The rulebook may have reserved one already, for a component planned before its repo existed.
  const rulebookPrefix = getRulebookPrefix(packageName);
  if (rulebookPrefix && args.prefix && args.prefix !== rulebookPrefix) {
    throw new Error(`--prefix ${args.prefix} ≠ "${rulebookPrefix}", the prefix base-variables.md reserves for ${packageName}`);
  }
  const prefix = (isAdopting && adoptedEntry.prefix) || args.prefix || rulebookPrefix || generatePrefix(componentId);
  if (!prefix) {
    throw new Error(
      `cannot derive a CSS prefix for "${componentId}" — is "${featureName}" one English word or several? ` +
        `Pass --prefix (initials of each word, e.g. daterangepicker → drp; component-intake.md "C — CSS prefix derivation").`
    );
  }
  // An adopted component's own registered prefix isn't a clash with itself.
  const reservedPrefixes = getReservedPrefixes(registry, DEFAULT_RULEBOOK_PATH, { packageName });
  if (isAdopting && adoptedEntry.prefix) reservedPrefixes.delete(adoptedEntry.prefix);
  const prefixError = checkPrefix(prefix, reservedPrefixes);
  if (prefixError) throw new Error(prefixError);

  if (!isAdopting && !args.offline && isPackageNameTaken(packageName)) throw new Error(`${packageName} already exists on npm (component-intake.md "B")`);

  if (isAdopting && args.port && Number(args.port) !== adoptedEntry.port) throw new Error(`--port ${args.port} ≠ the registered port block ${adoptedEntry.port}`);
  const devPort = isAdopting ? adoptedEntry.port : Number(args.port) || getNextPortBlock(registry);
  if (devPort % PORT_BLOCK_SIZE !== 0) throw new Error(`--port ${devPort} is not a port block (a multiple of ${PORT_BLOCK_SIZE})`);
  const portOwner = registry.components.find((entry) => entry.port === devPort && entry.id !== componentId);
  if (portOwner) throw new Error(`port block ${devPort} belongs to ${portOwner.id} — omit --port to take the next free block`);
  const coreVersion = getCoreVersion({ isOffline: !!args.offline });
  const today = new Date().toISOString().slice(0, 10);

  const variables = {
    ID: componentId,
    TAG: tag,
    FEATURE: featureName,
    ELEMENT_CLASS: elementClassName,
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

  // ── scaffold files ───────────────────────────────────────────────────────
  const isMinimal = !!args.minimal;
  generateScaffoldFiles(SCAFFOLD_ROOT, targetPath, variables, featureName);
  if (isMinimal) generateScaffoldFiles(MINIMAL_OVERLAY_ROOT, targetPath, variables, featureName);

  const devkitRange = getDevkitRange(targetPath, { isOffline: !!args.offline });
  const packageJson = generatePackageJson({
    componentId,
    packageName,
    tagline,
    tag,
    prefix,
    title,
    devPort,
    coreVersion,
    devkitRange,
    logicClassName,
  });
  writeJsonFile(join(targetPath, 'package.json'), packageJson);
  console.log(`✓ scaffolded ${componentId}${isMinimal ? ' (minimal)' : ''} in ${targetPath} (prefix ${prefix}, dev port ${devPort})`);
  if (devkitRange.startsWith('file:')) {
    console.log(`ℹ the devkit is linked (${devkitRange}): ${getDevkitPackageJson().version} isn't on npm yet — switch to "^<version>" once it is`);
  }

  // ── generated files (Dockerfile, Makefile, CLAUDE.md block, scripts) ─────
  await runSync({ root: targetPath });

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
  if (isAdopting) {
    if (!adoptedEntry.prefix) console.log(`
The registry entry has no prefix — add "prefix": "${prefix}" to its components.json entry.`);
  } else if (args.register) {
    addRegistryEntry(registryEntry);
    console.log('✓ registered in components.json — run `npm run readme` in the devkit to refresh the catalogue');
  } else {
    console.log(`\nAdd it to the devkit registry (components.json), or re-run with --register:\n${JSON.stringify(registryEntry, null, 2)}`);
  }

  const nextSteps = [
    // A prefix the rulebook already reserves for this package needs no reservation.
    rulebookPrefix ? null : `Reserve the prefix "${prefix}" in BlissFramework guidelines/web-components/base-variables.md (and component-intake.md).`,
    `cd ${relative(process.cwd(), targetPath) || '.'} && npm install && npm approve-scripts esbuild   # Vite's bundler needs its install script (allowScripts, like every repo)`,
    'npm run build        # check:vars + CEM analyze + typecheck + vite — commit the generated custom-elements.json & co.',
    `npm run dev          # http://localhost:${devPort}`,
    'Give it colours: an `accent` pair in the devkit components.json (one per repo), then npx kmwc social-image — commit social.png',
    'npx kmwc doctor',
  ].filter(Boolean);
  console.log(`\nNext:\n${nextSteps.map((step, index) => `  ${index + 1}. ${step}`).join('\n')}`);
  return 0;
}
