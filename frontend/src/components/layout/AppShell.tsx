import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, useMatch } from 'react-router-dom';
import { getProfile } from '../../api/profiles.js';
import logoUrl from '../../assets/logo.png';
import { IconBriefcase, IconClip, IconFile, IconPalette, IconSliders, IconUser } from './icons.js';
import { useT } from '../../i18n/index.js';

async function fetchHealth(): Promise<{ status: string }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`health check failed: ${res.status}`);
  return res.json();
}

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? 'app-nav-link active' : 'app-nav-link';
}

/** App frame: top navigation (global pages, plus the current profile's pages
 * while one is open), backend status, and the page content below. */
export default function AppShell({ children }: { children: ReactNode }) {
  const navRef = useRef<HTMLElement>(null);
  const { t } = useT();
  // Exposes the sticky nav's height as --nav-h, so sticky panels below it
  // (e.g. the CV editor's side panel) can stick just underneath.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const update = () => document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth });
  const profileMatch = useMatch('/profiles/:id/*');
  const profileId = profileMatch?.params.id && profileMatch.params.id !== 'new' ? profileMatch.params.id : undefined;
  const { data: profile } = useQuery({
    queryKey: ['profile', profileId],
    queryFn: () => getProfile(profileId as string),
    enabled: Boolean(profileId),
  });

  const status = health.isLoading
    ? { cls: 'warn', text: t('status.checking') }
    : health.isError
      ? { cls: 'error', text: t('status.unreachable') }
      : {
          cls: 'ok',
          text: health.data?.status === 'ok' ? t('status.connected') : t('status.other', { status: health.data?.status ?? '–' }),
        };

  return (
    <div className="app-shell">
      <nav ref={navRef} className="app-nav" aria-label={t('nav.main')}>
        <NavLink to="/" className="app-brand" end>
          <img className="app-brand-logo" src={logoUrl} alt="" aria-hidden />
          Cartella
        </NavLink>
        <NavLink to="/" end className={navClass}>
          <IconUser />
          {t('nav.profiles')}
        </NavLink>
        {profileId && (
          <>
            <span className="app-nav-sep" aria-hidden />
            {profile && <span className="app-nav-context">{profile.displayName}</span>}
            <NavLink to={`/profiles/${profileId}/cv`} className={navClass}>
              <IconFile />
              {t('nav.cv')}
            </NavLink>
            <NavLink to={`/profiles/${profileId}/applications`} className={navClass}>
              <IconBriefcase />
              {t('nav.applications')}
            </NavLink>
            <NavLink to={`/profiles/${profileId}/attachments`} className={navClass}>
              <IconClip />
              {t('nav.attachments')}
            </NavLink>
          </>
        )}
        <span className="app-nav-spacer" />
        <NavLink to="/themes" className={navClass} title={t('nav.cvDesignsTitle')}>
          <IconPalette />
          {t('nav.cvDesigns')}
        </NavLink>
        <NavLink to="/appearance" className={navClass} title={t('nav.appearanceTitle')}>
          <IconSliders />
          {t('nav.appearance')}
        </NavLink>
        <span className="app-status" role="status" title={status.text}>
          <span className={`status-dot ${status.cls}`} />
          <span className="app-status-text">{status.text}</span>
        </span>
      </nav>
      <main className="app-main">{children}</main>
    </div>
  );
}
