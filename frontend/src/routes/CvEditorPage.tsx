import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { CvDocument, CvSection } from '@cartella/shared';
import { getProfile, updateCv } from '../api/profiles.js';
import CvEditorWorkspace from '../components/cv-visual/CvEditorWorkspace.js';
import { createDefaultCvSections } from '../state/defaultCvSections.js';
import { sameContent } from '../state/sameContent.js';
import { useUnsavedChangesWarning } from '../state/useUnsavedChangesWarning.js';
import { useT } from '../i18n/index.js';

export default function CvEditorPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { t } = useT();

  const {
    data: profile,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getProfile(id as string),
    enabled: Boolean(id),
  });

  // Local editing state, decoupled from the query cache -- edits only ever
  // reach the backend via the explicit "Save" action below, never
  // per-keystroke.
  const [doc, setDoc] = useState<CvDocument | null>(null);
  const [initializedForId, setInitializedForId] = useState<string | null>(null);

  useEffect(() => {
    if (profile && initializedForId !== profile.id) {
      setDoc(
        profile.baseCv.sections.length > 0
          ? profile.baseCv
          : { sections: createDefaultCvSections() },
      );
      setInitializedForId(profile.id);
    }
  }, [profile, initializedForId]);

  // Compared against the last persisted CV (kept current by `onSuccess`
  // below), so an unsaved edit is flagged and guarded against navigation.
  const isDirty = Boolean(doc && profile && !sameContent(doc, profile.baseCv));
  useUnsavedChangesWarning(isDirty);

  const saveMutation = useMutation({
    mutationFn: (cv: CvDocument) => updateCv(id as string, cv),
    onSuccess: async (savedCv, sentCv) => {
      // Adopt what the server actually stored (its schema drops fields it
      // doesn't know), unless the CV was edited while saving -- otherwise a
      // dropped field would keep the editor "unsaved" forever.
      setDoc((current) => (current === sentCv ? savedCv : current));
      queryClient.setQueryData(['profile', id], (prev: typeof profile) =>
        prev ? { ...prev, baseCv: savedCv } : prev,
      );
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
    },
  });

  // B2/B3: `CvSectionsBoard` owns editing, adding, removing and
  // drag-and-drop reordering/column changes -- it always hands back the
  // complete, updated section array, which simply replaces `doc.sections`
  // here. Still purely local state; only "Save" below persists it.
  function handleSectionsChange(sections: CvSection[]) {
    setDoc((prev) => (prev ? { ...prev, sections } : prev));
  }

  if (!id) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noProfile')}</p>;
  }

  return (
    <section>
      <p>
        <Link to="/">&larr; {t('common.backToProfiles')}</Link>
      </p>
      <h2>{t('cvEditor.title')}{profile ? `: ${profile.displayName}` : ''}</h2>

      {isLoading && <p>{t('common.profileLoading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('common.profileLoadFailed')}
        </p>
      )}

      {/* No <form> wrapper: the visual editor's personal-data panel is a form
          of its own, and forms must not nest. */}
      {doc && profile && (
        <div>
          <CvEditorWorkspace
            profileId={id}
            personalData={profile.personalData}
            doc={doc}
            onSectionsChange={handleSectionsChange}
          />

          <div
            data-sticky-savebar
            className="save-bar"
          >
            <button type="button" className="btn-primary" onClick={() => saveMutation.mutate(doc)} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? t('common.saving') : t('common.save')}
            </button>
            {isDirty && <span className="save-state dirty"><span className="status-dot warn" />{t('common.unsavedChanges')}</span>}
            {!isDirty && saveMutation.isSuccess && <span className="save-state saved">{t('common.saved')}</span>}
            {saveMutation.isError && (
              <span style={{ color: 'var(--danger)' }}>
                {saveMutation.error instanceof Error
                  ? saveMutation.error.message
                  : t('common.cvSaveFailed')}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
