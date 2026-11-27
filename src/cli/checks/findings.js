/**
 * Model: what a doctor check found. Every check adds to one list —
 * `{ level, checkName, message, fixHint?, isAcceptedDeviation? }` — which
 * doctor prints (or emits as `--json`) and counts.
 */

export const FINDING_LEVELS = { pass: 'pass', warning: 'warning', error: 'error' };

/** A findings list with one `add*` per level. `isAcceptedDeviation`: a rulebook failure VALIDATION-NOTES.md accepts. */
export function createFindings() {
  const results = [];
  return {
    results,
    addPass: (checkName, message, { isAcceptedDeviation = false } = {}) =>
      results.push({ level: FINDING_LEVELS.pass, checkName, message, ...(isAcceptedDeviation ? { isAcceptedDeviation } : {}) }),
    addWarning: (checkName, message, fixHint) => results.push({ level: FINDING_LEVELS.warning, checkName, message, fixHint }),
    addError: (checkName, message, fixHint) => results.push({ level: FINDING_LEVELS.error, checkName, message, fixHint }),
  };
}

/** `found` items in a warning: the first three, then `…`. */
export function renderFirstItems(items, renderItem, maxCount = 3) {
  return items.slice(0, maxCount).map(renderItem).join('; ') + (items.length > maxCount ? ' …' : '');
}
