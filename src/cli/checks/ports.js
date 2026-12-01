/**
 * Ports: every repo keeps to its components.json port block — its configs,
 * scripts and docs, and no sibling inside its block. `kmwc ports` walks the
 * whole registry with the same scan.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { DEVKIT_ROOT } from '../../devkit-root.js';
import { PLAYWRIGHT_CONFIG_FILES, PREVIEW_PORT_OFFSET, VITE_CONFIG_FILES } from '../../constants.js';
import {
  getPortBlockRange,
  getPortsForBlock,
  getRegistryEntry,
  getRegistryEntryRoot,
  getSiblingEntryRoot,
  isPortInRange,
} from '../../providers/registry-provider.js';
import { getCheckoutRoot } from '../../providers/component-files-provider.js';
import { getFileTextOrNull, getJsonFileOrNull } from '../../helpers/file-system.js';
import { getUniqueSorted } from '../../helpers/text.js';
import { CHECK_NAMES } from './findings.js';

const DOC_FILES = ['README.md', 'CLAUDE.md'];
const DOCS_DIRECTORY = 'docs';
const PORTED_FILES = [...VITE_CONFIG_FILES, ...PLAYWRIGHT_CONFIG_FILES, 'Makefile', 'make.bat'];
/** Scripts that start a server → the kmwc.ports entry their `--port` must equal. */
const PORTED_SCRIPTS = { dev: 'dev', preview: 'preview', 'preview:examples': 'preview' };
const KMWC_PORTS_FILE_PREFIX = 'package.json#kmwc';
const MENTIONED_PORT_PATTERNS = [/localhost:(\d{4,5})\b/g, /--port[=\s]+(\d{4,5})\b/g, /\bport\s*[:=]\s*(\d{4,5})\b/gi, /\bport\s+(\d{4,5})\b/gi, /PORT\s*\??=\s*(\d{4,5})\b/g];

/**
 * A doc that names other repos' ports on purpose (a dated plan, a cross-repo review) carries
 * `<!-- kmwc-other-ports: why -->` and isn't scanned.
 */
export const OTHER_PORTS_MARKER = 'kmwc-other-ports';

/** Scripts that pin a `--port` different from kmwc.ports → [{ scriptName, port, expectedPort }]. */
export function getScriptPortMismatches(scripts = {}, ports) {
  return Object.entries(PORTED_SCRIPTS).flatMap(([scriptName, portName]) => {
    const port = Number(String(scripts[scriptName] || '').match(/--port[=\s]+(\d+)/)?.[1]);
    return port && port !== ports[portName] ? [{ scriptName, port, expectedPort: ports[portName] }] : [];
  });
}

/** Ports a text names as `localhost:N`, `--port N`, `port: N`, `port N` or `PORT ?= N`. */
export function parseMentionedPorts(text) {
  return getUniqueSorted(MENTIONED_PORT_PATTERNS.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => Number(match[1]))));
}

/** Mentions in README.md / CLAUDE.md / docs/*.md of ports outside the repo's block → [{ file, port }]. */
export function getStalePortMentions(root, portBlock) {
  const blockRange = getPortBlockRange(portBlock);
  const docsFiles = getMarkdownFiles(join(root, DOCS_DIRECTORY)).map((name) => `${DOCS_DIRECTORY}/${name}`);
  return [...DOC_FILES, ...docsFiles].flatMap((file) => {
    const text = getFileTextOrNull(join(root, file));
    return text && !text.includes(OTHER_PORTS_MARKER) ? parseMentionedPorts(text).filter((port) => !isPortInRange(port, blockRange)).map((port) => ({ file, port })) : [];
  });
}

/** The `.md` files directly in `directoryPath` (none when it doesn't exist). */
function getMarkdownFiles(directoryPath) {
  return existsSync(directoryPath) ? readdirSync(directoryPath).filter((name) => name.endsWith('.md')) : [];
}

/** Ports a repo listens on: kmwc.ports (+ preview), script --port flags, ports in its vite / playwright configs and Makefile. */
function getRepoPorts(repoRoot) {
  const repoPorts = [];
  const packageJson = getJsonFileOrNull(join(repoRoot, 'package.json')) || {};
  const kmwcPorts = packageJson.kmwc?.ports || {};
  if (kmwcPorts.dev) {
    repoPorts.push({ port: kmwcPorts.dev, file: `${KMWC_PORTS_FILE_PREFIX}.ports.dev` }, { port: kmwcPorts.dev + PREVIEW_PORT_OFFSET, file: `${KMWC_PORTS_FILE_PREFIX}.ports (preview)` });
  }
  if (kmwcPorts.image) repoPorts.push({ port: kmwcPorts.image, file: `${KMWC_PORTS_FILE_PREFIX}.ports.image` });
  for (const [scriptName, command] of Object.entries(packageJson.scripts || {})) {
    for (const port of parseMentionedPorts(command)) repoPorts.push({ port, file: `package.json#scripts.${scriptName}` });
  }
  for (const file of PORTED_FILES) {
    const text = getFileTextOrNull(join(repoRoot, file));
    if (text) for (const port of parseMentionedPorts(text)) repoPorts.push({ port, file });
  }
  return repoPorts;
}

