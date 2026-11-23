import type { CvDocument, Profile, ThemeColors } from '@cartella/shared';

/** Not a test file itself (vitest's default include glob only picks up
 * `*.test.ts`) -- shared fixtures for both the pure section-renderer string
 * tests and the real `latexmk` integration tests, so the two stay
 * consistent about what a "full" `CvDocument` looks like. */

export function minimalProfile(): Profile {
  const now = new Date().toISOString();
  return {
    id: '00000000-0000-4000-8000-000000000001',
    displayName: 'Ada Lovelace',
    personalData: {
      firstName: 'Ada',
      lastName: 'Lovelace',
    },
    baseCv: { sections: [] },
    createdAt: now,
    updatedAt: now,
  };
}

export function minimalCv(): CvDocument {
  return {
    sections: [
      {
        id: 'sec-personal',
        type: 'personalData',
        titleDe: 'Persönliche Daten',
        titleEn: 'Personal Details',
        enabled: true,
        column: 'sidebar',
        showEmail: false,
        showPhone: false,
        showLinkedin: false,
        showXing: false,
        showGithub: false,
        showLocation: false,
      },
      {
        id: 'sec-intro',
        type: 'textBlock',
        titleDe: 'Kurzinfo',
        titleEn: 'Profile',
        enabled: true,
        column: 'main',
        bodyDe: 'Ein kurzer Absatz über mich.',
        bodyEn: 'A short paragraph about me.',
      },
    ],
  };
}

/** A malicious employer name used to verify that free text containing LaTeX
 * special characters is neutralized by `texEscape` rather than breaking (or
 * hijacking) the compile. */
export const MALICIOUS_EMPLOYER = 'Acme \\input{/etc/passwd} & Sons {$evil$} #1 100% ~x^y_z GmbH';

/** E2: `buildCvTex`/`buildCoverLetterTex`/`renderCvToPdf`/
 * `renderCoverLetterToPdf` now take already-resolved `ThemeColors` rather
 * than a `\DeclareOption` theme-id string -- a fixed, arbitrary-but-valid
 * set of hex colors for tests that don't care which theme they use, only
 * that *some* valid one is supplied. Deliberately distinct from any of the 7
 * real built-in presets' actual values, so a test asserting on this fixture
 * can't accidentally pass just because it happens to match a preset. */
export function sampleThemeColors(): ThemeColors {
  return {
    header: '#123456',
    sidebar: '#6789ab',
    accent: '#56789a',
    icons: '#89abcd',
  };
}

export function fullProfile(): Profile {
  const now = new Date().toISOString();
  return {
    id: '00000000-0000-4000-8000-000000000002',
    displayName: 'Ada Lovelace',
    personalData: {
      firstName: 'Ada',
      lastName: 'Lovelace',
      addressLine1: 'Turing Street 1',
      postalCode: '12345',
      city: 'Analytical City',
      country: 'Engine-Land',
      email: 'ada@example.com',
      phone: '+49 151 00000000',
      linkedin: 'ada-lovelace',
      xing: 'Ada_Lovelace',
      github: 'adalovelace',
    },
    baseCv: { sections: [] },
    createdAt: now,
    updatedAt: now,
  };
}

/** Exercises all 7 in-scope `CvSectionType`s (`customList` included, sharing
 * the `skills` renderer) with representative content per `EntryDisplayStyle`,
 * plus one deliberately malicious free-text value (`MALICIOUS_EMPLOYER`) to
 * verify the render pipeline survives it end-to-end. */
