import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Application } from '@cartella/shared';
import { useT } from '../../i18n/index.js';
import ApplicationStepBar from './ApplicationStepBar.js';
import type { StepKey } from './applicationSteps.js';

export interface ApplicationPageHeaderProps {
  profileId: string;
  application: Application | undefined;
  current: StepKey;
  /** Extra controls on the right of the step bar (mode switch, preview...). */
  tools?: ReactNode;
}

/** Back link, "Position at Employer" title and the step bar -- the same on
 * the cover letter, CV and documents pages. */
export default function ApplicationPageHeader({ profileId, application, current, tools }: ApplicationPageHeaderProps) {
  const { t } = useT();
  return (
    <>
      <p>
        <Link to={`/profiles/${profileId}/applications`}>&larr; {t('applicationDetail.allApplications')}</Link>
      </p>
      <h2 style={{ marginBottom: 16 }}>
        {application
          ? t('applicationDetail.heading', { position: application.position, employer: application.employer })
          : t('applicationDetail.fallback')}
      </h2>
      <div className="application-toolbar">
        {application && <ApplicationStepBar application={application} current={current} />}
        {tools && (
          <>
            <span className="spacer" />
            {tools}
          </>
        )}
      </div>
    </>
  );
}
