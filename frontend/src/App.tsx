import { BrowserRouter, Route, Routes } from 'react-router-dom';
import ProfileListPage from './routes/ProfileListPage.js';
import NewProfilePage from './routes/NewProfilePage.js';
import CvEditorPage from './routes/CvEditorPage.js';
import NewApplicationPage from './routes/NewApplicationPage.js';
import ApplicationListPage from './routes/ApplicationListPage.js';
import ApplicationDetailPage from './routes/ApplicationDetailPage.js';
import CoverLetterEditorPage from './routes/CoverLetterEditorPage.js';
import ApplicationCvEditorPage from './routes/ApplicationCvEditorPage.js';
import AttachmentsPage from './routes/AttachmentsPage.js';
import DocumentsOverviewPage from './routes/DocumentsOverviewPage.js';
import ThemeManagerPage from './routes/ThemeManagerPage.js';
import AppearancePage from './routes/AppearancePage.js';
import AppShell from './components/layout/AppShell.js';
import { useUiLanguage } from './i18n/index.js';

export default function App() {
  // Subscribing here re-renders the whole tree when the UI language changes,
  // so texts read via the non-hook `t()` (helpers, dialogs) update too.
  useUiLanguage();
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<ProfileListPage />} />
          <Route path="/profiles/new" element={<NewProfilePage />} />
          <Route path="/profiles/:id/cv" element={<CvEditorPage />} />
          <Route path="/profiles/:id/applications" element={<ApplicationListPage />} />
          <Route path="/profiles/:id/applications/new" element={<NewApplicationPage />} />
          <Route path="/profiles/:id/applications/:applicationId" element={<ApplicationDetailPage />} />
          <Route
            path="/profiles/:id/applications/:applicationId/cover-letter"
            element={<CoverLetterEditorPage />}
          />
          <Route
            path="/profiles/:id/applications/:applicationId/cv"
            element={<ApplicationCvEditorPage />}
          />
          <Route
            path="/profiles/:id/applications/:applicationId/documents"
            element={<DocumentsOverviewPage />}
          />
          <Route path="/profiles/:id/attachments" element={<AttachmentsPage />} />
          <Route path="/themes" element={<ThemeManagerPage />} />
          <Route path="/appearance" element={<AppearancePage />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
