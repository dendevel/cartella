// Escapes a plain string so it can be safely interpolated into generated
// LaTeX source. MUST be applied to every user-supplied string (CV text,
// names, employer names, notes, bullet points, etc.) before it is placed
// into a `.tex` file -- this is the app's only defense against a piece of
// free text like `Acme \input{/etc/passwd}` or `Acme $\evilcommand$` being
// interpreted as LaTeX code instead of literal text.
//
// Do NOT run this over LaTeX structural code that the generator itself
// writes (macro calls, environments) -- only over the free-text arguments
// interpolated into it.
//
// The character set below is the standard list of LaTeX special characters
// (see e.g. the CTAN `latexescape`/`pandoc` escaping tables): backslash
// itself, and the nine characters TeX treats as "active"/reserved at the
// catcode level: { } $ & # _ % ~ ^.
const ESCAPE_MAP: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  $: '\\$',
  '&': '\\&',
  '#': '\\#',
  _: '\\_',
  '%': '\\%',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

// Matches each special character exactly once against the *original*
// string. Using a single `replace` with a callback (rather than chained
// `replace` calls, one special char at a time) is essential: a chained
// approach would re-scan text that a previous step just inserted (e.g. the
// backslash inside `\textbackslash{}` from escaping a literal `\`) and
// mangle it further. `String.prototype.replace` with a global regex only
// ever matches against the input as it was when the call started, so
// escaped replacement text is never re-processed.
const SPECIAL_CHARS_RE = /[\\{}$&#_%~^]/g;

/** Escapes `input` so every character is rendered as itself by LaTeX,
 * never interpreted as a command, math-mode toggle, comment, etc. */
export function texEscape(input: string): string {
  return input.replace(SPECIAL_CHARS_RE, (ch) => ESCAPE_MAP[ch] ?? ch);
}
