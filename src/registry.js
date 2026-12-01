/**
 * The registry: components.json — every Keenmate repo with its kind, CSS
 * prefix, port block and colours. One place answers "which block / prefix /
 * accent does this repo own, and where is its checkout".
 *
 * Port blocks: every repo owns one block of 100 (`port`): dev server = block,
 * preview = +1, examples image = +10. Each kind has its own range with headroom,
 * numbered by 100 in registry order, so a new component lands next to the
 * other components.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEVKIT_ROOT } from './devkit-root.js';
import { REGISTRY_KINDS } from './constants.js';
import { getJsonFile } from './helpers/file-system.js';

const REGISTRY_PATH = join(DEVKIT_ROOT, 'components.json');

export const PORT_BLOCK_SIZE = 100;
export const PREVIEW_PORT_OFFSET = 1;
export const IMAGE_PORT_OFFSET = 10;
export const PORT_RANGES = [
  { kinds: [REGISTRY_KINDS.component], firstBlock: 12100, lastBlock: 14900 },
  { kinds: [REGISTRY_KINDS.library], firstBlock: 15000, lastBlock: 15900 },
  { kinds: [REGISTRY_KINDS.showcase, REGISTRY_KINDS.docs], firstBlock: 16000, lastBlock: 16900 },
  { kinds: [REGISTRY_KINDS.test], firstBlock: 17000, lastBlock: 17900 },
];

export function getRegistry() {
  return getJsonFile(REGISTRY_PATH);
}

/** The registry entry of `id`, or null. */
export function getRegistryEntry(id, registry = getRegistry()) {
  return registry.components.find((entry) => entry.id === id) ?? null;
}

/** The registry kind of `id` (`component`, `library` …); `component` when it isn't registered. */
export function getRegistryKind(id, registry = getRegistry()) {
  return getRegistryEntry(id, registry)?.kind || REGISTRY_KINDS.component;
}

/** The repo's colour pair from components.json ([start, end]), or null. */
export function getRegistryAccent(id, registry = getRegistry()) {
  return getRegistryEntry(id, registry)?.accent || null;
}

/**
 * An entry's checkout. Registry paths are relative to the devkit checkout, which sits
 * beside the components (`../web-multiselect`); an entry without one is `../<id>`.
 */
export function getRegistryEntryRoot(entry, registryRoot = DEVKIT_ROOT) {
  return resolve(registryRoot, entry.path || `../${entry.id}`);
}

/**
 * A sibling's checkout next to the repo at `root`, or null: registry paths are relative to the
 * devkit checkout, which sits beside the components, so `../<id>` resolves from any component
 * root too. Entries inside the devkit (`.`, `playground`), the repo itself and a sibling that
 * isn't checked out (no package.json) give null.
 */
export function getSiblingCheckoutRoot(root, entry) {
  if (!entry.path?.startsWith('../')) return null;
  const siblingRoot = getRegistryEntryRoot(entry, root);
  return siblingRoot !== resolve(root) && existsSync(join(siblingRoot, 'package.json')) ? siblingRoot : null;
}

/** Insert `entry` after the last entry of its kind (registry order is port order) and save components.json. */
export function addRegistryEntry(entry) {
  const registry = getRegistry();
  const lastSameKindIndex = registry.components.map((existingEntry) => existingEntry.kind).lastIndexOf(entry.kind);
  registry.components.splice(lastSameKindIndex + 1, 0, entry);
  writeFileSync(REGISTRY_PATH, renderRegistryJson(registry));
}

// An array of strings / numbers only, spread over lines by JSON.stringify.
const PRIMITIVE_ARRAY_PATTERN = /\[\n\s*((?:"[^"\n]*"|-?[\d.]+)(?:,\n\s*(?:"[^"\n]*"|-?[\d.]+))*)\n\s*\]/g;

/** components.json as it's written by hand: two-space JSON, a short array (an `accent` pair) on one line. */
export function renderRegistryJson(registry) {
  const json = JSON.stringify(registry, null, 2).replace(PRIMITIVE_ARRAY_PATTERN, (_, items) => `[${items.split(/,\n\s*/).join(', ')}]`);
  return `${json}\n`;
}

export function getPortsForBlock(portBlock) {
  return { dev: portBlock, preview: portBlock + PREVIEW_PORT_OFFSET, image: portBlock + IMAGE_PORT_OFFSET };
}

/** [first, last] port of a block. */
export function getPortBlockRange(portBlock) {
  return [portBlock, portBlock + PORT_BLOCK_SIZE - 1];
}

/** Is `port` inside the [first, last] range? */
export function isPortInRange(port, [firstPort, lastPort]) {
  return port >= firstPort && port <= lastPort;
}

export function getPortRange(kind) {
  const portRange = PORT_RANGES.find((range) => range.kinds.includes(kind));
  if (!portRange) throw new Error(`kmwc: no port range for registry kind "${kind}"`);
  return portRange;
}

/** The next free block in the kind's range (after the highest block used by that range). */
export function getNextPortBlock(registry = getRegistry(), kind = REGISTRY_KINDS.component) {
  const portRange = getPortRange(kind);
  const usedBlocks = registry.components
    .filter((entry) => portRange.kinds.includes(entry.kind) && typeof entry.port === 'number')
    .map((entry) => entry.port);
  const nextBlock = usedBlocks.length ? Math.max(...usedBlocks) + PORT_BLOCK_SIZE : portRange.firstBlock;
  if (nextBlock > portRange.lastBlock) throw new Error(`kmwc: the ${portRange.kinds.join('/')} port range ${portRange.firstBlock}–${portRange.lastBlock} is full`);
  return nextBlock;
}
