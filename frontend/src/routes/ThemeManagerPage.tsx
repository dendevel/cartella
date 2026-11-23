import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LayoutDefinition, ThemeColors, ThemeDefinition } from '@cartella/shared';
import ThemePreview from '../components/theme/ThemePreview.js';
import { installLayout, listLayoutProblems, listLayouts, removeLayout } from '../api/layouts.js';
import ThemeEditor from '../components/theme/ThemeEditor.js';
import { useT } from '../i18n/index.js';

// "CV designs": pick a layout, see what it offers, install or remove user
// layouts, and duplicate/edit colour themes of the selected layout with a
// live PDF preview. Themes belong to a layout, not to an application.
export default function ThemeManagerPage() {
  const queryClient = useQueryClient();
  const { t: tr, lang } = useT();
  const {
    data: layouts,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['layouts'],
    queryFn: listLayouts,
  });

  const { data: problems } = useQuery({ queryKey: ['layoutProblems'], queryFn: listLayoutProblems });
  const [layoutId, setLayoutId] = useState('');
  const [installedName, setInstalledName] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [selectedThemeId, setSelectedThemeId] = useState('');
  const [previewColors, setPreviewColors] = useState<ThemeColors | null>(null);

  useEffect(() => {
    if (!layouts || layouts.length === 0) return;
    const layout = layouts.find((l) => l.id === layoutId) ?? layouts[0];
    if (layout.id !== layoutId) setLayoutId(layout.id);
    const stillExists = layout.themes.some((t) => t.id === selectedThemeId);
    if (!stillExists) setSelectedThemeId(layout.themes[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layouts, layoutId]);

  async function refreshLayouts() {
    await queryClient.invalidateQueries({ queryKey: ['layouts'] });
    await queryClient.invalidateQueries({ queryKey: ['layoutProblems'] });
  }

  const installMutation = useMutation({
    mutationFn: (file: File) => installLayout(file),
    onSuccess: async (installed) => {
      setInstalledName(lang === 'en' ? installed.labelEn : installed.labelDe);
      await refreshLayouts();
      setLayoutId(installed.id);
      setPreviewColors(null);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeLayout(id),
    onSuccess: async () => {
      setLayoutId('');
      setPreviewColors(null);
      await refreshLayouts();
    },
  });

  if (isLoading) return <p>{tr('themes.loading')}</p>;
  if (isError || !layouts) {
    return (
      <p style={{ color: 'var(--danger)' }}>
        {error instanceof Error ? error.message : tr('themes.loadFailed')}
      </p>
    );
  }

  const layout = layouts.find((l) => l.id === layoutId);
  const selectedTheme: ThemeDefinition | undefined = layout?.themes.find((t) => t.id === selectedThemeId);

  // Updates the cached `GET /api/layouts` result in place, rather than
  // invalidating and refetching -- avoids a network round trip (and the
  // resulting flicker where `selectedTheme` briefly can't be found) just to
  // reflect a change this same request already returned.
  function upsertThemeInCache(targetLayoutId: string, updated: ThemeDefinition) {
    queryClient.setQueryData<LayoutDefinition[]>(['layouts'], (old) =>
      old?.map((l) =>
        l.id !== targetLayoutId
          ? l
          : {
              ...l,
              themes: l.themes.some((t) => t.id === updated.id)
                ? l.themes.map((t) => (t.id === updated.id ? updated : t))
                : [...l.themes, updated],
            },
      ),
    );
  }

  function removeThemeFromCache(targetLayoutId: string, removedThemeId: string) {
    queryClient.setQueryData<LayoutDefinition[]>(['layouts'], (old) =>
      old?.map((l) =>
        l.id !== targetLayoutId ? l : { ...l, themes: l.themes.filter((t) => t.id !== removedThemeId) },
      ),
    );
    setSelectedThemeId('');
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>{tr('nav.cvDesigns')}</h2>
          <p>{tr('themes.intro')}</p>
        </div>
      </div>

      <div className="theme-layout">
        <div className="form-card">
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="theme-manager-layout">{tr('layoutPicker.layout')}</label>
            <select
              id="theme-manager-layout"
              value={layoutId}
              onChange={(e) => {
                setLayoutId(e.target.value);
                setPreviewColors(null);
              }}
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {lang === 'en' ? l.labelEn : l.labelDe}
                </option>
              ))}
            </select>
          </div>

          {layout && (
            <div className="layout-info">
              <p>
                <span className={layout.source === 'builtIn' ? 'chip' : 'chip ok'}>
                  {layout.source === 'builtIn' ? tr('layouts.builtIn') : tr('layouts.installed')}
                </span>{' '}
                <span className="muted">
                  {[
                    tr('layouts.meta', { version: layout.version }),
                    layout.author ? tr('layouts.by', { author: layout.author }) : '',
                    layout.license ? tr('layouts.license', { license: layout.license }) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
              {(lang === 'en' ? layout.descriptionEn : layout.descriptionDe) && (
                <p>{lang === 'en' ? layout.descriptionEn : layout.descriptionDe}</p>
              )}
              {layout.columns.length === 1 && <p className="muted">{tr('layouts.oneColumn')}</p>}
              {!layout.coverLetter && <p className="muted">{tr('layouts.noCoverLetter')}</p>}
              {layout.source === 'user' && (
                <button
                  type="button"
                  className="btn-danger"
                  disabled={removeMutation.isPending}
                  onClick={() => {
                    const name = lang === 'en' ? layout.labelEn : layout.labelDe;
                    if (window.confirm(tr('layouts.confirmRemove', { name }))) removeMutation.mutate(layout.id);
                  }}
                >
                  {removeMutation.isPending ? tr('layouts.removing') : tr('layouts.remove')}
                </button>
              )}
              {removeMutation.isError && (
                <p style={{ color: 'var(--danger)' }}>
                  {removeMutation.error instanceof Error ? removeMutation.error.message : ''}
                </p>
              )}
            </div>
          )}

          <div className="field" style={{ margin: '1.25rem 0' }}>
            <label htmlFor="theme-manager-theme">{tr('common.theme')}</label>
            <select
              id="theme-manager-theme"
              value={selectedThemeId}
              onChange={(e) => setSelectedThemeId(e.target.value)}
            >
              {(layout?.themes ?? []).map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {lang === 'en' ? theme.labelEn : theme.labelDe} {theme.builtIn ? '' : tr('themes.customSuffix')}
                </option>
              ))}
            </select>
          </div>

          {selectedTheme && layout && (
            <ThemeEditor
              key={`${layout.id}/${selectedTheme.id}`}
              layoutId={layout.id}
              colorSlots={layout.colorSlots}
              theme={selectedTheme}
              onColorsChange={setPreviewColors}
              onDuplicated={(created) => {
                upsertThemeInCache(layout.id, created);
                setSelectedThemeId(created.id);
              }}
              onSaved={(updated) => upsertThemeInCache(layout.id, updated)}
              onDeleted={(removedThemeId) => removeThemeFromCache(layout.id, removedThemeId)}
            />
          )}

          <hr />
          <div className="layout-install">
            <input
              ref={fileInput}
              type="file"
              accept=".zip,application/zip"
              hidden
              data-testid="layout-zip-input"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                setInstalledName('');
                if (file) installMutation.mutate(file);
              }}
            />
            <button
              type="button"
              disabled={installMutation.isPending}
              onClick={() => fileInput.current?.click()}
            >
              {installMutation.isPending ? tr('layouts.installing') : tr('layouts.install')}
            </button>
            <p className="muted" style={{ fontSize: '0.9em' }}>
              {tr('layouts.installHint')}
            </p>
            {installedName && !installMutation.isPending && (
              <p style={{ color: 'var(--success)' }}>{tr('layouts.installedOk', { name: installedName })}</p>
            )}
            {installMutation.isError && (
              <p style={{ color: 'var(--danger)' }}>
                {tr('layouts.installFailed')}{' '}
                {installMutation.error instanceof Error ? installMutation.error.message : ''}
              </p>
            )}
            {problems && problems.length > 0 && (
              <div className="muted" style={{ fontSize: '0.9em' }}>
                <p>{tr('layouts.problems')}</p>
                <ul>
                  {problems.map((p) => (
                    <li key={`${p.source}/${p.folder}`}>
                      <code>{p.folder}</code>: {p.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {selectedTheme && layout && (
          <ThemePreview
            layoutId={layout.id}
            themeId={selectedTheme.id}
            colors={previewColors ?? selectedTheme.colors}
          />
        )}
      </div>
    </section>
  );
}
