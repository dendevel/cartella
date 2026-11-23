/** Builds a `Content-Disposition` header value from a client- or
 * user-supplied, otherwise-untrusted filename: strips CR/LF (HTTP header
 * injection) and quotes, and adds an RFC 5987 `filename*` fallback so
 * non-ASCII names still round-trip correctly.
 *
 * Extracted from routes/attachments.ts (D1) so the F4 PDF-export routes can
 * reuse the exact same sanitization instead of re-implementing it. Defaults
 * to `inline` (attachments.ts's original behaviour -- opening a PDF in a new
 * tab); export routes pass `attachment` so the browser triggers a native
 * download using `outputFileName` (F3). */
export function contentDispositionHeader(
  fileName: string,
  disposition: 'inline' | 'attachment' = 'inline',
): string {
  const asciiSafe = fileName.replace(/[\r\n"]/g, '_');
  return `${disposition}; filename="${asciiSafe}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
