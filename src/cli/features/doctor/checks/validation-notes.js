/**
 * Accepted rulebook deviations: VALIDATION-NOTES.md is the rulebook's file for
 * architectural decisions that knowingly fail a check. Doctor reports such a
 * failure as a pass, saying it was accepted.
 */
import { join } from 'node:path';
import { getFileTextOrNull } from '../../../../helpers/file-system.js';
import { getComponentFileText } from '../../../../providers/component-files-provider.js';

export const VALIDATION_NOTES_FILE = 'VALIDATION-NOTES.md';
const CHECK_ID_PATTERN = /\bC-[A-Z]+-\d+\b/g;

/**
 * Check ids accepted in VALIDATION-NOTES.md text: every `C-XX-N` in a `##` heading
 * (`## C-CST-4 / C-CST-10 — …` accepts both). Only headings count, so prose that
 * merely mentions a check doesn't accept it.
 */
export function parseAcceptedCheckIds(notesText) {
  if (!notesText) return new Set();
  const headings = notesText.split(/\r?\n/).filter((line) => /^##\s/.test(line));
  return new Set(headings.flatMap((heading) => heading.match(CHECK_ID_PATTERN) || []));
}

/** The check ids `root`'s VALIDATION-NOTES.md accepts (none without the file). */
export function getAcceptedCheckIds(root) {
  return parseAcceptedCheckIds(getComponentFileText(root, VALIDATION_NOTES_FILE));
}
