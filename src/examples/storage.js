/**
 * Side layer: localStorage that never throws. Private mode, a full quota or a
 * sandboxed iframe make every call throw; the kit then degrades to "nothing
 * saved" — the page still works, it just forgets on reload.
 */

/** The stored string, or null when there is none or storage is unavailable. */
export function getStoredItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Store `value`; false when storage is unavailable. */
export function setStoredItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStoredItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable — nothing was stored */
  }
}

/** A stored JSON value, or `fallbackValue` when there is none or it doesn't parse. */
export function getStoredJson(key, fallbackValue) {
  try {
    return JSON.parse(getStoredItem(key) ?? 'null') ?? fallbackValue;
  } catch {
    return fallbackValue;
  }
}
