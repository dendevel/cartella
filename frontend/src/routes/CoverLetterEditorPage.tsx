import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { sameContent } from '../state/sameContent.js';
import { useUnsavedChangesWarning } from '../state/useUnsavedChangesWarning.js';
import type { Application, CoverLetter } from '@cartella/shared';
import {
  deleteCoverLetter,
  getApplication,
  renderCoverLetterPreview,
  saveCoverLetter,
  updateApplication,
} from '../api/applications.js';
import { getProfile } from '../api/profiles.js';
import { useT } from '../i18n/index.js';
import ApplicationPageHeader from '../components/application/ApplicationPageHeader.js';
import { applicationBasePath } from '../components/application/applicationSteps.js';
import CoverLetterPreview from '../components/cover-letter/CoverLetterPreview.js';
import type { LetterPart } from '../components/cover-letter/CoverLetterPreview.js';
import { IconArrowRight, IconEye } from '../components/layout/icons.js';

type EditorMode = 'visual' | 'form';
const MODE_STORAGE_KEY = 'cartella.coverLetterEditorMode';

function readStoredMode(): EditorMode {
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) === 'form' ? 'form' : 'visual';
  } catch {
    return 'visual';
  }
}

// CoverLetterEditor (C2): a cover letter is entirely optional -- an
// Application without one is fully functional. Like the CV editor it has a
// visual mode (the letter rendered roughly like the PDF; clicking a part
// opens its fields in the side panel, every keystroke shows up live) and a
// form mode (all fields, with the live preview beside them). Edits stay a
// local draft until the explicit "Save", same as CvEditorPage. `paragraphs: string[]` round-trips
// through a single multi-line textarea, one paragraph per line.

interface CoverLetterFormState {
  recipientCompany: string;
  recipientDepartment: string;
  recipientStreet: string;
  recipientPostalCode: string;
  recipientCity: string;
  recipientCountry: string;
  subject: string;
  salutation: string;
  paragraphsText: string;
  closing: string;
  enclosuresLine: string;
  ps: string;
}

function paragraphsToText(paragraphs: string[]): string {
  return paragraphs.join('\n');
}

function textToParagraphs(text: string): string[] {
  // ''.split('\n') is ['']; an empty textarea must round-trip to no
  // paragraphs, not one empty paragraph -- same pitfall as bullet lists in
  // ExperienceSectionEditor.
  return text === '' ? [] : text.split('\n');
}

function emptyFormState(): CoverLetterFormState {
  return {
    recipientCompany: '',
    recipientDepartment: '',
    recipientStreet: '',
    recipientPostalCode: '',
    recipientCity: '',
    recipientCountry: '',
    subject: '',
    salutation: '',
    paragraphsText: '',
    closing: '',
    enclosuresLine: '',
    ps: '',
  };
}

/** Starting point for a not-yet-created cover letter: recipient/subject from
 * the application, plus a conventional salutation/closing in the
 * application's language -- so a first draft can be saved right away
 * instead of being blocked by the required-field check. */
function initialFormState(application: Application): CoverLetterFormState {
  const isGerman = application.language === 'de';
  return {
    ...emptyFormState(),
    recipientCompany: application.employer,
    subject: application.position,
    salutation: isGerman ? 'Sehr geehrte Damen und Herren,' : 'Dear Sir or Madam,',
    closing: isGerman ? 'Mit freundlichen Grüßen' : 'Kind regards',
  };
}

function formStateFromCoverLetter(coverLetter: CoverLetter): CoverLetterFormState {
  return {
    recipientCompany: coverLetter.recipientCompany,
    recipientDepartment: coverLetter.recipientDepartment ?? '',
    recipientStreet: coverLetter.recipientStreet ?? '',
    recipientPostalCode: coverLetter.recipientPostalCode ?? '',
    recipientCity: coverLetter.recipientCity ?? '',
    recipientCountry: coverLetter.recipientCountry ?? '',
    subject: coverLetter.subject,
    salutation: coverLetter.salutation,
    paragraphsText: paragraphsToText(coverLetter.paragraphs),
    closing: coverLetter.closing,
    enclosuresLine: coverLetter.enclosuresLine ?? '',
    ps: coverLetter.ps ?? '',
  };
}

