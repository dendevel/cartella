/**
 * Invented sample CV ("Max Mustermann") -- never put real personal data in
 * here, it is committed to git. Used by the golden-fixture seed script and by
 * the design preview on "CV designs" (`POST /api/layouts/:id/preview`),
 * so every theme can be judged against a CV that actually has content.
 */
import { randomUUID } from 'node:crypto';
import type {
  AcademicsSection,
  CertificatesSection,
  CvDocument,
  ExperienceSection,
  LanguagesSection,
  PersonalData,
  PersonalDataSection,
  SkillsSection,
  TextBlockSection,
} from '@cartella/shared';

const id = () => randomUUID();

export const samplePersonalData: PersonalData = {
  firstName: 'Max',
  lastName: 'Mustermann',
  city: 'Musterstadt',
  email: 'max.mustermann@example.com',
  phone: '+49 151 00000000',
  linkedin: 'max-mustermann',
  xing: 'Max_Mustermann',
  github: 'maxmustermann',
};

const personalDataSection: PersonalDataSection = {
  id: id(),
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
};

// Skills: the programming-language table uses \skilllevel{n} (dots), every
// other category is a flowing \skl{...} list of \textperiodcentered{}-joined
// terms -- one EntryItem per term so `renderEntries()`'s 'text' style
// re-joins them the same way.
const skillsSection: SkillsSection = {
  id: id(),
  type: 'skills',
  titleDe: 'Kenntnisse',
  titleEn: 'Skills',
  enabled: true,
  column: 'sidebar',
  groups: [
    {
      id: id(),
      titleDe: 'Programmiersprachen',
      titleEn: 'Programming languages',
      displayStyle: 'dots',
      entries: [
        { id: id(), labelDe: 'Java', labelEn: 'Java', level: 5 },
        { id: id(), labelDe: 'Kotlin', labelEn: 'Kotlin', level: 4 },
        { id: id(), labelDe: 'Go', labelEn: 'Go', level: 3 },
        { id: id(), labelDe: 'JavaScript', labelEn: 'JavaScript', level: 2 },
      ],
    },
    {
      id: id(),
      titleDe: 'Softskills',
      titleEn: 'Soft skills',
      displayStyle: 'text',
      entries: [
        { id: id(), labelDe: 'Kommunikationsfähigkeit', labelEn: 'Communication' },
        { id: id(), labelDe: 'Teamfähigkeit', labelEn: 'Teamwork' },
        { id: id(), labelDe: 'Organisationstalent', labelEn: 'Organisational skills' },
        { id: id(), labelDe: 'Moderation', labelEn: 'Facilitation' },
        { id: id(), labelDe: 'Eigeninitiative', labelEn: 'Self-motivation' },
      ],
    },
    {
      id: id(),
      titleDe: 'Architektur & Schnittstellen',
      titleEn: 'Architecture & interfaces',
      displayStyle: 'text',
      entries: [
        { id: id(), labelDe: 'REST', labelEn: 'REST' },
        { id: id(), labelDe: 'GraphQL', labelEn: 'GraphQL' },
        { id: id(), labelDe: 'Event Sourcing', labelEn: 'Event Sourcing' },
        { id: id(), labelDe: 'Kafka', labelEn: 'Kafka' },
      ],
    },
    {
      id: id(),
      titleDe: 'Werkzeuge & DevOps',
      titleEn: 'Tooling & DevOps',
      displayStyle: 'text',
      entries: [
        { id: id(), labelDe: 'Git', labelEn: 'Git' },
        { id: id(), labelDe: 'GitHub Actions', labelEn: 'GitHub Actions' },
        { id: id(), labelDe: 'Docker', labelEn: 'Docker' },
        { id: id(), labelDe: 'Kubernetes', labelEn: 'Kubernetes' },
        { id: id(), labelDe: 'Terraform', labelEn: 'Terraform' },
      ],
    },
    {
      id: id(),
      titleDe: 'Dokumentation',
      titleEn: 'Documentation',
      displayStyle: 'text',
      entries: [
        { id: id(), labelDe: 'LaTeX', labelEn: 'LaTeX' },
        { id: id(), labelDe: 'Markdown', labelEn: 'Markdown' },
        { id: id(), labelDe: 'Confluence', labelEn: 'Confluence' },
        { id: id(), labelDe: 'PlantUML', labelEn: 'PlantUML' },
      ],
    },
    {
      id: id(),
      titleDe: 'Betriebssysteme',
      titleEn: 'Operating systems',
      displayStyle: 'text',
      entries: [
        { id: id(), labelDe: 'Linux', labelEn: 'Linux' },
        { id: id(), labelDe: 'Windows', labelEn: 'Windows' },
        { id: id(), labelDe: 'macOS', labelEn: 'macOS' },
      ],
    },
  ],
};

