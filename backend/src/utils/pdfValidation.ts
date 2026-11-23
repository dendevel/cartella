const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');

/**
 * Validates the actual file content rather than trusting the client-supplied
 * `mimetype` header, which is trivially spoofable by any HTTP client. Real
 * PDF files begin with the literal ASCII bytes `%PDF-`. This is a cheap,
 * well-known sniff (not a full PDF parse) but is exactly the kind of
 * "checks what's actually on disk" gate the upload security requirements
 * call for.
 */
export function isPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < PDF_MAGIC.length) return false;
  return buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
}
