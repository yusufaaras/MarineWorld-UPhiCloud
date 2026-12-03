/**
 * Utility to deeply sanitize objects before saving to Firestore,
 * stripping all `undefined` properties recursively.
 */
export function sanitizeUndefined<T>(val: T): T {
  if (val === undefined || val === null) {
    return val;
  }
  try {
    const cleaned = JSON.parse(
      JSON.stringify(val, (key, value) => {
        if (value === undefined || typeof value === "function") {
          return undefined;
        }
        return value;
      })
    );
    return cleaned as T;
  } catch {
    return val;
  }
}
