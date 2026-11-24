import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Application, Language } from '@cartella/shared';
import { deleteApplication, getApplication, updateApplication } from '../api/applications.js';
import LayoutPicker from '../components/theme/LayoutPicker.js';
import type { LayoutThemeSelection } from '../components/theme/LayoutPicker.js';
import { useUnsavedChangesWarning } from '../state/useUnsavedChangesWarning.js';
import { t as translate, uiLocale, useT } from '../i18n/index.js';
import type { MessageKey } from '../i18n/index.js';
import { applicationSteps, nextOpenStep } from '../components/application/applicationSteps.js';
import type { ApplicationStep, StepKey } from '../components/application/applicationSteps.js';
import {
  IconArrowRight,
  IconCheck,
  IconDownload,
  IconFile,
  IconInfo,
  IconMail,
  IconPen,
  IconStack,
} from '../components/layout/icons.js';

interface DetailsDraft {
  employer: string;
  position: string;
  language: Language;
  layoutTheme: LayoutThemeSelection;
}

function toDraft(application: Application): DetailsDraft {
  return {
    employer: application.employer,
    position: application.position,
    language: application.language,
    layoutTheme: { layout: application.layout, theme: application.theme },
  };
}

function isSameDraft(a: DetailsDraft, b: DetailsDraft): boolean {
  return (
    a.employer === b.employer &&
    a.position === b.position &&
    a.language === b.language &&
    a.layoutTheme.layout === b.layoutTheme.layout &&
    a.layoutTheme.theme === b.layoutTheme.theme
  );
}

const STEP_ICONS: Record<StepKey, () => JSX.Element> = {
  details: IconInfo,
  coverLetter: IconMail,
  cv: IconFile,
  export: IconStack,
};

function stepDescription(step: ApplicationStep, application: Application): { text: string; state: string } {
  const t = (key: MessageKey, params?: Record<string, string | number>) => translate(key, params);
  switch (step.key) {
    case 'details':
      return { text: t('steps.details.text'), state: t('steps.state.done') };
    case 'coverLetter':
      return application.coverLetter
        ? {
            text: t('steps.coverLetter.summary', {
              subject: application.coverLetter.subject,
              count: application.coverLetter.paragraphs.filter((p) => p.trim()).length,
            }),
            state: t('steps.state.present'),
          }
        : {
            text: t('steps.coverLetter.text'),
            state: application.coverLetterSkippedAt ? t('steps.state.skipped') : t('steps.state.optional'),
          };
    case 'cv':
      return {
        text: application.cvOverride ? t('steps.cv.tailoredText') : t('steps.cv.text'),
        state: application.cvOverride ? t('applicationDetail.cvTailored') : t('applicationDetail.cvFromProfile'),
      };
    case 'export': {
      const bundles = application.bundles.length;
      return {
        text: t('steps.export.text'),
        state: application.exportedAt
          ? t('steps.export.exportedOn', { date: new Date(application.exportedAt).toLocaleDateString(uiLocale()) })
          : bundles > 0
            ? t('steps.export.bundles', { count: bundles })
            : t('steps.export.notYet'),
      };
    }
  }
}

function stepAction(step: ApplicationStep, application: Application): { label: MessageKey; icon: () => JSX.Element } {
  switch (step.key) {
    case 'details':
      return { label: 'steps.details.action', icon: IconPen };
    case 'coverLetter':
      return application.coverLetter
        ? { label: 'applicationDetail.editCoverLetter', icon: IconPen }
        : { label: 'applicationDetail.writeCoverLetter', icon: IconPen };
    case 'cv':
      return { label: 'steps.cv.action', icon: IconFile };
    case 'export':
      return { label: 'steps.export.action', icon: IconDownload };
  }
}

