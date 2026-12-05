import type { DatePeriod, Language } from './types.js';

const ONGOING = /^(heute|present|today|now|jetzt|aktuell|current)$/i;
// `\S` right after `\s+` keeps the match unambiguous (no polynomial
// backtracking on long runs of whitespace).
const SINCE = /^(seit|since|ab|from)\s+(\S.*)$/i;
// Checked in this order at each position, so "--" wins over "-".
const RANGE_SEPARATORS = ['--', '–', '—', '-'];

/** Splits at the first range separator that has text on both sides. A plain
 * scan instead of a regex, which avoids backtracking (ReDoS) on long input. */
function splitRange(value: string): [string, string] | undefined {
  for (let i = 1; i < value.length; i++) {
    for (const separator of RANGE_SEPARATORS) {
      if (!value.startsWith(separator, i)) continue;
      const rest = value.slice(i + separator.length);
      if (rest.length > 0) return [value.slice(0, i), rest];
    }
  }
  return undefined;
}

/** Parses a legacy free-text range ("09/2016--heute", "seit 07/2024",
 * "08/2007--06/2016", "2015") into a `DatePeriod`. */
export function parseDateRange(text: string): DatePeriod | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const since = SINCE.exec(value);
  if (since) return { from: (since[2] ?? '').trim(), current: true, currentStyle: 'since' };
  const range = splitRange(value);
  if (range) {
    const [from, to] = range;
    return ONGOING.test(to.trim())
      ? { from: from.trim(), current: true, currentStyle: 'until' }
      : { from: from.trim(), to: to.trim() };
  }
  return { from: value };
}

/** The structured period if set, else whatever the legacy text yields. */
export function resolvePeriod(dateRange: string, period: DatePeriod | undefined): DatePeriod | undefined {
  return period ?? parseDateRange(dateRange);
}

/** Renders a period with LaTeX-style `--` for the en dash, e.g.
 * "09/2016--heute", "since 07/2024", "08/2007--06/2016". */
export function formatPeriod(period: DatePeriod, language: Language): string {
  const from = period.from.trim();
  if (period.current) {
    if (period.currentStyle === 'since') return `${language === 'en' ? 'since' : 'seit'} ${from}`.trim();
    return `${from}--${language === 'en' ? 'present' : 'heute'}`;
  }
  const to = period.to?.trim();
  return to && from ? `${from}--${to}` : from || to || '';
}

/** Display text for an entry: formatted `period` when set, otherwise the
 * legacy free text with its "heute"/"seit" translated for English. */
export function displayDateRange(dateRange: string, period: DatePeriod | undefined, language: Language): string {
  const resolved = resolvePeriod(dateRange, period);
  return resolved ? formatPeriod(resolved, language) : dateRange;
}
