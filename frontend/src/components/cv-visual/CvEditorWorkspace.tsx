import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CvDocument, CvSection, Language, PersonalData } from '@cartella/shared';
import { hasPhoto, photoUrl } from '../../api/photo.js';
import { renderCvPreview } from '../../api/profiles.js';
import CvSectionsBoard from '../cv-editor/CvSectionsBoard.js';
import CvVisualEditor from './CvVisualEditor.js';
import { useT } from '../../i18n/index.js';

type EditorMode = 'visual' | 'form';

const MODE_STORAGE_KEY = 'cartella.cvEditorMode';

function readStoredMode(): EditorMode {
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) === 'form' ? 'form' : 'visual';
  } catch {
    return 'visual';
  }
}

export interface CvEditorWorkspaceProps {
  profileId: string;
  personalData: PersonalData;
  doc: CvDocument;
  onSectionsChange: (sections: CvSection[]) => void;
  /** Initial preview language, e.g. the application's language. */
  defaultLanguage?: Language;
  /** Layout/theme for the real PDF preview (an application's own choice);
   * omitted = backend defaults. */
  layout?: string;
  theme?: string;
}

/** Shared by the profile CV editor and the per-application CV editor: lets
 * the user switch between the visual editor and the classic form board, pick
 * the preview language, and render the current -- even unsaved -- state as
 * a real PDF. */
export default function CvEditorWorkspace({
  profileId,
  personalData,
  doc,
  onSectionsChange,
  defaultLanguage = 'de',
  layout,
  theme,
}: CvEditorWorkspaceProps) {
  const queryClient = useQueryClient();
  const { t } = useT();
  const [mode, setMode] = useState<EditorMode>(readStoredMode);
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [photoVersion, setPhotoVersion] = useState(() => Date.now());

  const { data: photoExists } = useQuery({
    queryKey: ['photo', profileId],
    queryFn: () => hasPhoto(profileId),
  });

  function changeMode(next: EditorMode) {
    setMode(next);
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // Remembering the mode is a convenience only.
    }
  }

  const previewMutation = useMutation({
    // The tab is opened synchronously in the click handler (popup blockers
    // only allow that), then pointed at the PDF once it's rendered.
    mutationFn: async (target: Window | null) => {
      const blob = await renderCvPreview(profileId, doc, { language, layout, theme });
      const url = URL.createObjectURL(blob);
      if (target && !target.closed) target.location.href = url;
      else window.open(url, '_blank');
      // The opened tab has loaded the PDF by then; free the blob.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    onError: (_err, target) => target?.close(),
  });

  return (
    <div>
      <div className="cv-workspace-toolbar">
        <div role="group" aria-label={t('workspace.view')} className="seg">
          <button type="button" aria-pressed={mode === 'visual'} onClick={() => changeMode('visual')}>
            {t('workspace.visual')}
          </button>
          <button type="button" aria-pressed={mode === 'form'} onClick={() => changeMode('form')}>
            {t('workspace.form')}
          </button>
        </div>
        <div role="group" aria-label={t('workspace.previewLanguage')} className="seg">
          <button type="button" aria-pressed={language === 'de'} onClick={() => setLanguage('de')}>
            DE
          </button>
          <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
            EN
          </button>
        </div>
        <button
          type="button"
          disabled={previewMutation.isPending}
          onClick={() => previewMutation.mutate(window.open('', '_blank'))}
        >
          {previewMutation.isPending ? t('common.pdfGenerating') : t('workspace.realPdfPreview')}
        </button>
        {previewMutation.isError && (
          <span style={{ color: 'var(--danger)' }}>
            {previewMutation.error instanceof Error ? previewMutation.error.message : t('common.previewFailed')}
          </span>
        )}
      </div>

      {mode === 'visual' ? (
        <CvVisualEditor
          profileId={profileId}
          sections={doc.sections}
          onSectionsChange={onSectionsChange}
          personalData={personalData}
          language={language}
          photoSrc={photoExists ? photoUrl(profileId, photoVersion) : null}
          onPhotoChanged={() => {
            setPhotoVersion(Date.now());
            void queryClient.invalidateQueries({ queryKey: ['photo', profileId] });
          }}
        />
      ) : (
        <CvSectionsBoard profileId={profileId} sections={doc.sections} onSectionsChange={onSectionsChange} />
      )}
    </div>
  );
}
