import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listLayouts } from '../../api/layouts.js';
import { useT } from '../../i18n/index.js';

export interface LayoutThemeSelection {
  layout: string;
  theme: string;
}

export interface LayoutPickerProps {
  value: LayoutThemeSelection;
  onChange: (selection: LayoutThemeSelection) => void;
}

// Layout and theme selection, driven entirely by `GET /api/layouts` (no
// hardcoded options): a layout dropdown plus the selected layout's themes.
// Editing themes and installing layouts happens on "CV designs".
export default function LayoutPicker({ value, onChange }: LayoutPickerProps) {
  const { t, lang } = useT();
  const { data: layouts, isLoading, isError, error } = useQuery({
    queryKey: ['layouts'],
    queryFn: listLayouts,
  });

  const selectedLayout = useMemo(
    () => layouts?.find((layout) => layout.id === value.layout),
    [layouts, value.layout],
  );

  // If the currently selected layout/theme combination isn't actually valid
  // for the loaded registry (e.g. the initial default theme isn't part of
  // the first registered layout's themes for some reason), fall back to the
  // first registered layout/theme so the dropdowns and the value they report
  // upstream stay in sync with what's actually selectable.
  useEffect(() => {
    if (!layouts || layouts.length === 0) return;
    const layout = layouts.find((l) => l.id === value.layout) ?? layouts[0];
    const theme = layout.themes.find((t) => t.id === value.theme) ?? layout.themes[0];
    if (layout.id !== value.layout || theme?.id !== value.theme) {
      onChange({ layout: layout.id, theme: theme?.id ?? '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layouts]);

  if (isLoading) return <p>{t('layoutPicker.loading')}</p>;
  if (isError || !layouts) {
    return (
      <p style={{ color: 'var(--danger)' }}>
        {error instanceof Error ? error.message : t('layoutPicker.loadFailed')}
      </p>
    );
  }

  return (
    <fieldset>
      <legend>{t('layoutPicker.legend')}</legend>
      <div className="field" style={{ marginBottom: '0.9rem' }}>
        <label htmlFor="layout-picker-layout">{t('layoutPicker.layout')}</label>
        <select
          id="layout-picker-layout"
          value={value.layout}
          onChange={(e) => {
            const layout = layouts.find((l) => l.id === e.target.value);
            if (!layout) return;
            onChange({ layout: layout.id, theme: layout.themes[0]?.id ?? '' });
          }}
        >
          {layouts.map((layout) => (
            <option key={layout.id} value={layout.id}>
              {lang === 'en' ? layout.labelEn : layout.labelDe}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="layout-picker-theme">{t('common.theme')}</label>
        <select
          id="layout-picker-theme"
          value={value.theme}
          onChange={(e) => onChange({ layout: value.layout, theme: e.target.value })}
        >
          {(selectedLayout?.themes ?? []).map((theme) => (
            <option key={theme.id} value={theme.id}>
              {lang === 'en' ? theme.labelEn : theme.labelDe}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
