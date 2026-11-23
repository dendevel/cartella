import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { ColorSlot, ThemeColors, ThemeDefinition } from '@cartella/shared';
import { deleteTheme, duplicateTheme, updateTheme } from '../../api/layouts.js';
import { useT } from '../../i18n/index.js';

export interface ThemeEditorProps {
  layoutId: string;
  /** The colours this layout lets the user choose, from its manifest. */
  colorSlots: ColorSlot[];
  theme: ThemeDefinition;
  /** Called with the freshly created custom theme after a successful
   * "Duplicate" -- the caller is expected to switch the current
   * selection to it (duplicating only ever produces a new, independent
   * theme; it never changes what's currently selected on its own). */
  onDuplicated: (theme: ThemeDefinition) => void;
  /** Called with the updated theme after a successful "Save". */
  onSaved?: (theme: ThemeDefinition) => void;
  /** Called after a successful "Delete" -- the caller is expected to switch
   * the current selection away from this (now-gone) theme. */
  onDeleted?: (themeId: string) => void;
  /** Called with the colours currently shown (including unsaved edits), so
   * the caller can render a live preview. */
  onColorsChange?: (colors: ThemeColors) => void;
}

// One colour field per colour slot of the layout. Editable (with an explicit
// "Save" button -- no autosave-per-keystroke, consistent with the rest
// of the app) only for `builtIn: false` themes; a `builtIn: true` preset is
// shown read-only, with "Duplicate" as the only way to get an editable
// copy of it.
export default function ThemeEditor({
  layoutId,
  colorSlots,
  theme,
  onDuplicated,
  onSaved,
  onDeleted,
  onColorsChange,
}: ThemeEditorProps) {
  const { t, lang } = useT();
  const [colors, setColors] = useState<ThemeColors>(theme.colors);
  const [duplicateLabelDe, setDuplicateLabelDe] = useState(`${theme.labelDe} (Kopie)`);
  const [duplicateLabelEn, setDuplicateLabelEn] = useState(`${theme.labelEn} (Copy)`);

  // Reset the local edit buffer whenever the *identity* of the theme being
  // edited changes (the user picked a different theme) -- not on every
  // parent re-render, which would otherwise clobber in-progress edits.
  useEffect(() => {
    setColors(theme.colors);
    setDuplicateLabelDe(`${theme.labelDe} (Kopie)`);
    setDuplicateLabelEn(`${theme.labelEn} (Copy)`);
  }, [theme.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onColorsChange?.(colors);
  }, [colors]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveMutation = useMutation({
    mutationFn: () => updateTheme(layoutId, theme.id, colors),
    onSuccess: (updated) => onSaved?.(updated),
  });

  const duplicateMutation = useMutation({
    mutationFn: () => duplicateTheme(layoutId, theme.id, duplicateLabelDe, duplicateLabelEn),
    onSuccess: (created) => onDuplicated(created),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteTheme(layoutId, theme.id),
    onSuccess: () => onDeleted?.(theme.id),
  });

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveMutation.mutate();
  }

  function handleDuplicate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    duplicateMutation.mutate();
  }

  function handleDelete() {
    if (window.confirm(t('themeEditor.confirmDelete', { name: lang === 'en' ? theme.labelEn : theme.labelDe }))) {
      deleteMutation.mutate();
    }
  }

  return (
    <div className="theme-editor">
      <h3>
        {lang === 'en' ? theme.labelEn : theme.labelDe}{' '}
        <span className={theme.builtIn ? 'chip' : 'chip ok'}>{theme.builtIn ? t('themeEditor.builtIn') : t('themeEditor.custom')}</span>
      </h3>

      <form onSubmit={handleSave}>
        <fieldset disabled={theme.builtIn} className="color-list">
          {colorSlots.map(({ key, labelDe, labelEn, hintDe, hintEn }) => {
            const value = colors[key] ?? '#000000';
            const hint = lang === 'en' ? hintEn : hintDe;
            return (
              <div key={key} className="color-row">
                <label htmlFor={`theme-color-${key}`}>
                  {lang === 'en' ? labelEn : labelDe}
                  {hint && <small>{hint}</small>}
                </label>
                <input
                  id={`theme-color-${key}`}
                  type="color"
                  value={value}
                  onChange={(e) => setColors((prev) => ({ ...prev, [key]: e.target.value }))}
                />
                <code>{value.toUpperCase()}</code>
              </div>
            );
          })}
        </fieldset>

        {theme.builtIn ? (
          <p className="muted" style={{ fontSize: '0.9em' }}>
            {t('themeEditor.builtInHint')}
          </p>
        ) : (
          <>
            {saveMutation.isError && (
              <p style={{ color: 'var(--danger)' }}>
                {saveMutation.error instanceof Error
                  ? saveMutation.error.message
                  : t('themeEditor.saveFailed')}
              </p>
            )}
            <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? t('common.saving') : t('common.save')}
              </button>
              <button type="button" className="btn-danger" onClick={handleDelete} disabled={deleteMutation.isPending}>
                {deleteMutation.isPending ? t('common.deleting') : t('common.delete')}
              </button>
            </div>
            {deleteMutation.isError && (
              <p style={{ color: 'var(--danger)' }}>
                {deleteMutation.error instanceof Error
                  ? deleteMutation.error.message
                  : t('themeEditor.deleteFailed')}
              </p>
            )}
          </>
        )}
      </form>

      <hr />

      <form onSubmit={handleDuplicate}>
        <h4 style={{ margin: '0 0 0.75rem' }}>{t('themeEditor.duplicate')}</h4>
        <div className="field-grid">
          <div className="field">
            <label htmlFor="duplicate-label-de">{t('themeEditor.nameDe')}</label>
            <input
              id="duplicate-label-de"
              type="text"
              value={duplicateLabelDe}
              onChange={(e) => setDuplicateLabelDe(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="duplicate-label-en">{t('themeEditor.nameEn')}</label>
            <input
              id="duplicate-label-en"
              type="text"
              value={duplicateLabelEn}
              onChange={(e) => setDuplicateLabelEn(e.target.value)}
            />
          </div>
        </div>
        {duplicateMutation.isError && (
          <p style={{ color: 'var(--danger)' }}>
            {duplicateMutation.error instanceof Error
              ? duplicateMutation.error.message
              : t('themeEditor.duplicateFailed')}
          </p>
        )}
        <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
          <button type="submit" disabled={duplicateMutation.isPending}>
            {duplicateMutation.isPending ? t('themeEditor.duplicating') : t('themeEditor.duplicate')}
          </button>
        </div>
      </form>
    </div>
  );
}
