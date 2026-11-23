import type { ReactNode } from 'react';
import { IconTrash } from '../layout/icons.js';
import { useT } from '../../i18n/index.js';

export interface SectionHeaderValue {
  titleDe: string;
  titleEn: string;
  enabled: boolean;
  column: 'sidebar' | 'main';
}

export interface SectionCardProps {
  typeLabel: string;
  header: SectionHeaderValue;
  onHeaderChange: (header: SectionHeaderValue) => void;
  /** Optional: lets the caller offer a "remove this section" action. Not
   * every caller wires this up -- omit it to leave the section
   * un-removable (e.g. if a future caller wants to protect fixed sections). */
  onRemove?: () => void;
  children: ReactNode;
}

/** Common chrome shared by every section editor: the `CvSectionBase` fields
 * (titles, enabled, column) plus a slot for the type-specific body. */
export default function SectionCard({ typeLabel, header, onHeaderChange, onRemove, children }: SectionCardProps) {
  const { t } = useT();
  return (
    <fieldset>
      <legend>{typeLabel}</legend>

      <div className="section-head">
        <label>
          {t('section.titleDe')}
          <input
            type="text"
            value={header.titleDe}
            onChange={(e) => onHeaderChange({ ...header, titleDe: e.target.value })}
          />
        </label>
        <label>
          {t('section.titleEn')}
          <input
            type="text"
            value={header.titleEn}
            onChange={(e) => onHeaderChange({ ...header, titleEn: e.target.value })}
          />
        </label>
        <div className="section-head-row">
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: '0.6em' }}>
            {t('section.column')}
            <select
              value={header.column}
              onChange={(e) => onHeaderChange({ ...header, column: e.target.value as 'sidebar' | 'main' })}
            >
              <option value="sidebar">{t('section.column.sidebar')}</option>
              <option value="main">{t('section.column.main')}</option>
            </select>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={header.enabled}
              onChange={(e) => onHeaderChange({ ...header, enabled: e.target.checked })}
            />
            {t('common.visible')}
          </label>
          <span style={{ flex: 1 }} />
          {onRemove && (
            <button type="button" className="btn-danger" onClick={onRemove}>
              <IconTrash />
              {t('section.remove')}
            </button>
          )}
        </div>
      </div>

      {children}
    </fieldset>
  );
}
