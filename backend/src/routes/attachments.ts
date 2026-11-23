import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { contentDispositionHeader } from '../utils/contentDisposition.js';
import { validateUuidParam } from '../middleware/validateUuidParam.js';
import {
  createAttachment,
  deleteAttachment,
  getAttachmentFile,
  listAttachments,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../services/attachmentStore.js';
import { getProfile } from '../services/profileStore.js';
import { isPdfBuffer } from '../utils/pdfValidation.js';

// Mounted at /api/profiles/:id/attachments with `{ mergeParams: true }` so
// `req.params.id` (the profile id, already validated by `validateUuidParam`
// at the mount point in app.ts) is visible to every route below.
export const attachmentsRouter = Router({ mergeParams: true });

// Express's types infer `req.params` from each route's *own* path template
// literal (e.g. `/:attachmentId` -> `{ attachmentId: string }`), which does
// not know about the parent's merged `id` param -- for a route whose own
// path has no params (like `/`), that inference silently collapses to `{}`.
// These aliases spell the merged shape out explicitly so `req.params.id` is
// never accidentally untyped.
type ProfileParams = { id: string };
type ProfileAttachmentParams = { id: string; attachmentId: string };

// memoryStorage: buffer the upload in memory first and validate it (mimetype
// header, then real PDF magic bytes) before writing anything to disk, so an
// invalid upload never gets persisted at all. `limits.fileSize` is multer's
// own enforcement, applied while the request body is still streaming in --
// not a manual check performed only after the full upload completed.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_SIZE_BYTES },
});

/** Wraps multer's callback-style middleware so a file-size overrun (surfaced
 * as a `MulterError`, not a normal request) becomes a 413 instead of falling
 * through to the app's generic error handler. */
function uploadSingleFile(req: Request<ProfileParams>, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = MAX_ATTACHMENT_SIZE_BYTES / (1024 * 1024);
      res.status(413).json({ error: `The file exceeds the maximum size of ${maxMb} MB` });
      return;
    }
    res.status(400).json({ error: 'File upload failed' });
  });
}

attachmentsRouter.post(
  '/',
  uploadSingleFile,
  async (req: Request<ProfileParams>, res: Response, next: NextFunction) => {
    try {
      const profile = await getProfile(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      // The client-supplied `mimetype` header is trivially spoofable -- this
      // is only a fast, friendlier rejection for the common "wrong file
      // type" case. The magic-byte check below is the actual security gate.
      if (file.mimetype !== 'application/pdf') {
        res.status(400).json({ error: 'Only PDF files are accepted' });
        return;
      }
      if (!isPdfBuffer(file.buffer)) {
        res.status(400).json({ error: 'The file is not a valid PDF' });
        return;
      }

      const rawLabel = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
      const attachment = await createAttachment(profile.id, {
        fileName: file.originalname,
        label: rawLabel || file.originalname,
        mimeType: file.mimetype,
        buffer: file.buffer,
      });
      res.status(201).json(attachment);
    } catch (err) {
      next(err);
    }
  },
);

attachmentsRouter.get('/', async (req: Request<ProfileParams>, res: Response, next: NextFunction) => {
  try {
    const profile = await getProfile(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const attachments = await listAttachments(profile.id);
    res.json(attachments);
  } catch (err) {
    next(err);
  }
});

attachmentsRouter.get(
  '/:attachmentId/file',
  validateUuidParam('attachmentId'),
  async (req: Request<ProfileAttachmentParams>, res: Response, next: NextFunction) => {
    try {
      const profile = await getProfile(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const result = await getAttachmentFile(profile.id, req.params.attachmentId);
      if (!result) {
        res.status(404).json({ error: 'Attachment not found' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', contentDispositionHeader(result.meta.fileName));
      res.send(result.buffer);
    } catch (err) {
      next(err);
    }
  },
);

attachmentsRouter.delete(
  '/:attachmentId',
  validateUuidParam('attachmentId'),
  async (req: Request<ProfileAttachmentParams>, res: Response, next: NextFunction) => {
    try {
      const profile = await getProfile(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const deleted = await deleteAttachment(profile.id, req.params.attachmentId);
      if (!deleted) {
        res.status(404).json({ error: 'Attachment not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);