// Two entries deliberately have no `level` (a native language and a
// qualification without a CEFR level) -- languages.ts's renderer handles a
// missing level as a blank placeholder cell.
const languagesSection: LanguagesSection = {
  id: id(),
  type: 'languages',
  titleDe: 'Sprachen',
  titleEn: 'Languages',
  enabled: true,
  column: 'sidebar',
  displayStyle: 'dots',
  entries: [
    {
      id: id(),
      labelDe: 'Deutsch',
      labelEn: 'German',
      noteDe: 'Muttersprache',
      noteEn: 'Mother Tongue',
    },
    { id: id(), labelDe: 'Englisch', labelEn: 'English', level: 4, noteDe: 'C1', noteEn: 'C1' },
    { id: id(), labelDe: 'Niederländisch', labelEn: 'Dutch', level: 2, noteDe: 'B1', noteEn: 'B1' },
    { id: id(), labelDe: 'Portugiesisch', labelEn: 'Portuguese', level: 1, noteDe: 'A2', noteEn: 'A2' },
    { id: id(), labelDe: 'Latinum', labelEn: 'Latin' },
  ],
};

const certificatesSection: CertificatesSection = {
  id: id(),
  type: 'certificates',
  titleDe: 'Fortbildungen und Zertifikate',
  titleEn: 'Further Education and Certificates',
  enabled: true,
  column: 'sidebar',
  entries: [
    {
      id: id(),
      date: '03/2027',
      titleDe: 'AWS Certified Solutions Architect – Associate',
      titleEn: 'AWS Certified Solutions Architect – Associate',
      noteDe: 'geplant',
      noteEn: 'planned',
    },
    {
      id: id(),
      date: '11/2024',
      titleDe: 'Professional Scrum Master I',
      titleEn: 'Professional Scrum Master I',
      noteDe: 'Scrum.org',
      noteEn: 'Scrum.org',
    },
    {
      id: id(),
      date: '05/2021',
      titleDe: 'Workshop Clean Code und Refactoring',
      titleEn: 'Clean Code and Refactoring Workshop',
    },
  ],
};

const introSection: TextBlockSection = {
  id: id(),
  type: 'textBlock',
  titleDe: 'Kurzinfo',
  titleEn: 'Profile',
  enabled: true,
  column: 'main',
  bodyDe:
    'Ich bin Senior Software Engineer mit Schwerpunkt auf Backend-Systemen für den ' +
    'Online-Handel. Ich entwerfe und betreibe skalierbare Dienste, übersetze fachliche ' +
    'Anforderungen gemeinsam mit dem Produktmanagement in technische Lösungen und lege Wert ' +
    'auf saubere Schnittstellen, automatisierte Tests und eine gute Developer Experience. ' +
    'Darüber hinaus betreue ich neue Kolleginnen und Kollegen beim Einstieg ins Team.',
  bodyEn:
    "I'm a Senior Software Engineer focused on backend systems for e-commerce. I design and " +
    'operate scalable services, work with product management to turn business requirements ' +
    'into technical solutions, and care about clean interfaces, automated tests and a good ' +
    'developer experience. I also onboard and mentor new team members.',
};

