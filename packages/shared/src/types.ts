// Shared data model for cartella. Single source of truth imported
// by both backend and frontend.

export type Language = 'de' | 'en';

// ---------- Profile ----------

export interface PersonalData {
  firstName: string;
  lastName: string;
  addressLine1?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  xing?: string;
  github?: string;
  photoPath?: string;
}

export interface Profile {
  id: string;
  displayName: string;
  personalData: PersonalData;
  baseCv: CvDocument;
  createdAt: string;
  updatedAt: string;
}

// ---------- CV: entry groups (the shared building block behind B4) ----------

/** Every list-like group (skill category, language list, custom list, ...)
 * picks its own display style -- there is no single global toggle. */
export type EntryDisplayStyle = 'dots' | 'bars' | 'tags' | 'text' | 'bullets';

export interface EntryItem {
  id: string;
  labelDe: string;
  labelEn: string;
  /** Required for 'dots'/'bars' styles, ignored otherwise. */
  level?: 1 | 2 | 3 | 4 | 5;
  noteDe?: string;
  noteEn?: string;
  /** Languages section only: CEFR level shown in its own column and
   * converted to a 4-step pictogram (see `cefrToLevel`). */
  cefr?: CefrLevel;
  /** Languages section only: shows "Muttersprache"/"Mother Tongue" in place
   * of the pictogram. */
  native?: boolean;
}

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface EntryGroup {
  id: string;
  titleDe: string;
  titleEn: string;
  displayStyle: EntryDisplayStyle;
  entries: EntryItem[];
}

// ---------- CV: sections (discriminated union) ----------

export type CvSectionType =
  | 'personalData'
  | 'skills'
  | 'languages'
  | 'experience'
  | 'academics'
  | 'certificates'
  | 'textBlock'
  | 'customList';

interface CvSectionBase {
  id: string;
  type: CvSectionType;
  titleDe: string;
  titleEn: string;
  enabled: boolean;
  column: 'sidebar' | 'main';
}

export interface PersonalDataSection extends CvSectionBase {
  type: 'personalData';
  showEmail: boolean;
  showPhone: boolean;
  showLinkedin: boolean;
  showXing: boolean;
  showGithub: boolean;
  showLocation: boolean;
  /** Profile photo in the CV; missing = shown (older CVs predate the flag). */
  showPhoto?: boolean;
}

export interface SkillsSection extends CvSectionBase {
  type: 'skills';
  groups: EntryGroup[];
}

export interface LanguagesSection extends CvSectionBase {
  type: 'languages';
  displayStyle: EntryDisplayStyle;
  entries: EntryItem[];
}

/** Structured time span, rendered per language by `formatPeriod`
 * ("09/2016--heute" / "09/2016--present", "seit 09/2016" / "since 09/2016"). */
export interface DatePeriod {
  /** Free text as entered, typically MM/YYYY or YYYY. */
  from: string;
  to?: string;
  /** Ongoing: no end date, rendered as "--heute"/"--present" or "seit"/"since". */
  current?: boolean;
  /** How an ongoing period is written; default 'until' ("09/2016--heute"). */
  currentStyle?: 'until' | 'since';
}

export interface ExperiencePosition {
  id: string;
  /** Legacy free-text range; kept in sync (German) when `period` is set. */
  dateRange: string;
  period?: DatePeriod;
  roleDe: string;
  roleEn: string;
  subtitleDe?: string;
  subtitleEn?: string;
  bulletsDe: string[];
  bulletsEn: string[];
}

export interface ExperienceEntry {
  id: string;
  /** Legacy free-text range; kept in sync (German) when `employerPeriod` is set. */
  employerDateRange: string;
  employerPeriod?: DatePeriod;
  employer: string;
  positions: ExperiencePosition[];
}

export interface ExperienceSection extends CvSectionBase {
  type: 'experience';
  entries: ExperienceEntry[];
}

export interface AcademicDegree {
  id: string;
  /** Legacy free-text range; kept in sync (German) when `period` is set. */
  dateRange: string;
  period?: DatePeriod;
  institutionDe: string;
  institutionEn: string;
  degreeDe: string;
  degreeEn: string;
  grade?: string;
  fieldDe?: string;
  fieldEn?: string;
  thesisDe?: string;
  thesisEn?: string;
}

export interface AcademicsSection extends CvSectionBase {
  type: 'academics';
  degrees: AcademicDegree[];
}

export interface CertificateEntry {
  id: string;
  date: string;
  titleDe: string;
  titleEn: string;
  noteDe?: string;
  noteEn?: string;
  /** Optional link into the owning profile's attachment library. */
  attachmentId?: string;
}

