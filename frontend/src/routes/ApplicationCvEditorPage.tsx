import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Application, CvDocument, CvSection, Profile } from '@cartella/shared';
import {
  createCvOverride,
  deleteCvOverride,
  getApplication,
  getEffectiveCv,
  promoteCvOverrideToProfile,
  saveCvOverride,
  updateApplication,
} from '../api/applications.js';
import { getProfile, renderCvPreview } from '../api/profiles.js';
import ApplicationPageHeader from '../components/application/ApplicationPageHeader.js';
import { applicationBasePath } from '../components/application/applicationSteps.js';
import { IconArrowRight, IconEye, IconPen } from '../components/layout/icons.js';
import CvEditorWorkspace from '../components/cv-visual/CvEditorWorkspace.js';
import { sameContent } from '../state/sameContent.js';
import { useUnsavedChangesWarning } from '../state/useUnsavedChangesWarning.js';
import { useT } from '../i18n/index.js';

// C3: per-application CV override. Two distinct modes:
//  - No `cvOverride` yet: the *profile* CV is shown read-only (a plain
//    summary, not the editable form -- editing it here would silently never
//    be saved, since there is nothing to PUT to yet), with a single action
//    to start an override ("Tailor for this application").
//  - `cvOverride` exists: the full editor board from B1/B2/B3
//    (`CvSectionsBoard`, reused unmodified -- it only ever needs a
//    `CvSection[]` + `onSectionsChange`, it has no notion of "belongs to a
//    profile vs. an application") with explicit "Save", plus
//    "Reset to profile CV" and "Copy into master data". No
//    autosave, same as every other editor in this app.
export default function ApplicationCvEditorPage() {
  const { id, applicationId } = useParams<{ id: string; applicationId: string }>();
  const queryClient = useQueryClient();
  const { t } = useT();

  const applicationQueryKey = ['application', id, applicationId];
  const effectiveCvQueryKey = ['effective-cv', id, applicationId];

  const {
    data: application,
    isLoading: isApplicationLoading,
    isError: isApplicationError,
    error: applicationError,
  } = useQuery({
    queryKey: applicationQueryKey,
    queryFn: () => getApplication(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  const {
    data: effectiveCv,
    isLoading: isEffectiveCvLoading,
    isError: isEffectiveCvError,
    error: effectiveCvError,
  } = useQuery({
    queryKey: effectiveCvQueryKey,
    queryFn: () => getEffectiveCv(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  const { data: profile } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getProfile(id as string),
    enabled: Boolean(id),
  });

  const hasOverride = Boolean(application?.cvOverride);

  // Local editing state, decoupled from the query cache -- edits only ever
  // reach the backend via the explicit "Save" action below, never
  // per-keystroke. Re-initialized whenever the override is (re-)created
  // (`initializedForKey` changes), and cleared again once the override goes
  // away (reset/promote), so a later "Tailor for this application" starts
  // from a fresh copy instead of stale local edits.
  const [doc, setDoc] = useState<CvDocument | null>(null);
  const [initializedForKey, setInitializedForKey] = useState<string | null>(null);

  useEffect(() => {
    if (hasOverride && effectiveCv) {
      const key = `${applicationId}:override`;
      if (initializedForKey !== key) {
        setDoc(effectiveCv);
        setInitializedForKey(key);
      }
    } else if (!hasOverride && initializedForKey !== null) {
      setDoc(null);
      setInitializedForKey(null);
    }
  }, [hasOverride, effectiveCv, applicationId, initializedForKey]);

  const isDirty = Boolean(
    hasOverride && doc && application?.cvOverride && !sameContent(doc, application.cvOverride),
  );
  useUnsavedChangesWarning(isDirty);

  const createOverrideMutation = useMutation({
    mutationFn: () => createCvOverride(id as string, applicationId as string),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: applicationQueryKey }),
        queryClient.invalidateQueries({ queryKey: effectiveCvQueryKey }),
      ]);
    },
  });

  const saveMutation = useMutation({
    mutationFn: (cv: CvDocument) => saveCvOverride(id as string, applicationId as string, cv),
    onSuccess: (savedCv, sentCv) => {
      // Adopt what the server actually stored (its schema drops fields it
      // doesn't know), unless the CV was edited while saving -- otherwise a
      // dropped field would keep the editor "unsaved" forever.
      setDoc((current) => (current === sentCv ? savedCv : current));
      queryClient.setQueryData(effectiveCvQueryKey, savedCv);
      queryClient.setQueryData(applicationQueryKey, (prev: Application | undefined) =>
        prev ? { ...prev, cvOverride: savedCv } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => deleteCvOverride(id as string, applicationId as string),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: applicationQueryKey }),
        queryClient.invalidateQueries({ queryKey: effectiveCvQueryKey }),
      ]);
    },
  });

  // The backend promotes the *persisted* override, so unsaved edits are
  // saved first -- otherwise "Copy into master data" right after editing
  // silently promoted the previous state and dropped the edits.
  const promoteMutation = useMutation({
    mutationFn: async (current: CvDocument) => {
      const promoted = isDirty ? await saveCvOverride(id as string, applicationId as string, current) : current;
      const updatedApplication = await promoteCvOverrideToProfile(id as string, applicationId as string);
      return { updatedApplication, promoted };
    },
    onSuccess: async ({ updatedApplication, promoted }) => {
      queryClient.setQueryData(applicationQueryKey, updatedApplication);
      queryClient.setQueryData(['profile', id], (prev: Profile | undefined) =>
        prev ? { ...prev, baseCv: promoted } : prev,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['applications', id] }),
        queryClient.invalidateQueries({ queryKey: effectiveCvQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['profile', id] }),
      ]);
    },
  });

  const navigate = useNavigate();

  // "Next: Documents & export" -- marks the CV step as done (the user has
  // looked at the CV for this application), saving pending edits first.
  const nextStepMutation = useMutation({
    mutationFn: async () => {
      if (isDirty && doc) await saveMutation.mutateAsync(doc);
      if (!application?.cvReviewedAt) {
        const updated = await updateApplication(id as string, applicationId as string, { cvReviewed: true });
        queryClient.setQueryData(applicationQueryKey, updated);
        void queryClient.invalidateQueries({ queryKey: ['applications', id] });
      }
    },
    onSuccess: () => navigate(`${applicationBasePath(id as string, applicationId as string)}/documents`),
  });

  // Real PDF of the CV this application uses (read-only mode, no override).
  const profilePreviewMutation = useMutation({
    mutationFn: async (target: Window | null) => {
      if (!effectiveCv || !application) return;
      const blob = await renderCvPreview(id as string, effectiveCv, {
        language: application.language,
        layout: application.layout,
        theme: application.theme,
      });
      const url = URL.createObjectURL(blob);
      if (target && !target.closed) target.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    onError: (_err, target) => target?.close(),
  });

  const nextButton = (
    <button
      type="button"
      className="btn-primary"
      onClick={() => nextStepMutation.mutate()}
      disabled={nextStepMutation.isPending || saveMutation.isPending}
    >
      {t('steps.nextTo', { step: t('steps.export') })}
      <IconArrowRight />
    </button>
  );

  // B2/B3: `CvSectionsBoard` owns editing, adding, removing and
  // drag-and-drop reordering/column changes -- it always hands back the
  // complete, updated section array, which simply replaces `doc.sections`
  // here. Still purely local state; only "Save" below persists it.
  function handleSectionsChange(sections: CvSection[]) {
    setDoc((prev) => (prev ? { ...prev, sections } : prev));
  }

  if (!id || !applicationId) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noApplication')}</p>;
  }

  const isLoading = isApplicationLoading || isEffectiveCvLoading;
  const isError = isApplicationError || isEffectiveCvError;
  const loadError = applicationError ?? effectiveCvError;

  return (
    <section>
      <ApplicationPageHeader profileId={id} application={application} current="cv" />

      {isLoading && <p>{t('common.loading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {loadError instanceof Error ? loadError.message : t('appCv.loadFailed')}
        </p>
      )}

      {/* Outside the override block: promoting removes the override, which
          unmounts that block -- a message inside it would never be seen. */}
      {promoteMutation.isSuccess && !hasOverride && (
        <p style={{ color: 'var(--success)', fontWeight: 'bold' }}>
          {t('appCv.promoted.before')}{' '}
          <Link to={`/profiles/${id}/cv`}>{t('appCv.promoted.link')}</Link> {t('appCv.promoted.after')}
        </p>
      )}

      {!hasOverride && effectiveCv && (
        <div className="form-card" style={{ maxWidth: '48rem' }}>
          <h3 style={{ marginTop: 0 }}>{t('appCv.profileCvHeading')}</h3>
          <p className="muted">{t('appCv.profileCvHint')}</p>
          <div className="application-meta" style={{ marginBottom: 18 }}>
            {effectiveCv.sections
              .filter((section) => section.enabled !== false)
              .map((section) => (
                <span key={section.id} className="meta-chip">
                  {section.titleDe || section.titleEn}
                </span>
              ))}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => profilePreviewMutation.mutate(window.open('', '_blank'))}
              disabled={profilePreviewMutation.isPending}
            >
              <IconEye />
              {profilePreviewMutation.isPending ? t('common.pdfGenerating') : t('workspace.realPdfPreview')}
            </button>
            <button
              type="button"
              onClick={() => createOverrideMutation.mutate()}
              disabled={createOverrideMutation.isPending}
            >
              <IconPen />
              {createOverrideMutation.isPending ? t('appCv.creating') : t('appCv.tailor')}
            </button>
          </div>
          {profilePreviewMutation.isError && (
            <p style={{ color: 'var(--danger)' }}>
              {profilePreviewMutation.error instanceof Error
                ? profilePreviewMutation.error.message
                : t('common.previewFailed')}
            </p>
          )}
          {createOverrideMutation.isError && (
            <p style={{ color: 'var(--danger)' }}>
              {createOverrideMutation.error instanceof Error
                ? createOverrideMutation.error.message
                : t('appCv.tailorFailed')}
            </p>
          )}
          <div className="form-actions" style={{ marginTop: 20 }}>
            {nextStepMutation.isError && (
              <span style={{ color: 'var(--danger)' }}>
                {nextStepMutation.error instanceof Error ? nextStepMutation.error.message : t('applicationDetail.saveFailed')}
              </span>
            )}
            {nextButton}
          </div>
        </div>
      )}

      {/* No <form> wrapper: the visual editor's personal-data panel is a form
          of its own, and forms must not nest. */}
      {hasOverride && doc && application && profile && (
        <div>
          <CvEditorWorkspace
            profileId={id}
            personalData={profile.personalData}
            doc={doc}
            onSectionsChange={handleSectionsChange}
            defaultLanguage={application.language}
            layout={application.layout}
            theme={application.theme}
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

            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(t('appCv.confirmReset'))
                ) {
                  resetMutation.mutate();
                }
              }}
              disabled={resetMutation.isPending}
            >
              {resetMutation.isPending ? t('appCv.resetting') : t('appCv.reset')}
            </button>

            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(isDirty ? t('appCv.confirmPromoteDirty') : t('appCv.confirmPromote'))
                ) {
                  promoteMutation.mutate(doc);
                }
              }}
              disabled={promoteMutation.isPending || saveMutation.isPending}
            >
              {promoteMutation.isPending ? t('appCv.promoting') : t('appCv.promote')}
            </button>
            {nextButton}
          </div>

          {resetMutation.isError && (
            <p style={{ color: 'var(--danger)' }}>
              {resetMutation.error instanceof Error
                ? resetMutation.error.message
                : t('appCv.resetFailed')}
            </p>
          )}
          {promoteMutation.isError && (
            <p style={{ color: 'var(--danger)' }}>
              {promoteMutation.error instanceof Error
                ? promoteMutation.error.message
                : t('appCv.promoteFailed')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
