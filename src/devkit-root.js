/**
 * Where the devkit itself lives — Node only (constants.js stays browser-safe:
 * the examples kit imports it).
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the devkit package root (this repo). */
export const DEVKIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
