import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Language } from '@cartella/shared';
import { createApplication } from '../api/applications.js';
import LayoutPicker from '../components/theme/LayoutPicker.js';
import type { LayoutThemeSelection } from '../components/theme/LayoutPicker.js';
import { useT } from '../i18n/index.js';

// NewApplicationWizard (C1): asks for employer/position/language and creates
// the Application. E1 adds an optional layout/theme override, driven by
// `LayoutPicker` (itself backed by `GET /api/layouts`, no hardcoded options
// here) -- leaving it untouched still lets the backend fall back to its own
// defaults. On success it navigates straight to the new application's
// detail page, the hub for its cover letter, CV and export.
export default function NewApplicationPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useT();
  const [employer, setEmployer] = useState('');
  const [position, setPosition] = useState('');
  const [language, setLanguage] = useState<Language>('de');
  // Empty until `LayoutPicker` loads `GET /api/layouts` and reports its
  // (initially auto-selected) default -- see the "0 selectable options
  // means no theme id yet" case in `LayoutPicker`'s effect.
  const [layoutTheme, setLayoutTheme] = useState<LayoutThemeSelection>({ layout: '', theme: '' });
  const [validationError, setValidationError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (input: {
      employer: string;
      position: string;
      language: Language;
      layout?: string;
      theme?: string;
    }) => createApplication(id as string, input),
    onSuccess: async (application) => {
      queryClient.setQueryData(['application', id, application.id], application);
      await queryClient.invalidateQueries({ queryKey: ['applications', id] });
      navigate(`/profiles/${id}/applications/${application.id}`);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!employer.trim() || !position.trim()) {
      setValidationError(t('newApplication.required'));
      return;
    }

    mutation.mutate({
      employer: employer.trim(),
      position: position.trim(),
      language,
      // Only sent once `LayoutPicker` has actually loaded/selected
      // something -- an empty string would otherwise fail the backend's
      // "unknown layout/theme" validation.
      layout: layoutTheme.layout || undefined,
      theme: layoutTheme.theme || undefined,
    });
  }

  if (!id) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noProfile')}</p>;
  }

  return (
    <section>
      <p>
        <Link to="/">&larr; {t('common.backToProfiles')}</Link>
      </p>
      <h2>{t('newApplication.title')}</h2>

      <form onSubmit={handleSubmit} className="form-card">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="employer">{t('experience.employer')} *</label>
            <input id="employer" type="text" value={employer} onChange={(e) => setEmployer(e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="position">{t('experience.position')} *</label>
            <input id="position" type="text" value={position} onChange={(e) => setPosition(e.target.value)} />
          </div>

          <fieldset>
            <legend>{t('newApplication.language')}</legend>
            <div className="radio-row">
              <label>
                <input
                  type="radio"
                  name="language"
                  value="de"
                  checked={language === 'de'}
                  onChange={() => setLanguage('de')}
                />
                {t('common.german')}
              </label>
              <label>
                <input
                  type="radio"
                  name="language"
                  value="en"
                  checked={language === 'en'}
                  onChange={() => setLanguage('en')}
                />
                {t('common.english')}
              </label>
            </div>
          </fieldset>

          <LayoutPicker value={layoutTheme} onChange={setLayoutTheme} />
        </div>

        {(validationError || mutation.isError) && (
          <p className="form-error">
            {validationError ??
              (mutation.error instanceof Error ? mutation.error.message : t('newApplication.createFailed'))}
          </p>
        )}

        <div className="form-actions">
          <Link to="/themes">{t('newApplication.manageThemes')}</Link>
          <span className="grow" />
          <button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? t('common.saving') : t('newApplication.create')}
          </button>
        </div>
      </form>
    </section>
  );
}
