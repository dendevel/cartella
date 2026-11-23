import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { Application } from '@cartella/shared';
import { deleteApplication, listApplications } from '../api/applications.js';
import { getProfile } from '../api/profiles.js';
import { useT } from '../i18n/index.js';

function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

// Application history: every application of the profile, newest edit first,
// each one reopenable via its detail page to keep working on a saved draft.
export default function ApplicationListPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { t, locale } = useT();

  const { data: profile } = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getProfile(id as string),
    enabled: Boolean(id),
  });

  const {
    data: applications,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['applications', id],
    queryFn: () => listApplications(id as string),
    enabled: Boolean(id),
  });

  const deleteMutation = useMutation({
    mutationFn: (applicationId: string) => deleteApplication(id as string, applicationId),
    onSuccess: async (_data, applicationId) => {
      queryClient.removeQueries({ queryKey: ['application', id, applicationId] });
      await queryClient.invalidateQueries({ queryKey: ['applications', id] });
    },
  });

  function handleDelete(application: Application) {
    if (window.confirm(t('applications.confirmDelete', { position: application.position, employer: application.employer }))) {
      deleteMutation.mutate(application.id);
    }
  }

  if (!id) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noProfile')}</p>;
  }

  return (
    <section>
      <p>
        <Link to="/">&larr; {t('common.backToProfiles')}</Link>
      </p>
      <h2>{t('nav.applications')}{profile ? `: ${profile.displayName}` : ''}</h2>
      <p>
        <Link to={`/profiles/${id}/applications/new`}>+ {t('profiles.newApplication')}</Link>
      </p>

      {isLoading && <p>{t('applications.loading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('applications.loadFailed')}
        </p>
      )}
      {deleteMutation.isError && (
        <p style={{ color: 'var(--danger)' }}>
          {deleteMutation.error instanceof Error ? deleteMutation.error.message : t('common.deleteFailed')}
        </p>
      )}

      {applications && applications.length === 0 && <p>{t('applications.empty')}</p>}

      {applications && applications.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {applications.map((application) => {
            const base = `/profiles/${id}/applications/${application.id}`;
            return (
              <li
                key={application.id}
                style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.75rem', marginBottom: '0.5rem' }}
              >
                <Link to={base}>
                  <strong>{application.position}</strong> {t('applications.at')} <strong>{application.employer}</strong>
                </Link>
                <br />
                <small>
                  {application.language === 'de' ? t('common.german') : t('common.english')} ·{' '}
                  {t('applications.updated', { date: formatDateTime(application.updatedAt, locale) })} ·{' '}
                  {t('applications.created', { date: formatDateTime(application.createdAt, locale) })}
                </small>
                <br />
                <small>
                  {t('applications.coverLetterState', { state: application.coverLetter ? t('applications.present') : '—' })} ·{' '}
                  {t('applications.cvState', { state: application.cvOverride ? t('applications.tailored') : t('applications.fromProfile') })}
                </small>
                <br />
                <Link to={base}>{t('common.open')}</Link>
                {' | '}
                <Link to={`${base}/cover-letter`}>{t('common.coverLetter')}</Link>
                {' | '}
                <Link to={`${base}/cv`}>{t('nav.cv')}</Link>
                {' | '}
                <Link to={`${base}/documents`}>{t('applications.documentsExport')}</Link>
                {' | '}
                <button
                  type="button"
                  onClick={() => handleDelete(application)}
                  disabled={deleteMutation.isPending && deleteMutation.variables === application.id}
                >
                  {t('common.delete')}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
