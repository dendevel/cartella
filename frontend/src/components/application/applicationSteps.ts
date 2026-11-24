import type { Application } from '@cartella/shared';
import type { MessageKey } from '../../i18n/index.js';

// The four steps of an application, in order. The overview shows them as
// step tiles, every sub-page as a step bar under the title.

export type StepKey = 'details' | 'coverLetter' | 'cv' | 'export';

export interface ApplicationStep {
  key: StepKey;
  /** Path relative to the application, '' for the overview itself. */
  path: string;
  label: MessageKey;
  done: boolean;
}

export const STEP_ORDER: StepKey[] = ['details', 'coverLetter', 'cv', 'export'];

export function applicationBasePath(profileId: string, applicationId: string): string {
  return `/profiles/${profileId}/applications/${applicationId}`;
}

export function applicationSteps(application: Application): ApplicationStep[] {
  return [
    // An application only exists with employer, position, language and design.
    { key: 'details', path: '', label: 'steps.details', done: true },
    // Optional: done once written, or once the user chose to go on without one.
    {
      key: 'coverLetter',
      path: '/cover-letter',
      label: 'steps.coverLetter',
      done: Boolean(application.coverLetter || application.coverLetterSkippedAt),
    },
    {
      key: 'cv',
      path: '/cv',
      label: 'steps.cv',
      done: Boolean(application.cvOverride || application.cvReviewedAt),
    },
    { key: 'export', path: '/documents', label: 'steps.export', done: Boolean(application.exportedAt) },
  ];
}

/** The first step not done yet, or null when everything is done. */
export function nextOpenStep(steps: ApplicationStep[]): ApplicationStep | null {
  return steps.find((step) => !step.done) ?? null;
}

/** The step after `current` in the fixed order, or null after the last. */
export function stepAfter(steps: ApplicationStep[], current: StepKey): ApplicationStep | null {
  const index = steps.findIndex((step) => step.key === current);
  return steps[index + 1] ?? null;
}
