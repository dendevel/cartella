import { describe, expect, it } from 'vitest';
import { sameContent } from './sameContent.js';

describe('sameContent', () => {
  it('ignores key order and undefined-valued keys', () => {
    expect(sameContent({ type: 'x', id: 1, note: undefined }, { id: 1, type: 'x' })).toBe(true);
    expect(sameContent({ a: [{ b: 1, c: 2 }] }, { a: [{ c: 2, b: 1 }] })).toBe(true);
  });

  it('detects real differences', () => {
    expect(sameContent({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameContent({ a: 1 }, { a: 1, b: null })).toBe(false);
    expect(sameContent([1, 2], [2, 1])).toBe(false);
    expect(sameContent({ a: [1] }, { a: { 0: 1 } })).toBe(false);
    expect(sameContent('', undefined)).toBe(false);
  });
});
