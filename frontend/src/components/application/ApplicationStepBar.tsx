import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import type { Application } from '@cartella/shared';
import { useT } from '../../i18n/index.js';
import { IconCheck } from '../layout/icons.js';
import { applicationBasePath, applicationSteps } from './applicationSteps.js';
import type { StepKey } from './applicationSteps.js';

export interface ApplicationStepBarProps {
  application: Application;
  current: StepKey;
}

/** Compact step navigation shown on every sub-page of an application:
 * numbered steps, a check mark for finished ones, the current one filled. */
export default function ApplicationStepBar({ application, current }: ApplicationStepBarProps) {
  const { t } = useT();
  const base = applicationBasePath(application.profileId, application.id);
  const steps = applicationSteps(application);
  return (
    <nav className="step-bar" aria-label={t('steps.navLabel')}>
      {steps.map((step, index) => {
        const isCurrent = step.key === current;
        const previous = steps[index - 1];
        return (
          <Fragment key={step.key}>
            {previous && <span className={`step-bar-sep${previous.done ? ' done' : ''}`} aria-hidden="true" />}
            <Link
              to={`${base}${step.path}`}
              className={`step-bar-item${isCurrent ? ' current' : ''}${step.done ? ' done' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span className="step-bar-num" aria-hidden="true">
                {step.done && !isCurrent ? <IconCheck /> : index + 1}
              </span>
              {t(step.label)}
              {step.done && !isCurrent && <span className="sr-only"> ({t('steps.done')})</span>}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
