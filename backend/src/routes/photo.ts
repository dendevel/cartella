import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { deletePhoto, detectPhotoFormat, getPhoto, MAX_PHOTO_SIZE_BYTES, savePhoto } from '../services/photoStore.js';
import { getProfile } from '../services/profileStore.js';

// Mounted at /api/profiles/:id/photo with `{ mergeParams: true }`; the
// profile id is already UUID-validated at the mount point in app.ts. Same
// upload pattern as attachments.ts: buffer in memory, validate the magic
// bytes, only then persist.
export const photoRouter = Router({ mergeParams: true });

type ProfileParams = { id: string };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE_BYTES },
});

function uploadSingleFile(req: Request<ProfileParams>, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = MAX_PHOTO_SIZE_BYTES / (1024 * 1024);
      res.status(413).json({ error: `The photo exceeds the maximum size of ${maxMb} MB` });
      return;
    }
    res.status(400).json({ error: 'Photo upload failed' });
  });
}

photoRouter.put('/', uploadSingleFile, async (req: Request<ProfileParams>, res: Response, next: NextFunction) => {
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
    // The magic bytes are the actual gate; the client's mimetype is ignored.
    if (!detectPhotoFormat(file.buffer)) {
      res.status(400).json({ error: 'Only JPEG or PNG images are accepted' });
      return;
    }
    const photo = await savePhoto(profile.id, file.buffer);
    if (!photo) {
      res.status(400).json({ error: 'Could not save the photo' });
      return;
    }
    res.status(200).json({ format: photo.format });
  } catch (err) {
    next(err);
  }
});

photoRouter.get('/', async (req: Request<ProfileParams>, res: Response, next: NextFunction) => {
  try {
    const photo = await getPhoto(req.params.id);
    if (!photo) {
      res.status(404).json({ error: 'No photo available' });
      return;
    }
    res.setHeader('Content-Type', photo.mimeType);
    // Photos are replaced in place under the same URL -- never cache stale ones.
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(photo.filePath);
  } catch (err) {
    next(err);
  }
});

photoRouter.delete('/', async (req: Request<ProfileParams>, res: Response, next: NextFunction) => {
  try {
    const profile = await getProfile(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    if (!(await deletePhoto(profile.id))) {
      res.status(404).json({ error: 'No photo available' });
      return;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
