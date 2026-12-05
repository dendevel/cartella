import { describe, expect, it } from 'vitest';
import { displayDateRange, formatPeriod, parseDateRange } from '@cartella/shared';

describe('date periods', () => {
  it('parses legacy free-text ranges', () => {
    expect(parseDateRange('09/2016--heute')).toEqual({ from: '09/2016', current: true, currentStyle: 'until' });
    expect(parseDateRange('09/2016 – present')).toEqual({ from: '09/2016', current: true, currentStyle: 'until' });
    expect(parseDateRange('seit 07/2024')).toEqual({ from: '07/2024', current: true, currentStyle: 'since' });
    expect(parseDateRange('08/2007--06/2016')).toEqual({ from: '08/2007', to: '06/2016' });
    expect(parseDateRange('2015')).toEqual({ from: '2015' });
    expect(parseDateRange('  ')).toBeUndefined();
  });

  it('parses long hostile input in linear time (no ReDoS)', () => {
    const started = Date.now();
    parseDateRange(`a${' '.repeat(50_000)}x`);
    parseDateRange(`seit${' '.repeat(50_000)}`);
    parseDateRange(`a${'\t'.repeat(50_000)}-`);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('formats per language', () => {
    expect(formatPeriod({ from: '09/2016', current: true }, 'de')).toBe('09/2016--heute');
    expect(formatPeriod({ from: '09/2016', current: true }, 'en')).toBe('09/2016--present');
    expect(formatPeriod({ from: '07/2024', current: true, currentStyle: 'since' }, 'de')).toBe('seit 07/2024');
    expect(formatPeriod({ from: '07/2024', current: true, currentStyle: 'since' }, 'en')).toBe('since 07/2024');
    expect(formatPeriod({ from: '08/2007', to: '06/2016' }, 'en')).toBe('08/2007--06/2016');
    expect(formatPeriod({ from: '', to: '06/2016' }, 'de')).toBe('06/2016');
  });

  it('translates legacy German text for English CVs, and prefers the structured period', () => {
    expect(displayDateRange('09/2016--heute', undefined, 'en')).toBe('09/2016--present');
    expect(displayDateRange('seit 07/2024', undefined, 'en')).toBe('since 07/2024');
    expect(displayDateRange('stale', { from: '01/2020', to: '02/2021' }, 'de')).toBe('01/2020--02/2021');
  });
});