export function fullCv(): CvDocument {
  return {
    sections: [
      {
        id: 'sec-personal',
        type: 'personalData',
        titleDe: 'Persönliche Daten',
        titleEn: 'Personal Details',
        enabled: true,
        column: 'sidebar',
        showEmail: true,
        showPhone: true,
        showLinkedin: true,
        showXing: true,
        showGithub: true,
        showLocation: true,
      },
      {
        id: 'sec-skills',
        type: 'skills',
        titleDe: 'Kenntnisse',
        titleEn: 'Skills',
        enabled: true,
        column: 'sidebar',
        groups: [
          {
            id: 'grp-langs',
            titleDe: 'Programmiersprachen',
            titleEn: 'Programming languages',
            displayStyle: 'dots',
            entries: [
              { id: 'e1', labelDe: 'Rust', labelEn: 'Rust', level: 5 },
              { id: 'e2', labelDe: 'TypeScript', labelEn: 'TypeScript', level: 3 },
            ],
          },
          {
            id: 'grp-soft',
            titleDe: 'Softskills',
            titleEn: 'Soft skills',
            displayStyle: 'text',
            entries: [
              { id: 'e3', labelDe: 'Teamfähigkeit', labelEn: 'Teamwork' },
              { id: 'e4', labelDe: 'Analytisches Denken', labelEn: 'Analytical thinking' },
            ],
          },
          {
            id: 'grp-tools',
            titleDe: 'Werkzeuge',
            titleEn: 'Tools',
            displayStyle: 'tags',
            entries: [
              { id: 'e5', labelDe: 'Git', labelEn: 'Git' },
              { id: 'e6', labelDe: 'Docker', labelEn: 'Docker' },
            ],
          },
          {
            id: 'grp-highlights',
            titleDe: 'Highlights',
            titleEn: 'Highlights',
            displayStyle: 'bullets',
            entries: [{ id: 'e7', labelDe: 'Kernkompetenz A', labelEn: 'Core strength A' }],
          },
          {
            id: 'grp-frameworks',
            titleDe: 'Frameworks',
            titleEn: 'Frameworks',
            // Deliberately 'bars' while 'grp-langs' above is 'dots' -- Story
            // B4's per-group \skilldots{n}/\skillbars{n} macros must let two
            // groups in the very same document use different presentations
            // (impossible with the old document-wide \ifskillbars switch).
            displayStyle: 'bars',
            entries: [{ id: 'e8', labelDe: 'React', labelEn: 'React', level: 4 }],
          },
        ],
      },
      {
        id: 'sec-languages',
        type: 'languages',
        titleDe: 'Sprachen',
        titleEn: 'Languages',
        enabled: true,
        column: 'sidebar',
        displayStyle: 'dots',
        entries: [
          {
            id: 'lang-1',
            labelDe: 'Deutsch',
            labelEn: 'German',
            level: 4,
            noteDe: 'C2',
            noteEn: 'C2',
          },
          {
            id: 'lang-2',
            labelDe: 'Italienisch',
            labelEn: 'Italian',
            noteDe: 'Muttersprache',
            noteEn: 'Mother Tongue',
          },
        ],
      },
      {
        id: 'sec-custom',
        type: 'customList',
        titleDe: 'Interessen',
        titleEn: 'Interests',
        enabled: true,
        column: 'sidebar',
        groups: [
          {
            id: 'grp-interests',
            titleDe: 'Hobbys',
            titleEn: 'Hobbies',
            displayStyle: 'text',
            entries: [{ id: 'i1', labelDe: 'Schach', labelEn: 'Chess' }],
          },
        ],
      },
      {
        id: 'sec-intro',
        type: 'textBlock',
        titleDe: 'Kurzinfo',
        titleEn: 'Profile',
        enabled: true,
        column: 'main',
        bodyDe: 'Ich bin Softwarearchitektin mit Fokus auf verteilte Systeme.',
        bodyEn: 'I am a software architect focused on distributed systems.',
      },
      {
        id: 'sec-experience',
        type: 'experience',
        titleDe: 'Berufserfahrung',
        titleEn: 'Work Experience',
        enabled: true,
        column: 'main',
        entries: [
          {
            id: 'exp-1',
            employerDateRange: '09/2016--heute',
            employer: MALICIOUS_EMPLOYER,
            positions: [
              {
                id: 'pos-1',
                dateRange: 'seit 03/2020',
                roleDe: 'Lead Architektin',
                roleEn: 'Lead Architect',
                subtitleDe: 'Plattform-Team',
                subtitleEn: 'Platform Team',
                bulletsDe: ['Leitete das Architekturteam', 'Führte Microservices ein'],
                bulletsEn: ['Led the architecture team', 'Introduced microservices'],
              },
              {
                id: 'pos-2',
                dateRange: '09/2016--02/2020',
                roleDe: 'Softwareentwicklerin',
                roleEn: 'Software Engineer',
                bulletsDe: [],
                bulletsEn: [],
              },
            ],
          },
        ],
      },
      {
        id: 'sec-academics',
        type: 'academics',
        titleDe: 'Ausbildung',
        titleEn: 'Education',
        enabled: true,
        column: 'main',
        degrees: [
          {
            id: 'deg-1',
            dateRange: '09/2019--02/2022',
            institutionDe: 'Technische Universität Musterstadt',
            institutionEn: 'Technical University of Musterstadt',
            degreeDe: 'Master of Science',
            degreeEn: 'Master of Science',
            grade: '2.3',
            fieldDe: 'IT-Sicherheit',
            fieldEn: 'IT Security',
            thesisDe: 'Sichere Kommunikationsprotokolle',
            thesisEn: 'Secure communication protocols',
          },
          {
            id: 'deg-2',
            dateRange: '08/2007--06/2016',
            institutionDe: 'Lessing-Gymnasium',
            institutionEn: 'Lessing-Gymnasium',
            degreeDe: 'Allgemeine Hochschulreife',
            degreeEn: 'Higher Education Entrance Qualification',
          },
        ],
      },
      {
        id: 'sec-certificates',
        type: 'certificates',
        titleDe: 'Zertifikate',
        titleEn: 'Certificates',
        enabled: true,
        column: 'main',
        entries: [
          {
            id: 'cert-1',
            date: '05/2021',
            titleDe: 'Professional Scrum Master I',
            titleEn: 'Professional Scrum Master I',
            noteDe: 'Scrum.org',
            noteEn: 'Scrum.org',
          },
        ],
      },
      // A disabled section: must not appear in the rendered output at all.
      {
        id: 'sec-disabled',
        type: 'textBlock',
        titleDe: 'Verborgen',
        titleEn: 'Hidden',
        enabled: false,
        column: 'main',
        bodyDe: 'Sollte niemals gerendert werden.',
        bodyEn: 'Should never be rendered.',
      },
    ],
  };
}
