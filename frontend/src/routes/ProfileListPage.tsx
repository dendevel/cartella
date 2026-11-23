import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { listProfiles } from '../api/profiles.js';
import { IconFile, IconPlus } from '../components/layout/icons.js';
import { useT } from '../i18n/index.js';

function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function formatDate(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleDateString(locale);
  } catch {
    return iso;
  }
}

export default function ProfileListPage() {
  const { t, locale } = useT();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['profiles'],
    queryFn: listProfiles,
  });

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>{t('nav.profiles')}</h2>
          <p>{t('profiles.intro')}</p>
        </div>
        <span className="spacer" />
        <Link to="/profiles/new" className="btn-link primary">
          <IconPlus />
          {t('newProfile.title')}
        </Link>
      </div>

      {isLoading && <p className="muted">{t('profiles.loading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('profiles.loadFailed')}
        </p>
      )}

      {data && (
        <ul className="profile-grid">
          {data.map((profile) => (
            <li key={profile.id} className="card profile-card">
              <div className="profile-card-head">
                <div className="avatar" aria-hidden>
                  {initials(profile.displayName)}
                </div>
                <div>
                  <div className="profile-card-name">{profile.displayName}</div>
                  <div className="profile-card-meta">{t('profiles.createdOn', { date: formatDate(profile.createdAt, locale) })}</div>
                </div>
              </div>
              <div className="profile-card-actions">
                <Link to={`/profiles/${profile.id}/cv`} className="btn-link primary">
                  <IconFile />
                  {t('cvEditor.title')}
                </Link>
                <Link to={`/profiles/${profile.id}/applications/new`} className="btn-link">
                  <IconPlus />
                  {t('profiles.newApplication')}
                </Link>
              </div>
              <div className="profile-card-links">
                <Link to={`/profiles/${profile.id}/applications`}>{t('nav.applications')}</Link>
                <Link to={`/profiles/${profile.id}/attachments`}>{t('profiles.manageAttachments')}</Link>
              </div>
            </li>
          ))}
          <li style={{ display: 'contents' }}>
            <Link to="/profiles/new" className="card profile-card new">
              <span className="plus-circle">
                <IconPlus />
              </span>
              <strong>{data.length === 0 ? t('profiles.createFirst') : t('profiles.createNew')}</strong>
              <span>{t('profiles.createHint')}</span>
            </Link>
          </li>
        </ul>
      )}
      {data && data.length === 0 && <p className="muted">{t('profiles.empty')}</p>}
    </section>
  );
}