// Hub for one existing application: the four steps (details, cover letter,
// CV, documents & export) as tiles with their state and the next open step
// highlighted, plus the details form. Every sub-page shows the same steps as
// a step bar, so the user can always see where they are.
export default function ApplicationDetailPage() {
  const { id, applicationId } = useParams<{ id: string; applicationId: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { t } = useT();
  const applicationQueryKey = ['application', id, applicationId];

  const {
    data: application,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: applicationQueryKey,
    queryFn: () => getApplication(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  // Local draft, initialized once per application -- a background refetch
  // (e.g. on window focus) must never overwrite what the user is typing.
  const [draft, setDraft] = useState<DetailsDraft | null>(null);
  const [initializedForId, setInitializedForId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (application && initializedForId !== application.id) {
      setDraft(toDraft(application));
      setInitializedForId(application.id);
    }
  }, [application, initializedForId]);

  const isDirty = Boolean(application && draft && !isSameDraft(toDraft(application), draft));
  useUnsavedChangesWarning(isDirty);

  const saveMutation = useMutation({
    mutationFn: (next: DetailsDraft) =>
      updateApplication(id as string, applicationId as string, {
        employer: next.employer.trim(),
        position: next.position.trim(),
        language: next.language,
        layout: next.layoutTheme.layout || undefined,
        theme: next.layoutTheme.theme || undefined,
      }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(applicationQueryKey, saved);
      setDraft(toDraft(saved));
      await queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  // Skipping the optional cover letter marks the step done, so the CV
  // becomes the next step. Writing one later is still possible.
  const skipCoverLetterMutation = useMutation({
    mutationFn: () => updateApplication(id as string, applicationId as string, { coverLetterSkipped: true }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(applicationQueryKey, saved);
      await queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteApplication(id as string, applicationId as string),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: applicationQueryKey });
      await queryClient.invalidateQueries({ queryKey: ['applications', id] });
      navigate(`/profiles/${id}/applications`);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setValidationError(null);
    if (!draft.employer.trim() || !draft.position.trim()) {
      setValidationError(t('newApplication.required'));
      return;
    }
    saveMutation.mutate(draft);
  }

  function handleDelete() {
    if (window.confirm(t('applicationDetail.confirmDelete'))) {
      deleteMutation.mutate();
    }
  }

  if (!id || !applicationId) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noApplication')}</p>;
  }

  const base = `/profiles/${id}/applications/${applicationId}`;
  const steps = application ? applicationSteps(application) : [];
  const next = nextOpenStep(steps);
  const doneCount = steps.filter((step) => step.done).length;

  function scrollToDetails() {
    document.getElementById('application-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('employer')?.focus({ preventScroll: true });
  }

  return (
    <section>
      <p>
        <Link to={`/profiles/${id}/applications`}>&larr; {t('applicationDetail.allApplications')}</Link>
      </p>
      <div className="application-hero">
        <h2>
          {application
            ? t('applicationDetail.heading', { position: application.position, employer: application.employer })
            : t('applicationDetail.fallback')}
        </h2>
        {application && (
          <>
            <div className="application-meta">
              <span className="meta-chip">{application.language === 'en' ? t('common.english') : t('common.german')}</span>
              <span className="meta-chip">
                {t('applications.created', { date: new Date(application.createdAt).toLocaleDateString(uiLocale()) })}
              </span>
            </div>
            <div className="step-progress">
              <span
                className="step-progress-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={doneCount}
                aria-label={t('steps.progress', { done: doneCount, total: steps.length })}
              >
                <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </span>
              {t('steps.progress', { done: doneCount, total: steps.length })}
            </div>
          </>
        )}
      </div>

      {isLoading && <p>{t('common.applicationLoading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('common.applicationLoadFailed')}
        </p>
      )}

      {application && (
        <ol className="step-tiles" aria-label={t('steps.navLabel')}>
          {steps.map((step, index) => {
            const isNext = next?.key === step.key;
            const Icon = STEP_ICONS[step.key];
            const { text, state } = stepDescription(step, application);
            const action = stepAction(step, application);
            const ActionIcon = isNext ? IconArrowRight : action.icon;
            const actionClass = `btn-link${isNext ? ' primary' : ''}`;
            const actionContent = (
              <>
                {!isNext && <ActionIcon />}
                {t(action.label)}
                {isNext && <ActionIcon />}
              </>
            );
            return (
              <li
                key={step.key}
                className={`step-tile${step.done ? ' done' : ''}${isNext ? ' next' : ''}`}
                data-testid={`step-tile-${step.key}`}
              >
                <div className="step-tile-top">
                  <span className="step-num" aria-hidden="true">
                    {step.done ? <IconCheck /> : index + 1}
                  </span>
                  <span className="step-tile-icon" aria-hidden="true">
                    <Icon />
                  </span>
                </div>
                <div className="step-kicker">
                  {t('steps.kicker', { n: index + 1 })}
                  {isNext && ` · ${t('steps.next')}`}
                </div>
                <h3>{t(step.label)}</h3>
                <p>{text}</p>
                <span className={`step-state${step.done ? ' ok' : isNext ? ' next' : ''}`}>
                  {step.done && <IconCheck />}
                  {state}
                </span>
                <div className="step-tile-actions">
                  {step.key === 'details' ? (
                    <button type="button" className={actionClass} onClick={scrollToDetails}>
                      {actionContent}
                    </button>
                  ) : (
                    <Link to={`${base}${step.path}`} className={actionClass}>
                      {actionContent}
                    </Link>
                  )}
                  {step.key === 'coverLetter' && !step.done && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => skipCoverLetterMutation.mutate()}
                      disabled={skipCoverLetterMutation.isPending}
                      title={t('steps.coverLetter.skip')}
                    >
                      {t('steps.coverLetter.skipShort')}
                    </button>
                  )}
                </div>
                {step.key === 'coverLetter' && skipCoverLetterMutation.isError && (
                  <p role="alert" style={{ color: 'var(--danger)' }}>
                    {t('steps.coverLetter.skipFailed')}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {draft && (
        <form id="application-details" onSubmit={handleSubmit} className="form-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h3 style={{ margin: 0 }}>{t('applicationDetail.details')}</h3>
          <div className="field-grid">
            <div className="field">
              <label htmlFor="employer">{t('experience.employer')} *</label>
              <input
                id="employer"
                type="text"
                value={draft.employer}
                onChange={(e) => setDraft({ ...draft, employer: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="position">{t('experience.position')} *</label>
              <input
                id="position"
                type="text"
                value={draft.position}
                onChange={(e) => setDraft({ ...draft, position: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid">
            <fieldset>
              <legend>{t('newApplication.language')}</legend>
              <div className="radio-row">
                <label>
                  <input
                    type="radio"
                    name="language"
                    value="de"
                    checked={draft.language === 'de'}
                    onChange={() => setDraft({ ...draft, language: 'de' })}
                  />{' '}
                  {t('common.german')}
                </label>
                <label>
                  <input
                    type="radio"
                    name="language"
                    value="en"
                    checked={draft.language === 'en'}
                    onChange={() => setDraft({ ...draft, language: 'en' })}
                  />{' '}
                  {t('common.english')}
                </label>
              </div>
            </fieldset>

            <LayoutPicker
              value={draft.layoutTheme}
              onChange={(layoutTheme) => setDraft((prev) => (prev ? { ...prev, layoutTheme } : prev))}
            />
          </div>

          {(validationError || saveMutation.isError) && (
            <p style={{ color: 'var(--danger)' }}>
              {validationError ??
                (saveMutation.error instanceof Error
                  ? saveMutation.error.message
                  : t('applicationDetail.saveFailed'))}
            </p>
          )}

          <div className="form-actions">
            <button type="button" className="btn-danger" onClick={handleDelete} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? t('common.deleting') : t('applicationDetail.delete')}
            </button>
            <span className="grow" />
            {isDirty && <span className="save-state dirty">{t('common.unsavedChanges')}</span>}
            {!isDirty && saveMutation.isSuccess && <span className="save-state saved">{t('common.saved')}</span>}
            <button type="submit" disabled={saveMutation.isPending || !isDirty}>
              {saveMutation.isPending ? t('common.saving') : t('common.save')}
            </button>
          </div>
          {deleteMutation.isError && (
            <p style={{ color: 'var(--danger)' }}>
              {deleteMutation.error instanceof Error ? deleteMutation.error.message : t('common.deleteFailed')}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
