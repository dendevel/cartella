import { describe, expect, it } from 'vitest';
import { buildCvTex } from '../layouts/texDocument.js';
import {
  MALICIOUS_EMPLOYER,
  fullCv,
  fullProfile,
  minimalCv,
  minimalProfile,
  sampleThemeColors,
} from './fixtures/cvFixtures.js';
import { classicManifest, oneColumnManifest } from './fixtures/layoutFixtures.js';

// Pure string tests for CvDocument -> main.tex in the layout interface
// vocabulary (docs/LAYOUTS.md); no latexmk here (see renderCv.test.ts).

const manifest = classicManifest();

function build(overrides: Partial<Parameters<typeof buildCvTex>[0]> = {}): string {
  return buildCvTex({
    manifest,
    profile: fullProfile(),
    cv: fullCv(),
    language: 'de',
    colors: sampleThemeColors(),
    ...overrides,
  });
}

describe('buildCvTex', () => {
  it('rejects an invalid hex color instead of interpolating it into \\definecolor', () => {
    const colors = { ...sampleThemeColors(), header: 'evil}{HTML}{FFFFFF}\\input{/etc/passwd' };
    expect(() => build({ profile: minimalProfile(), cv: minimalCv(), colors })).toThrow(/Invalid hex color/);
  });

  it("loads the layout's CV class with the babel language and defines one colour per slot", () => {
    const tex = build({ profile: minimalProfile(), cv: minimalCv() });
    expect(tex.startsWith('\\documentclass[ngerman]{cartella-classic-cv}')).toBe(true);
    expect(tex).toContain('\\definecolor{cartella-header}{HTML}{123456}');
    expect(tex).toContain('\\definecolor{cartella-sidebar}{HTML}{6789AB}');
    expect(tex).toContain('\\definecolor{cartella-accent}{HTML}{56789A}');
    expect(tex).toContain('\\definecolor{cartella-icons}{HTML}{89ABCD}');
    expect(build({ language: 'en' })).toContain('\\documentclass[english]{cartella-classic-cv}');
  });

  it("fills a colour slot the theme lacks from the layout's default theme and ignores unknown keys", () => {
    const tex = build({ colors: { header: '#000000', bogus: '#FFFFFF' } });
    expect(tex).toContain('\\definecolor{cartella-header}{HTML}{000000}');
    expect(tex).toContain('\\definecolor{cartella-sidebar}{HTML}{E6E6E6}');
    expect(tex).not.toContain('bogus');
  });

  it('escapes the profile name', () => {
    const profile = minimalProfile();
    profile.personalData.firstName = 'A&a';
    profile.personalData.lastName = 'L\\ovelace';
    expect(build({ profile, cv: minimalCv() })).toContain('\\cvname{A\\&a}{L\\textbackslash{}ovelace}');
  });

  it('sets the document title and fixed labels in the target language', () => {
    const de = build();
    expect(de).toContain('\\cvdocumenttitle{Lebenslauf}');
    expect(de).toContain('\\cvsetlabel{page}{Seite}');
    expect(de).toContain('\\cvsetlabel{thesis}{Abschlussarbeit}');
    const en = build({ language: 'en' });
    expect(en).toContain('\\cvdocumenttitle{Curriculum Vitae}');
    expect(en).toContain('\\cvsetlabel{native}{Mother Tongue}');
  });

  it('omits disabled sections entirely', () => {
    const tex = build();
    expect(tex).not.toContain('Verborgen');
    expect(tex).not.toContain('Sollte niemals gerendert werden');
  });

  it('places sidebar sections before \\cvswitchcolumn and main sections after', () => {
    const tex = build();
    const switchIndex = tex.indexOf('\\cvswitchcolumn');
    expect(switchIndex).toBeGreaterThan(-1);
    expect(tex.indexOf('\\cvsection{Kenntnisse}')).toBeLessThan(switchIndex);
    expect(tex.indexOf('\\cvsection{Berufserfahrung}')).toBeGreaterThan(switchIndex);
    expect(tex).toMatch(/\\begin\{cvbody\}[\s\S]*\\cvswitchcolumn[\s\S]*\\end\{cvbody\}/);
  });

  it('puts every section into the main column for a one-column layout, in editor order', () => {
    const tex = build({ manifest: oneColumnManifest(), colors: { accent: '#336699' } });
    expect(tex).toContain('\\documentclass[ngerman]{test-plain-cv}');
    const switchIndex = tex.indexOf('\\cvswitchcolumn');
    expect(tex.indexOf('\\cvsection{Persönliche Daten}')).toBeGreaterThan(switchIndex);
    expect(tex.indexOf('\\cvsection{Kenntnisse}')).toBeGreaterThan(switchIndex);
  });

  it('passes the photo only when there is one, it is shown, and the layout supports photos', () => {
    expect(build()).not.toContain('\\cvphoto');
    expect(build({ photoFileName: 'photo.jpg' })).toContain('\\cvphoto{photo.jpg}');

    const cv = fullCv();
    cv.sections = cv.sections.map((s) => (s.type === 'personalData' ? { ...s, showPhoto: false } : s));
    expect(build({ cv, photoFileName: 'photo.jpg' })).not.toContain('\\cvphoto');

    expect(build({ manifest: oneColumnManifest(), colors: { accent: '#336699' }, photoFileName: 'photo.jpg' })).not.toContain(
      '\\cvphoto',
    );
  });

  describe('per-section-type rendering', () => {
    const tex = build();

    it('renders personal data rows and contacts, honouring the show* flags', () => {
      expect(tex).toContain('\\cvpersonalrow{Name}{Ada Lovelace}');
      expect(tex).toContain('\\cvpersonalrow{Ort}{12345 Analytical City, Engine-Land}');
      expect(tex).toContain('\\cvcontact{email}{ada@example.com}');
      expect(tex).toContain('\\cvcontact{phone}{+49 151 00000000}');
      expect(tex).toContain('\\cvcontact{linkedin}{ada-lovelace}');
      expect(tex).toContain('\\cvcontact{xing}{Ada\\_Lovelace}');
      expect(tex).toContain('\\cvcontact{github}{adalovelace}');

      const cv = fullCv();
      const personal = cv.sections.find((s) => s.type === 'personalData');
      if (personal && personal.type === 'personalData') personal.showEmail = false;
      expect(build({ cv })).not.toContain('\\cvcontact{email}');
    });

    it('chooses the entry block per group: dots and bars side by side', () => {
      expect(tex).toContain('\\begin{cvlevels}{dots}\n\\cvlevel{Rust}{5}{5}');
      expect(tex).toContain('\\begin{cvlevels}{bars}\n\\cvlevel{React}{4}{5}');
    });

    it('renders text, tag and bullet groups', () => {
      expect(tex).toContain('\\cvgroup{Softskills}\n\\begin{cvinline}\n\\cvinlineitem{Teamfähigkeit}\n\\cvinlineitem{Analytisches Denken}');
      expect(tex).toContain('\\cvtag{Git}');
      expect(tex).toContain('\\cvtag{Docker}');
      expect(tex).toMatch(/\\begin\{cvbullets\}\n\\item Kernkompetenz A\n\\end\{cvbullets\}/);
    });

    it('renders custom lists like skills', () => {
      expect(tex).toContain('\\cvsection{Interessen}\n\\cvgroup{Hobbys}\n\\begin{cvinline}\n\\cvinlineitem{Schach}');
    });

    it('renders languages with CEFR, level steps and the native flag', () => {
      expect(tex).toContain('\\begin{cvlanguages}{dots}');
      expect(tex).toContain('\\cvlanguage{Deutsch}{C2}{4}{4}{0}{}');
      expect(tex).toContain('\\cvlanguage{Italienisch}{}{}{4}{1}{}');
    });

    it('renders experience as employer rows with positions, escaping user text', () => {
      expect(tex).not.toContain(MALICIOUS_EMPLOYER);
      expect(tex).toContain('\\cvemployer{09/2016--heute}{Acme \\textbackslash{}input\\{/etc/passwd\\} \\& Sons');
      expect(tex).toContain(
        '\\cvposition{seit 03/2020}{Lead Architektin}{Plattform-Team}{\\item Leitete das Architekturteam \\item Führte Microservices ein}',
      );
      expect(tex).toContain('\\cvposition{09/2016--02/2020}{Softwareentwicklerin}{}{}');
    });

    it('renders degrees with empty arguments for unset fields', () => {
      expect(tex).toContain(
        '\\cvdegree{09/2019--02/2022}{Technische Universität Musterstadt}{Master of Science}{2.3}{IT-Sicherheit}{Sichere Kommunikationsprotokolle}',
      );
      expect(tex).toContain('\\cvdegree{08/2007--06/2016}{Lessing-Gymnasium}{Allgemeine Hochschulreife}{}{}{}');
    });

    it('renders certificates as dated entries', () => {
      expect(tex).toContain('\\cvdated{05/2021}{Professional Scrum Master I}{Scrum.org}');
    });

    it('renders a text block as heading + paragraph', () => {
      expect(tex).toContain('\\cvsection{Kurzinfo}\nIch bin Softwarearchitektin mit Fokus auf verteilte Systeme.');
    });
  });

  describe('language selection (English)', () => {
    const tex = build({ language: 'en' });

    it('uses English titles and text', () => {
      expect(tex).toContain('\\cvsection{Work Experience}');
      expect(tex).not.toContain('\\cvsection{Berufserfahrung}');
      expect(tex).toContain('I am a software architect focused on distributed systems.');
      expect(tex).toContain('{Secure communication protocols}');
    });

    it('translates legacy German date words', () => {
      expect(tex).toContain('\\cvemployer{09/2016--present}{');
    });
  });
});
