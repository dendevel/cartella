import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Language, ThemeColors } from '@cartella/shared';
import { renderDesignPreview } from '../../api/layouts.js';
import { listProfiles, renderCvPreview } from '../../api/profiles.js';
import { t as translateNow, useT } from '../../i18n/index.js';

const SAMPLE = 'sample';

export interface ThemePreviewProps {
  layoutId: string;
  themeId: string;
  /** Colours to show, including unsaved edits. */
  colors: ThemeColors;
}

const DEBOUNCE_MS = 700;

/** Live preview of a CV design: renders the sample CV (or a profile's base
 * CV) as the real PDF
 * (same LaTeX pipeline as the export) with the given colours, re-rendering
 * shortly after the colours, profile or language change. */
export default function ThemePreview({ layoutId, themeId, colors }: ThemePreviewProps) {
  const { t } = useT();
  const { data: profiles } = useQuery({ queryKey: ['profiles'], queryFn: listProfiles });
  // Default: the built-in sample CV, which has content in every section.
  const [source, setSource] = useState<string>(SAMPLE);
  const [language, setLanguage] = useState<Language>('de');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = source === SAMPLE ? undefined : profiles?.find((p) => p.id === source);
  const colorsKey = JSON.stringify(colors);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    const timer = setTimeout(async () => {
      setIsRendering(true);
      setError(null);
      try {
        const blob = profile
          ? await renderCvPreview(profile.id, profile.baseCv, {
              language,
              layout: layoutId,
              theme: themeId,
              themeColors: colors,
            })
          : await renderDesignPreview(layoutId, { language, theme: themeId, themeColors: colors });
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : translateNow('preview.failed'));
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      // Free the previous PDF once the next one replaces it.
      if (url) setTimeout(() => URL.revokeObjectURL(url as string), 5_000);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.baseCv, language, layoutId, themeId, colorsKey]);

  return (
    <div className="theme-preview card">
      <div className="theme-preview-bar">
        <h3>{t('common.preview')}</h3>
        <span className="spacer" />
        <select
          id="theme-preview-source"
          aria-label={t('themePreview.source')}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value={SAMPLE}>{t('themePreview.sample')}</option>
          {(profiles ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
        </select>
        <div className="seg" role="group" aria-label={t('workspace.previewLanguage')}>
          <button type="button" aria-pressed={language === 'de'} onClick={() => setLanguage('de')}>
            DE
          </button>
          <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
            EN
          </button>
        </div>
      </div>

      <div className="theme-preview-frame" aria-busy={isRendering}>
        {error && <p className="theme-preview-empty form-error">{error}</p>}
        {pdfUrl && !error && (
          <iframe
            title={t('themePreview.frameTitle')}
            src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`}
          />
        )}
        {isRendering && <span className="theme-preview-status">{t('preview.rendering')}</span>}
      </div>
      <p className="muted" style={{ fontSize: '0.82em', margin: '10px 2px 0' }}>
        {profile ? t('themePreview.hintProfile', { name: profile.displayName }) : t('themePreview.hintSample')}{' '}
        {t('themePreview.hintSave')}
      </p>
    </div>
  );
}
