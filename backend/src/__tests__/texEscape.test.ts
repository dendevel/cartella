import { describe, expect, it } from 'vitest';
import { texEscape } from '../utils/texEscape.js';

describe('texEscape', () => {
  it('leaves plain text without special characters untouched', () => {
    expect(texEscape('Acme Corp GmbH')).toBe('Acme Corp GmbH');
    expect(texEscape('Senior Software Engineer')).toBe('Senior Software Engineer');
  });

  it.each([
    ['\\', '\\textbackslash{}'],
    ['{', '\\{'],
    ['}', '\\}'],
    ['$', '\\$'],
    ['&', '\\&'],
    ['#', '\\#'],
    ['_', '\\_'],
    ['%', '\\%'],
    ['~', '\\textasciitilde{}'],
    ['^', '\\textasciicircum{}'],
  ])('escapes a lone %j', (raw, expected) => {
    expect(texEscape(raw)).toBe(expected);
  });

  it('escapes every special character in a mixed string, each exactly once', () => {
    const input = 'a\\b{c}d$e&f#g_h%i~j^k';
    const expected =
      'a\\textbackslash{}b\\{c\\}d\\$e\\&f\\#g\\_h\\%i\\textasciitilde{}j\\textasciicircum{}k';
    expect(texEscape(input)).toBe(expected);
  });

  it('does not re-process replacement text (backslash-then-brace does not double-escape)', () => {
    // A naive chain of sequential .replace() calls (backslash first, then
    // brace) would re-scan the braces just inserted by the backslash
    // replacement (`\textbackslash{}`) and escape those too. A correct
    // single-pass implementation must not do that.
    expect(texEscape('\\{')).toBe('\\textbackslash{}\\{');
    expect(texEscape('\\}')).toBe('\\textbackslash{}\\}');
  });

  it('neutralizes a LaTeX \\input injection attempt via a free-text field', () => {
    const malicious = 'Acme \\input{/etc/passwd}';
    const escaped = texEscape(malicious);
    expect(escaped).toBe('Acme \\textbackslash{}input\\{/etc/passwd\\}');
    // The literal sequence "\input{" (a real LaTeX command invocation) must
    // not survive escaping.
    expect(escaped).not.toContain('\\input{');
  });

  it('neutralizes a math-mode/command injection attempt', () => {
    const malicious = 'Acme $\\evilcommand$';
    const escaped = texEscape(malicious);
    expect(escaped).toBe('Acme \\$\\textbackslash{}evilcommand\\$');
    expect(escaped).not.toMatch(/(?<!\\)\$/); // no bare, unescaped '$' left
  });

  it('neutralizes an attempt to close the current tex group and inject new commands', () => {
    const malicious = '}\\end{document}\\begin{verbatim}';
    const escaped = texEscape(malicious);
    expect(escaped).not.toContain('}\\end');
    expect(escaped).toBe(
      '\\}\\textbackslash{}end\\{document\\}\\textbackslash{}begin\\{verbatim\\}',
    );
  });

  it('neutralizes a comment-injection attempt via %', () => {
    const malicious = 'Note % rest of line is now a comment';
    expect(texEscape(malicious)).toBe('Note \\% rest of line is now a comment');
  });

  it('handles the empty string', () => {
    expect(texEscape('')).toBe('');
  });

  it('leaves unicode text (e.g. German umlauts) untouched', () => {
    expect(texEscape('Prüfungsordnung für Softwarearchitekten')).toBe(
      'Prüfungsordnung für Softwarearchitekten',
    );
  });
});