function formStateToCoverLetter(form: CoverLetterFormState): CoverLetter {
  return {
    recipientCompany: form.recipientCompany.trim(),
    recipientDepartment: form.recipientDepartment.trim() || undefined,
    recipientStreet: form.recipientStreet.trim() || undefined,
    recipientPostalCode: form.recipientPostalCode.trim() || undefined,
    recipientCity: form.recipientCity.trim() || undefined,
    recipientCountry: form.recipientCountry.trim() || undefined,
    subject: form.subject.trim(),
    salutation: form.salutation.trim(),
    paragraphs: textToParagraphs(form.paragraphsText),
    closing: form.closing.trim(),
    enclosuresLine: form.enclosuresLine.trim() || undefined,
    ps: form.ps.trim() || undefined,
  };
}

function isComplete(form: CoverLetterFormState): boolean {
  return Boolean(form.recipientCompany.trim() && form.subject.trim() && form.salutation.trim() && form.closing.trim());
}

export default function CoverLetterEditorPage() {
  const { id, applicationId } = useParams<{ id: string; applicationId: string }>();
  const queryClient = useQueryClient();
  const { t } = useT();

  const {
    data: application,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['application', id, applicationId],
    queryFn: () => getApplication(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  // Local editing state, decoupled from the query cache -- edits only ever
  // reach the backend via the explicit "Save" action below, never
  // per-keystroke.
  const [form, setForm] = useState<CoverLetterFormState | null>(null);
  const [initializedForId, setInitializedForId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  // Baseline to compare against: the last persisted state, or the untouched
  // prefill for a not-yet-saved letter -- so the user is only warned about
  // edits that would actually be lost on leaving the page.
  const [savedForm, setSavedForm] = useState<CoverLetterFormState | null>(null);
  const isDirty = form !== null && !sameContent(form, savedForm);
  useUnsavedChangesWarning(isDirty);

  useEffect(() => {
    if (application && initializedForId !== application.id) {
      // A cover letter that already exists is shown as-is; only a
      // not-yet-created one is prefilled from the application's
      // employer/position, and only at this initial load -- typing into the
      // form must never be overwritten by application data again.
      const initial = application.coverLetter
        ? formStateFromCoverLetter(application.coverLetter)
        : initialFormState(application);
      setForm(initial);
      setSavedForm(initial);
      setInitializedForId(application.id);
    }
  }, [application, initializedForId]);

  const saveMutation = useMutation({
    mutationFn: (coverLetter: CoverLetter) => saveCoverLetter(id as string, applicationId as string, coverLetter),
    onSuccess: (savedCoverLetter) => {
      queryClient.setQueryData(['application', id, applicationId], (prev: typeof application) =>
        prev ? { ...prev, coverLetter: savedCoverLetter } : prev,
      );
      const saved = formStateFromCoverLetter(savedCoverLetter);
      setForm(saved);
      setSavedForm(saved);
      void queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => deleteCoverLetter(id as string, applicationId as string),
    onSuccess: () => {
      queryClient.setQueryData(['application', id, applicationId], (prev: typeof application) =>
        prev ? { ...prev, coverLetter: undefined } : prev,
      );
      const reset = application ? initialFormState(application) : emptyFormState();
      setForm(reset);
      setSavedForm(reset);
      void queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (!form) return;

    if (!isComplete(form)) {
      setValidationError(t('coverLetter.required'));
      return;
    }

    saveMutation.mutate(formStateToCoverLetter(form));
  }

  function updateField<K extends keyof CoverLetterFormState>(field: K, value: CoverLetterFormState[K]) {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  const navigate = useNavigate();
  const [mode, setMode] = useState<EditorMode>(readStoredMode);
  const [selectedPart, setSelectedPart] = useState<LetterPart>('body');

  function changeMode(next: EditorMode) {
    setMode(next);
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // Remembering the mode is a convenience only.
    }
  }

  const { data: profile } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getProfile(id as string),
    enabled: Boolean(id),
  });

  const previewMutation = useMutation({
    // The tab is opened synchronously in the click handler (popup blockers
    // only allow that), then pointed at the PDF once it's rendered.
    mutationFn: async ({ target, letter }: { target: Window | null; letter: CoverLetter }) => {
      const blob = await renderCoverLetterPreview(id as string, applicationId as string, letter);
      const url = URL.createObjectURL(blob);
      if (target && !target.closed) target.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    onError: (_err, { target }) => target?.close(),
  });

  /** "Next: CV" -- saves pending edits first, so moving on never asks
   * whether to throw them away. */
  async function goToNextStep() {
    if (!form || !id || !applicationId) return;
    if (isDirty) {
      if (!isComplete(form)) {
        setValidationError(t('coverLetter.required'));
        return;
      }
      try {
        await saveMutation.mutateAsync(formStateToCoverLetter(form));
      } catch {
        return; // the error is shown in the save bar
      }
    }
    navigate(`${applicationBasePath(id, applicationId)}/cv`);
  }

  // The cover letter is optional: without a saved one the user can move on
  // to the CV right away. That marks the step as skipped (done), so the
  // overview highlights the CV next. Unsaved edits are thrown away, after
  // asking.
  const skipMutation = useMutation({
    mutationFn: () => updateApplication(id as string, applicationId as string, { coverLetterSkipped: true }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['application', id, applicationId], saved);
      void queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  async function skipCoverLetter() {
    if (!id || !applicationId) return;
    if (isDirty && !window.confirm(t('unsaved.confirmLeave'))) return;
    if (!application?.coverLetterSkippedAt) {
      try {
        await skipMutation.mutateAsync();
      } catch {
        return; // the error is shown in the save bar
      }
    }
    navigate(`${applicationBasePath(id, applicationId)}/cv`);
  }

  if (!id || !applicationId) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noApplication')}</p>;
  }

  const letter = form ? formStateToCoverLetter(form) : null;
  // Preview while typing: keep empty lines out but don't trim what the user
  // is still typing.
  const previewLetter = form && letter ? { ...letter, paragraphs: textToParagraphs(form.paragraphsText) } : null;
  const personalData = profile?.personalData ?? { firstName: '', lastName: '' };
  const language = application?.language ?? 'de';

  const field = (name: keyof CoverLetterFormState, label: string, opts: { required?: boolean; wide?: boolean } = {}) =>
    form && (
      <div className={`field${opts.wide ? ' wide' : ''}`} key={name}>
        <label htmlFor={name}>
          {label}
          {opts.required ? ' *' : ''}
        </label>
        <input id={name} type="text" value={form[name]} onChange={(e) => updateField(name, e.target.value)} />
      </div>
    );

  const recipientFields = (
    <div className="field-grid">
      {field('recipientCompany', t('coverLetter.company'), { required: true, wide: true })}
      {field('recipientDepartment', t('coverLetter.department'), { wide: true })}
      {field('recipientStreet', t('coverLetter.street'), { wide: true })}
      {field('recipientPostalCode', t('personal.postalCode'))}
      {field('recipientCity', t('personal.city'))}
      {field('recipientCountry', t('personal.country'), { wide: true })}
    </div>
  );
  const paragraphsField = form && (
    <div className="field">
      <label htmlFor="paragraphs">{t('coverLetter.paragraphs')}</label>
      <textarea
        id="paragraphs"
        rows={mode === 'visual' ? 12 : 9}
        value={form.paragraphsText}
        onChange={(e) => updateField('paragraphsText', e.target.value)}
      />
    </div>
  );
  const bodyFields = (
    <>
      {field('salutation', t('coverLetter.salutation'), { required: true })}
      {paragraphsField}
      {field('closing', t('coverLetter.closing'), { required: true })}
    </>
  );
  const enclosureFields = (
    <>
      {field('enclosuresLine', t('coverLetter.enclosures'))}
      {field('ps', t('coverLetter.ps'))}
    </>
  );

  const partLabels: Record<LetterPart, string> = {
    sender: t('letter.part.sender'),
    recipient: t('coverLetter.recipient'),
    subject: t('coverLetter.subject'),
    body: t('letter.part.body'),
    enclosures: t('letter.part.enclosures'),
  };

  function panelContent(part: LetterPart) {
    switch (part) {
      case 'sender':
        return (
          <p className="muted" style={{ margin: 0 }}>
            {t('letter.senderHint')} <Link to={`/profiles/${id}/cv`}>{t('letter.senderLink')}</Link>
          </p>
        );
      case 'recipient':
        return recipientFields;
      case 'subject':
        return field('subject', t('coverLetter.subject'), { required: true });
      case 'body':
        return bodyFields;
      case 'enclosures':
        return enclosureFields;
    }
  }

  const preview = previewLetter && (
    <div className="cv-canvas">
      <CoverLetterPreview
        coverLetter={previewLetter}
        personalData={personalData}
        language={language}
        {...(mode === 'visual'
          ? {
              onSelect: setSelectedPart,
              selected: selectedPart,
              partLabels,
              emptyHints: {
                recipient: t('letter.empty.recipient'),
                subject: t('letter.empty.subject'),
                enclosures: t('letter.empty.enclosures'),
              },
            }
          : {})}
      />
    </div>
  );

  return (
    <section>
      <ApplicationPageHeader
        profileId={id}
        application={application}
        current="coverLetter"
        tools={
          form && (
            <>
              <div role="group" aria-label={t('workspace.view')} className="seg">
                <button type="button" aria-pressed={mode === 'visual'} onClick={() => changeMode('visual')}>
                  {t('workspace.visual')}
                </button>
                <button type="button" aria-pressed={mode === 'form'} onClick={() => changeMode('form')}>
                  {t('workspace.form')}
                </button>
              </div>
              <button
                type="button"
                disabled={previewMutation.isPending || !letter}
                onClick={() => letter && previewMutation.mutate({ target: window.open('', '_blank'), letter })}
              >
                <IconEye />
                {previewMutation.isPending ? t('common.pdfGenerating') : t('workspace.realPdfPreview')}
              </button>
            </>
          )
        }
      />
      <p className="muted" style={{ marginTop: -8 }}>{t('coverLetter.optionalHint')}</p>
      {previewMutation.isError && (
        <p style={{ color: 'var(--danger)' }}>
          {previewMutation.error instanceof Error ? previewMutation.error.message : t('common.previewFailed')}
        </p>
      )}

      {isLoading && <p>{t('common.applicationLoading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('common.applicationLoadFailed')}
        </p>
      )}

      {form && (
        <form onSubmit={handleSubmit}>
          {mode === 'visual' ? (
            <div className="letter-workspace">
              {preview}
              <div className="cv-panel letter-panel" data-testid="letter-panel">
                <div className="cv-panel-header">
                  <div>
                    <div className="eyebrow">{t('common.coverLetter')}</div>
                    <h3>{partLabels[selectedPart]}</h3>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{panelContent(selectedPart)}</div>
                <p className="muted" style={{ fontSize: '0.85em', margin: '16px 0 0' }}>
                  {t('letter.clickHint')}
                </p>
              </div>
            </div>
          ) : (
            <div className="letter-workspace form-mode">
              <div className="form-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <fieldset style={{ margin: 0 }}>
                  <legend>{t('coverLetter.recipient')}</legend>
                  {recipientFields}
                </fieldset>
                {field('subject', t('coverLetter.subject'), { required: true })}
                {bodyFields}
                <div className="field-grid">{enclosureFields}</div>
              </div>
              <div className="letter-panel">{preview}</div>
            </div>
          )}

          {(validationError || saveMutation.isError || removeMutation.isError || skipMutation.isError) && (
            <p style={{ color: 'var(--danger)' }}>
              {validationError ??
                (skipMutation.isError ? t('steps.coverLetter.skipFailed') : null) ??
                (saveMutation.isError
                  ? saveMutation.error instanceof Error
                    ? saveMutation.error.message
                    : t('coverLetter.saveFailed')
                  : removeMutation.error instanceof Error
                    ? removeMutation.error.message
                    : t('coverLetter.removeFailed'))}
            </p>
          )}

          <div data-sticky-savebar className="save-bar">
            {isDirty && (
              <span className="save-state dirty">
                <span className="status-dot warn" />
                {t('common.unsavedChanges')}
              </span>
            )}
            {!isDirty && saveMutation.isSuccess && <span className="save-state saved">{t('common.saved')}</span>}
            {application?.coverLetter && (
              <button
                type="button"
                className="btn-danger"
                onClick={() => removeMutation.mutate()}
                disabled={removeMutation.isPending}
              >
                {removeMutation.isPending ? t('common.removing') : t('coverLetter.remove')}
              </button>
            )}
            {!application?.coverLetter && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => void skipCoverLetter()}
                disabled={skipMutation.isPending || saveMutation.isPending}
              >
                {t('steps.coverLetter.skip')}
              </button>
            )}
            <button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? t('common.saving') : t('common.save')}
            </button>
            <button type="button" className="btn-primary" onClick={() => void goToNextStep()} disabled={saveMutation.isPending}>
              {t('steps.nextTo', { step: t('steps.cv') })}
              <IconArrowRight />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
