import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveWithin } from '../utils/safePath.js';

describe('resolveWithin', () => {
  const base = resolve('some', 'data');

  it('resolves paths inside the base directory', () => {
    expect(resolveWithin(base, 'abc', 'file.json')).toBe(join(base, 'abc', 'file.json'));
    expect(resolveWithin(base)).toBe(base);
  });

  it('rejects paths that escape the base directory', () => {
    expect(() => resolveWithin(base, '..', 'other.json')).toThrow();
    expect(() => resolveWithin(base, 'a', '..', '..', 'x')).toThrow();
    expect(() => resolveWithin(base, resolve('/etc/passwd'))).toThrow();
    // A sibling whose name merely starts with the base name is outside too.
    expect(() => resolveWithin(base, '..', 'data-evil', 'x')).toThrow();
  });
});