export interface CertificatesSection extends CvSectionBase {
  type: 'certificates';
  entries: CertificateEntry[];
}

export interface TextBlockSection extends CvSectionBase {
  type: 'textBlock';
  bodyDe: string;
  bodyEn: string;
}

export interface CustomListSection extends CvSectionBase {
  type: 'customList';
  groups: EntryGroup[];
}

export type CvSection =
  | PersonalDataSection
  | SkillsSection
  | LanguagesSection
  | ExperienceSection
  | AcademicsSection
  | CertificatesSection
  | TextBlockSection
  | CustomListSection;

export interface CvDocument {
  sections: CvSection[];
}

// ---------- Attachment ----------

export interface Attachment {
  id: string;
  profileId: string;
  fileName: string;
  storedFileName: string;
  label: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

// ---------- Cover letter ----------

export interface CoverLetter {
  recipientCompany: string;
  recipientDepartment?: string;
  recipientStreet?: string;
  recipientPostalCode?: string;
  recipientCity?: string;
  recipientCountry?: string;
  subject: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  enclosuresLine?: string;
  ps?: string;
}

// ---------- Documents / bundles ----------

export type BundleSourceRef =
  | { kind: 'cv' }
  | { kind: 'coverLetter' }
  | { kind: 'attachment'; attachmentId: string };

export interface DocumentBundle {
  id: string;
  name: string;
  outputFileName: string;
  sources: BundleSourceRef[];
}

// ---------- F1: document sources overview ----------

/** Response shape for `GET .../documents/sources` (F1). Summarizes, for a
 * single application, which document sources actually exist/have content --
 * the raw material F2's drag-and-drop bundling will later draw from. Does
 * not itself model bundles (see `DocumentBundle` above, F2/F3).
 *
 * `cv.available`: a `CvDocument` technically always exists (profiles are
 * created with an empty one, see `profileStore.emptyCv`), so "exists" alone
 * would always be `true` and tell the user nothing. Instead this means "has
 * at least one enabled section", i.e. there is actually something that would
 * end up on a rendered CV -- the property that matters for a "what can I
 * include in my application" overview. */
export interface DocumentSourcesSummary {
  cv: { available: boolean };
  coverLetter: { available: boolean };
  attachments: Attachment[];
}

// ---------- Application ----------

export interface Application {
  id: string;
  profileId: string;
  employer: string;
  position: string;
  language: Language;
  layout: string;
  theme: string;
  coverLetter?: CoverLetter;
  /** Independent copy of CvDocument; never mutates profile.baseCv except
   * via the explicit promote-to-profile action. */
  cvOverride?: CvDocument;
  bundles: DocumentBundle[];
  /** Step "CV" of the application flow was confirmed ("Next" on the CV
   * page). A CV tailored for this application counts as done as well. */
  cvReviewedAt?: string;
  /** The optional cover letter step was skipped on purpose ("Continue
   * without cover letter"). An existing cover letter counts as done too. */
  coverLetterSkippedAt?: string;
  /** Last successful PDF export of this application (any bundle). */
  exportedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ---------- Layout / theme registry ----------

/** A theme's colours: one `#RRGGBB` value per colour slot of its layout
 * (`LayoutDefinition.colorSlots`). Which slots exist is up to each layout. */
export type ThemeColors = Record<string, string>;

/** One colour a layout lets the user choose (header, accent, ...). */
export interface ColorSlot {
  key: string;
  labelDe: string;
  labelEn: string;
  hintDe?: string;
  hintEn?: string;
}

export interface ThemeDefinition {
  id: string;
  labelDe: string;
  labelEn: string;
  colors: ThemeColors;
  /** true for the presets that ship with the layout (read-only, but
   * duplicable). */
  builtIn: boolean;
}

export interface LayoutDefinition {
  id: string;
  labelDe: string;
  labelEn: string;
  descriptionDe?: string;
  descriptionEn?: string;
  version: string;
  author?: string;
  license?: string;
  /** `builtIn`: ships with Cartella; `user`: installed into the data folder. */
  source: 'builtIn' | 'user';
  /** Columns the layout offers; `['main']` means one column. */
  columns: ('sidebar' | 'main')[];
  /** Whether the layout can show the profile photo. */
  photo: boolean;
  /** Whether the layout has its own cover-letter design. */
  coverLetter: boolean;
  colorSlots: ColorSlot[];
  themes: ThemeDefinition[];
}

/** A layout folder that was found but could not be loaded. */
export interface LayoutProblem {
  /** Folder name. */
  folder: string;
  source: 'builtIn' | 'user';
  message: string;
}