/** Sibling repos listening on a port inside this repo's block → [{ id, port, file }]. */
export function getSiblingPortCollisions(config, registry) {
  const ownEntry = getRegistryEntry(config.id, registry);
  if (!ownEntry?.port) return [];
  const blockRange = getPortBlockRange(ownEntry.port);
  return registry.components
    .filter((entry) => entry.id !== config.id)
    .flatMap((entry) => {
      const siblingRoot = getCheckoutRoot(getSiblingEntryRoot(config.root, entry));
      if (!siblingRoot) return [];
      return getRepoPorts(siblingRoot)
        .filter(({ port }) => isPortInRange(port, blockRange))
        .map(({ port, file }) => ({ id: entry.id, port, file }));
    });
}

/**
 * Every registry entry checked out under `registryRoot` (the devkit checkout — registry paths
 * are relative to it): ports it uses outside its own block → [{ id, port, file, ownerId }].
 * `ownerId` is the entry whose block holds the port (a collision), or null. kmwc.ports itself
 * counts — a stale kmwc.ports is the same drift. A repo may use the blocks of entries that live
 * inside it (the devkit's Makefile runs the playground).
 */
export function getRegistryPortStrays(registry, registryRoot = DEVKIT_ROOT) {
  const blockOwners = registry.components
    .filter((entry) => typeof entry.port === 'number')
    .map((entry) => ({ ...entry, root: getRegistryEntryRoot(entry, registryRoot) }));
  const getOwnerId = (port) => blockOwners.find((owner) => isPortInRange(port, getPortBlockRange(owner.port)))?.id || null;
  return blockOwners.flatMap((entry) => {
    if (!existsSync(join(entry.root, 'package.json'))) return [];
    const ownBlockRanges = blockOwners
      .filter((owner) => owner.root === entry.root || owner.root.startsWith(entry.root + sep))
      .map((owner) => getPortBlockRange(owner.port));
    return getRepoPorts(entry.root)
      .filter(({ port }) => !ownBlockRanges.some((blockRange) => isPortInRange(port, blockRange)))
      .map(({ port, file }) => ({ id: entry.id, port, file, ownerId: getOwnerId(port) }));
  });
}

/** This repo's own configs naming a port outside its block (a hand-written vite.config before migration). */
function getOwnPortsOutsideBlock(config, portBlock) {
  const blockRange = getPortBlockRange(portBlock);
  return getRepoPorts(config.root).filter(({ port, file }) => !isPortInRange(port, blockRange) && !file.startsWith(KMWC_PORTS_FILE_PREFIX));
}

/** Doctor step: script --port flags, own configs and docs outside the block, siblings inside it. */
export function checkPorts({ config, registry, registryEntry }, { addPass, addWarning, addError }) {
  if (!registryEntry?.port) return;
  const portBlock = registryEntry.port;
  const blockLabel = getPortBlockRange(portBlock).join('–');
  const scriptPortMismatches = getScriptPortMismatches(config.packageJson.scripts, config.ports);
  for (const { scriptName, port, expectedPort } of scriptPortMismatches) {
    addError(CHECK_NAMES.ports, `script "${scriptName}" pins --port ${port}; kmwc.ports gives ${expectedPort}`, `drop the --port flag (the preset reads kmwc.ports)`);
  }
  const ownStrayPorts = getOwnPortsOutsideBlock(config, portBlock).filter(({ file }) => !file.startsWith('package.json#scripts.'));
  for (const { port, file } of ownStrayPorts) addError(CHECK_NAMES.ports, `${file} uses port ${port}, outside this repo's block ${blockLabel}`, 'take ports from kmwc.ports (the devkit presets do)');
  const siblingCollisions = getSiblingPortCollisions(config, registry);
  for (const { id, port, file } of siblingCollisions) {
    addError(CHECK_NAMES.ports, `${id} uses port ${port} (${file}) — inside this repo's block ${blockLabel}`, `move ${id} to its own components.json block`);
  }
  const stalePortMentions = getStalePortMentions(config.root, portBlock);
  if (stalePortMentions.length) {
    const blockPorts = getPortsForBlock(portBlock);
    addWarning(
      CHECK_NAMES.ports,
      `docs mention ports outside ${blockLabel}: ${stalePortMentions.map(({ file, port }) => `${file} ${port}`).join(', ')}`,
      `update them to ${blockPorts.dev} (dev) / ${blockPorts.image} (image); a doc that names other repos' ports on purpose gets <!-- ${OTHER_PORTS_MARKER}: why -->`
    );
  }
  if (!scriptPortMismatches.length && !ownStrayPorts.length && !siblingCollisions.length && !stalePortMentions.length) {
    addPass(CHECK_NAMES.ports, `scripts, configs, docs and sibling repos keep to block ${blockLabel}`);
  }
}
