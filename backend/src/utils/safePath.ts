import { resolve, sep } from 'node:path';

/**
 * Joins `segments` onto `baseDir` and returns the absolute result, but only if
 * it stays inside `baseDir`; throws otherwise. Every store already validates
 * IDs (UUIDs, layout slugs) before building a path, so this should never
 * throw in practice. It is the defense-in-depth containment check that also
 * lets static analysis see that no client input can escape the data
 * directory. Uses the platform separator, so it works on Windows too.
 */
export function resolveWithin(baseDir: string, ...segments: string[]): string {
  const root = resolve(baseDir);
  const target = resolve(root, ...segments);
  if (target !== root && !target.startsWith(root.endsWith(sep) ? root : root + sep)) {
    throw new Error('Refusing to access a path outside the data directory');
  }
  return target;
}
