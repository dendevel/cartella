import { formatPeriod, resolvePeriod, type DatePeriod } from '@cartella/shared';
import { useT } from '../../i18n/index.js';

export interface PeriodFieldsProps {
  /** Legacy free-text range, read when `period` is not set yet. */
  dateRange: string;
  period?: DatePeriod;
  /** Receives the new structured period plus the matching German text,
   * which keeps the legacy `dateRange` field in sync. */
  onChange: (period: DatePeriod, dateRange: string) => void;
  /** Prefix for the accessible names, e.g. "Period at employer". */
  label?: string;
}

const inputStyle = { width: '6.5rem' };

/** "von" / "bis" / "aktuell" instead of one free-text range: the displayed
 * text ("09/2016--heute", "since 09/2016", ...) is generated per CV language,
 * so ongoing periods no longer have to be typed in German only. Older
 * entries' free text is parsed into the fields on the fly. */
export default function PeriodFields({ dateRange, period, onChange, label: labelProp }: PeriodFieldsProps) {
  const { t } = useT();
  const label = labelProp ?? t('period.label');
  const value: DatePeriod = resolvePeriod(dateRange, period) ?? { from: '' };

  function update(patch: Partial<DatePeriod>) {
    const next: DatePeriod = { ...value, ...patch };
    if (next.current) delete next.to;
    else delete next.currentStyle;
    if (!next.to) delete next.to;
    if (!next.current) delete next.current;
    onChange(next, formatPeriod(next, 'de'));
  }

  return (
    <span role="group" aria-label={label} style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
      <input
        type="text"
        placeholder={t('period.fromPlaceholder')}
        aria-label={t('period.fromAria', { label })}
        style={inputStyle}
        value={value.from}
        onChange={(e) => update({ from: e.target.value })}
      />
      <span aria-hidden>–</span>
      <input
        type="text"
        placeholder={value.current ? t('period.today') : t('period.toPlaceholder')}
        aria-label={t('period.toAria', { label })}
        style={inputStyle}
        disabled={value.current}
        value={value.current ? '' : (value.to ?? '')}
        onChange={(e) => update({ to: e.target.value })}
      />
      <label style={{ whiteSpace: 'nowrap' }}>
        <input type="checkbox" checked={!!value.current} onChange={(e) => update({ current: e.target.checked })} /> {t('period.current')}
      </label>
      {value.current && (
        <select
          aria-label={t('period.styleAria', { label })}
          value={value.currentStyle ?? 'until'}
          onChange={(e) => update({ currentStyle: e.target.value as 'until' | 'since' })}
        >
          <option value="until">{t('period.styleUntil', { from: value.from || t('period.monthYear') })}</option>
          <option value="since">{t('period.styleSince', { from: value.from || t('period.monthYear') })}</option>
        </select>
      )}
    </span>
  );
}
