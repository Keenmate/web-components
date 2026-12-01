/**
 * Side layer: localStorage that never throws for an unavailable store. Private mode, a full quota
 * or a sandboxed iframe make the calls throw a DOMException (SecurityError, QuotaExceededError);
 * the kit then degrades to "nothing saved" — the page still works, it just forgets on reload.
 * Anything else is a bug and is thrown.
 */

/** Rethrow `error` unless it's the store being unavailable. */
function assertStorageUnavailable(error) {
  if (!(error instanceof DOMException)) throw error;
}

/** The stored string, or null when there is none or storage is unavailable. */
export function getStoredItem(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    assertStorageUnavailable(error);
    return null;
  }
}

/** Store `value`; false when storage is unavailable. */
export function setStoredItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    assertStorageUnavailable(error);
    return false;
  }
}

export function removeStoredItem(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // storage unavailable — nothing was stored
    assertStorageUnavailable(error);
  }
}

/** A stored JSON value, or `fallbackValue` when there is none or it doesn't parse (saved by hand, or by an older kit). */
export function getStoredJson(key, fallbackValue) {
  try {
    return JSON.parse(getStoredItem(key) ?? 'null') ?? fallbackValue;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return fallbackValue;
  }
}
