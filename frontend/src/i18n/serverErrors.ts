import { t, type MessageKey } from './index.js';

// The backend's user-facing errors (uploads, PDF generation) are fixed
// English sentences. They are mapped to the matching UI message here, so
// they show up in the UI language. Technical errors ("Profile not found",
// "Invalid ...") are passed through unchanged.
const SERVER_ERRORS: Array<[RegExp, MessageKey]> = [
  [/^Could not generate the preview$/, 'server.previewFailed'],
  [/^Could not generate the document$/, 'server.documentFailed'],
  [/^No file uploaded$/, 'server.noFile'],
  [/^No photo available$/, 'server.noPhoto'],
  [/^Only PDF files are accepted$/, 'server.pdfOnly'],
  [/^Only JPEG or PNG images are accepted$/, 'server.imageOnly'],
  [/^The file is not a valid PDF$/, 'server.invalidPdf'],
  [/^File upload failed$/, 'server.uploadFailed'],
  [/^Photo upload failed$/, 'server.photoUploadFailed'],
  [/^Could not save the photo$/, 'server.photoSaveFailed'],
  [/^The file exceeds the maximum size of (?<mb>[\d.,]+) MB$/, 'server.fileTooLarge'],
  [/^The photo exceeds the maximum size of (?<mb>[\d.,]+) MB$/, 'server.photoTooLarge'],
  [/^None of the sources in this bundle could be found\.$/, 'server.emptyBundle'],
  [/^This layout is still used by an application\.$/, 'server.layoutInUse'],
];

export function localizeServerError(message: string): string {
  for (const [pattern, key] of SERVER_ERRORS) {
    const match = pattern.exec(message);
    if (match) return t(key, { mb: match.groups?.mb ?? '' });
  }
  return message;
}