// One employer, four positions -- exercises the multi-position
// ExperienceEntry rendering (\cvemployer + several \cvsubevent).
const experienceSection: ExperienceSection = {
  id: id(),
  type: 'experience',
  titleDe: 'Berufserfahrung',
  titleEn: 'Work Experience',
  enabled: true,
  column: 'main',
  entries: [
    {
      id: id(),
      employerDateRange: '09/2016--heute',
      employer: 'Beispiel Software GmbH',
      positions: [
        {
          id: id(),
          dateRange: 'seit 07/2024',
          roleDe: 'Senior Software Engineer',
          roleEn: 'Senior Software Engineer',
          bulletsDe: [
            'Technische Leitung eines Produktteams mit fünf Entwicklerinnen und Entwicklern',
            'Entwurf und Weiterentwicklung der Checkout- und Zahlungsdienste auf Basis einer ' +
              'Microservice-Architektur',
            'Einführung von Contract-Tests zwischen Frontend- und Backend-Teams',
            'Migration der Bestandsdienste von virtuellen Maschinen nach Kubernetes',
          ],
          bulletsEn: [
            'Technical lead for a product team of five engineers',
            'Designed and evolved the checkout and payment services based on a microservices ' +
              'architecture',
            'Introduced contract testing between frontend and backend teams',
            'Migrated legacy services from virtual machines to Kubernetes',
          ],
        },
        {
          id: id(),
          dateRange: '04/2022--06/2024',
          roleDe: 'Software Engineer',
          roleEn: 'Software Engineer',
          subtitleDe: 'Plattform-Team',
          subtitleEn: 'Platform Team',
          bulletsDe: [
            'Entwicklung und Pflege interner Bibliotheken und Dienste (Java, Kotlin)',
            'Aufbau von Monitoring und Alerting für geschäftskritische Dienste',
          ],
          bulletsEn: [
            'Developed and maintained internal libraries and services (Java, Kotlin)',
            'Built monitoring and alerting for business-critical services',
          ],
        },
        {
          id: id(),
          dateRange: '09/2019--02/2022',
          roleDe: 'Werkstudent',
          roleEn: 'Working Student',
          subtitleDe: 'Softwareentwicklung',
          subtitleEn: 'Software Development',
          bulletsDe: [
            'Implementierung einer Suchfunktion für den Produktkatalog',
            'Automatisierung von Lasttests in der CI-Pipeline',
          ],
          bulletsEn: [
            'Implemented a search feature for the product catalogue',
            'Automated load testing in the CI pipeline',
          ],
        },
        {
          id: id(),
          dateRange: '09/2016--08/2019',
          roleDe: 'Dualer Student',
          roleEn: 'Dual Study Student',
          subtitleDe: 'Wirtschaftsinformatik',
          subtitleEn: 'Business Information Systems',
          bulletsDe: [
            'Bachelorarbeit: Empfehlungssystem für einen Online-Shop',
            'Entwicklung von Web-Anwendungen mit Vue.js und TypeScript',
          ],
          bulletsEn: [
            'Bachelor’s Thesis: Recommendation system for an online shop',
            'Developed web applications with Vue.js and TypeScript',
          ],
        },
      ],
    },
  ],
};

const academicsSection: AcademicsSection = {
  id: id(),
  type: 'academics',
  titleDe: 'Ausbildung',
  titleEn: 'Education',
  enabled: true,
  column: 'main',
  degrees: [
    {
      id: id(),
      dateRange: '09/2019--02/2022',
      institutionDe: 'Hochschule Musterstadt',
      institutionEn: 'Musterstadt University of Applied Sciences',
      degreeDe: 'Master of Science',
      degreeEn: 'Master of Science',
      grade: '2.3',
      fieldDe: 'Informatik',
      fieldEn: 'Computer Science',
      thesisDe: 'Lastverteilung in ereignisgesteuerten Microservice-Architekturen',
      thesisEn: 'Load balancing in event-driven microservice architectures',
    },
    {
      id: id(),
      dateRange: '09/2016--08/2019',
      institutionDe: 'Duale Hochschule Beispielland',
      institutionEn: 'Beispielland Cooperative State University',
      degreeDe: 'Bachelor of Science',
      degreeEn: 'Bachelor of Science',
      grade: '2.0',
      fieldDe: 'Wirtschaftsinformatik',
      fieldEn: 'Business Information Systems',
      thesisDe: 'Entwicklung eines Empfehlungssystems für einen Online-Shop',
      thesisEn: 'Development of a recommendation system for an online shop',
    },
    {
      id: id(),
      dateRange: '08/2007--06/2016',
      institutionDe: 'Lessing-Gymnasium Musterstadt',
      institutionEn: 'Lessing-Gymnasium Musterstadt',
      degreeDe: 'Allgemeine Hochschulreife',
      degreeEn: 'Higher Education Entrance Qualification',
      grade: '2.1',
    },
  ],
};

export const sampleCv: CvDocument = {
  sections: [
    personalDataSection,
    skillsSection,
    languagesSection,
    certificatesSection,
    introSection,
    experienceSection,
    academicsSection,
  ],
};

