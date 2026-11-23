import type { CvSection } from '@cartella/shared';
import { generateId } from './id.js';

// Bootstraps a fresh `CvDocument` for editing when `profile.baseCv.sections`
// is empty (e.g. a profile freshly created by A1, which intentionally starts
// with `baseCv: { sections: [] }`). These defaults exist purely in the
// editor's local state -- they are only ever persisted once the user
// explicitly saves. If `sections` already has entries (loaded from the
// backend), this factory must not be used; the existing sections are shown
// as-is.
//
// Covers exactly the 7 in-scope `CvSectionType`s for B1. `customList` is
// deliberately excluded -- it's the user-authored "add your own section"
// vehicle from B2 (P4, not built yet), so there is no sensible default
// instance of it to seed here.
export function createDefaultCvSections(): CvSection[] {
  return [
    {
      id: generateId(),
      type: 'personalData',
      titleDe: 'Persönliche Daten',
      titleEn: 'Personal Data',
      enabled: true,
      column: 'sidebar',
      showEmail: true,
      showPhone: true,
      showLinkedin: true,
      showXing: true,
      showGithub: true,
      showLocation: true,
      showPhoto: true,
    },
    {
      id: generateId(),
      type: 'skills',
      titleDe: 'Skills',
      titleEn: 'Skills',
      enabled: true,
      column: 'sidebar',
      groups: [],
    },
    {
      id: generateId(),
      type: 'languages',
      titleDe: 'Sprachen',
      titleEn: 'Languages',
      enabled: true,
      column: 'sidebar',
      displayStyle: 'dots',
      entries: [],
    },
    {
      id: generateId(),
      type: 'certificates',
      titleDe: 'Zertifikate',
      titleEn: 'Certificates',
      enabled: true,
      column: 'sidebar',
      entries: [],
    },
    {
      id: generateId(),
      type: 'textBlock',
      titleDe: 'Intro',
      titleEn: 'Intro',
      enabled: true,
      column: 'main',
      bodyDe: '',
      bodyEn: '',
    },
    {
      id: generateId(),
      type: 'experience',
      titleDe: 'Erfahrung',
      titleEn: 'Experience',
      enabled: true,
      column: 'main',
      entries: [],
    },
    {
      id: generateId(),
      type: 'academics',
      titleDe: 'Ausbildung',
      titleEn: 'Academics',
      enabled: true,
      column: 'main',
      degrees: [],
    },
  ];
}
