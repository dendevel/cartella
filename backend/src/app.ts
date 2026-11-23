import express from 'express';
import { attachmentsRouter } from './routes/attachments.js';
import { layoutsRouter } from './routes/layouts.js';
import { photoRouter } from './routes/photo.js';
import { themesRouter } from './routes/themes.js';
import { validateUuidParam } from './middleware/validateUuidParam.js';
import { profilesRouter } from './routes/profiles.js';

export const app = express();

// No CORS middleware: the frontend is always same-origin (Vite's dev proxy,
// or served by `startServer` in the desktop app). Allowing any origin would
// let every web page open in the user's browser read the local API.
// 1 MB instead of the 100 KB default: a full CV document (sent as a whole on
// save and for the PDF preview) can outgrow the default with long texts.
app.use(express.json({ limit: '1mb' }));
// Uploaded/generated binary files (PDFs today, more file-serving endpoints
// likely in later epics) are served with their real Content-Type, but never
// rely on the browser to trust that alone -- block MIME-sniffing so a
// crafted file can't get reinterpreted as something else (e.g. HTML) by a
// browser/proxy that ignores the declared type.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/profiles', profilesRouter);
// E1: read-only registry of available layouts/themes, backing `LayoutPicker`
// on the frontend and the theme validation in `POST .../applications` below.
app.use('/api/layouts', layoutsRouter);
// E2: theme CRUD (duplicate/edit/delete a *custom* theme) for a specific
// layout -- kept as its own router (rather than folded into `layoutsRouter`)
// since it needs the extra `:layoutId` path segment and its own
// `{ mergeParams: true }`, same rationale as `attachmentsRouter` below.
app.use('/api/layouts/:layoutId/themes', themesRouter);
// Mounted separately (rather than folded into profilesRouter) because it
// needs multer's multipart handling, which none of the other profile routes
// use. `validateUuidParam('id')` runs here, at the mount point, so it
// applies to the whole sub-router (see `{ mergeParams: true }` there).
app.use('/api/profiles/:id/attachments', validateUuidParam('id'), attachmentsRouter);
// Profile photo (one per profile), multipart like attachments.
app.use('/api/profiles/:id/photo', validateUuidParam('id'), photoRouter);
