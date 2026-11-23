import { describe, expect, it } from 'vitest';
import type { CoverLetter } from '@cartella/shared';
import { buildCoverLetterTex } from '../layouts/texDocument.js';
import { minimalProfile, sampleThemeColors } from './fixtures/cvFixtures.js';
import { classicManifest, oneColumnManifest } from './fixtures/layoutFixtures.js';

// Pure string tests for (Profile, CoverLetter) -> main.tex in the layout
// interface vocabulary; no latexmk here (see renderCoverLetter.test.ts).

const MALICIOUS_COMPANY = 'Acme \\input{/etc/passwd} & Sons {$evil$} #1 100% ~x^y_z GmbH';

function minimalCoverLetter(): CoverLetter {
  return {
    recipientCompany: 'Acme GmbH',
    subject: 'Bewerbung als Softwareentwicklerin',
    salutation: 'Sehr geehrte Damen und Herren,',
    paragraphs: [],
    closing: 'Mit freundlichen Grüßen',
  };
}

function fullCoverLetter(): CoverLetter {
  return {
    recipientCompany: MALICIOUS_COMPANY,
    recipientDepartment: 'Personalabteilung & Recruiting',
    recipientStreet: 'Hauptstraße 1',
    recipientPostalCode: '69120',
    recipientCity: 'Heidelberg',
    recipientCountry: 'Deutschland',
    subject: 'Bewerbung als Software Engineer -- 100% \\Remote',
    salutation: 'Sehr geehrtes Team,',
    paragraphs: ['Erster Absatz mit $mathmode$ & Sonderzeichen.', 'Zweiter Absatz # 2.'],
    closing: 'Mit freundlichen Grüßen',
    enclosuresLine: 'Anlage: Lebenslauf & Zeugnisse',
    ps: 'Ich freue mich auf ein Gespräch % gerne auch telefonisch.',
  };
}

function fullProfileWithAddress() {
  const profile = minimalProfile();
  profile.personalData = {
    firstName: 'A&a',
    lastName: 'L\\ovelace',
    addressLine1: 'Turing Street 1',
    postalCode: '12345',
    city: 'Analytical City',
    country: 'Engine-Land',
    email: 'ada@example.com',
    phone: '+49 151 00000000',
  };
  return profile;
}

const manifest = classicManifest();

function build(overrides: Partial<Parameters<typeof buildCoverLetterTex>[0]> = {}): string {
  return buildCoverLetterTex({
    manifest,
    profile: fullProfileWithAddress(),
    coverLetter: fullCoverLetter(),
    language: 'de',
    colors: sampleThemeColors(),
    ...overrides,
  });
}

describe('buildCoverLetterTex', () => {
  it('rejects an invalid hex color', () => {
    const colors = { ...sampleThemeColors(), header: 'evil}{HTML}{FFFFFF}\\input{/etc/passwd' };
    expect(() => build({ colors })).toThrow(/Invalid hex color/);
  });

  it("loads the layout's letter class with the babel language and the colour slots", () => {
    const tex = build({ profile: minimalProfile(), coverLetter: minimalCoverLetter() });
    expect(tex.startsWith('\\documentclass[ngerman]{cartella-classic-letter}')).toBe(true);
    expect(tex).toContain('\\definecolor{cartella-header}{HTML}{123456}');
    expect(build({ language: 'en' })).toContain('\\documentclass[english]{cartella-classic-letter}');
  });

  it('refuses a layout without a cover letter (the caller falls back to the default layout)', () => {
    expect(() => build({ manifest: oneColumnManifest(), colors: { accent: '#336699' } })).toThrow(/no cover letter/);
  });

  it('sets the name and the title in the target language', () => {
    const de = build();
    expect(de).toContain('\\cvname{A\\&a}{L\\textbackslash{}ovelace}');
    expect(de).toContain('\\cvdocumenttitle{Anschreiben}');
    expect(build({ language: 'en' })).toContain('\\cvdocumenttitle{Cover Letter}');
  });

  it('passes sender, contacts, recipient, place and subject, all escaped', () => {
    const tex = build();
    expect(tex).toContain('\\lettersender{Turing Street 1 \\\\ 12345 Analytical City}');
    expect(tex).toContain('\\lettercontact{email}{ada@example.com}');
    expect(tex).toContain('\\lettercontact{phone}{+49 151 00000000}');
    expect(tex).not.toContain(MALICIOUS_COMPANY);
    expect(tex).toContain(
      '\\letterrecipient{Acme \\textbackslash{}input\\{/etc/passwd\\} \\& Sons \\{\\$evil\\$\\} \\#1 100\\% \\textasciitilde{}x\\textasciicircum{}y\\_z GmbH \\\\ Personalabteilung \\& Recruiting \\\\ Hauptstraße 1 \\\\ 69120 Heidelberg \\\\ Deutschland}',
    );
    expect(tex).toContain('\\letterplace{Analytical City}');
    expect(tex).toContain('\\lettersubject{Bewerbung als Software Engineer -- 100\\% \\textbackslash{}Remote}');
  });

  it('leaves out unset optional lines', () => {
    const tex = build({ profile: minimalProfile(), coverLetter: minimalCoverLetter() });
    expect(tex).toContain('\\letterrecipient{Acme GmbH}');
    expect(tex).not.toContain('\\lettercontact');
    expect(tex).not.toContain('\\letterenclosures');
    expect(tex).not.toContain('\\letterps');
  });

  it('writes the letter body: salutation, escaped paragraphs, closing with full name, trailer', () => {
    const tex = build();
    expect(tex).toContain('\\begin{cvletter}{Sehr geehrtes Team,}');
    expect(tex).toContain('Erster Absatz mit \\$mathmode\\$ \\& Sonderzeichen.\n\nZweiter Absatz \\# 2.');
    expect(tex).toContain('\\letterclosing{Mit freundlichen Grüßen}{A\\&a L\\textbackslash{}ovelace}');
    expect(tex).toContain('\\letterenclosures{Anlage: Lebenslauf \\& Zeugnisse}');
    expect(tex).toContain('\\letterps{Ich freue mich auf ein Gespräch \\% gerne auch telefonisch.}');
    expect(tex.indexOf('\\letterclosing')).toBeLessThan(tex.indexOf('\\end{cvletter}'));
  });
});
