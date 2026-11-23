/** Deep equality for JSON-like data that ignores object key order and keys
 * whose value is `undefined` -- i.e. "would these serialize to the same
 * document?". Plain `JSON.stringify` comparison is not enough: the backend's
 * zod schemas return objects with their keys in *schema* order, so a CV
 * built client-side (e.g. the default sections) never string-equals its own
 * saved copy, and the editor would report unsaved changes forever. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameContent(item, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const definedKeys = (o: object) =>
      Object.entries(o)
        .filter(([, v]) => v !== undefined)
        .map(([k]) => k);
    const keysA = definedKeys(a);
    const keysB = definedKeys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (key) => Object.prototype.hasOwnProperty.call(b, key) &&
        sameContent((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    );
  }
  return false;
}
