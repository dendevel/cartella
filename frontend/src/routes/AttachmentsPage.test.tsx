import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Attachment } from '@cartella/shared';
import AttachmentsPage from './AttachmentsPage.js';
import * as attachmentsApi from '../api/attachments.js';

vi.mock('../api/attachments.js');

const mockAttachment: Attachment = {
  id: 'attachment-1',
  profileId: 'profile-1',
  fileName: 'zeugnis.pdf',
  storedFileName: 'attachment-1.pdf',
  label: 'Arbeitszeugnis Acme GmbH',
  mimeType: 'application/pdf',
  sizeBytes: 1024 * 1024,
  uploadedAt: '2024-01-01T00:00:00.000Z',
};

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/attachments']}>
        <Routes>
          <Route path="/profiles/:id/attachments" element={<AttachmentsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AttachmentsPage', () => {
  beforeEach(() => {
    vi.mocked(attachmentsApi.listAttachments).mockResolvedValue([]);
    vi.mocked(attachmentsApi.uploadAttachment).mockResolvedValue(mockAttachment);
    vi.mocked(attachmentsApi.deleteAttachment).mockResolvedValue(undefined);
    vi.mocked(attachmentsApi.attachmentFileUrl).mockReturnValue(
      '/api/profiles/profile-1/attachments/attachment-1/file',
    );
  });

  it('shows an empty state when no attachments exist yet', async () => {
    renderPage();

    expect(await screen.findByText('Noch keine Anlagen hinterlegt.')).toBeInTheDocument();
  });

  it('requires a file before submitting the upload form', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Noch keine Anlagen hinterlegt.');

    await user.click(screen.getByRole('button', { name: 'Hochladen' }));

    expect(await screen.findByText('Bitte eine PDF-Datei auswählen.')).toBeInTheDocument();
    expect(attachmentsApi.uploadAttachment).not.toHaveBeenCalled();
  });

  it('uploads the selected file with the given label', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Noch keine Anlagen hinterlegt.');

    const file = new File(['%PDF-1.4'], 'zeugnis.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByLabelText('Datei (PDF, max. 10 MB)'), file);
    await user.type(screen.getByLabelText('Bezeichnung (optional)'), 'Arbeitszeugnis Acme GmbH');
    await user.click(screen.getByRole('button', { name: 'Hochladen' }));

    await waitFor(() => expect(attachmentsApi.uploadAttachment).toHaveBeenCalledTimes(1));
    expect(attachmentsApi.uploadAttachment).toHaveBeenCalledWith('profile-1', file, 'Arbeitszeugnis Acme GmbH');
  });

  it('lists uploaded attachments with a delete action', async () => {
    vi.mocked(attachmentsApi.listAttachments).mockResolvedValue([mockAttachment]);
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Arbeitszeugnis Acme GmbH')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    await waitFor(() => expect(attachmentsApi.deleteAttachment).toHaveBeenCalledWith('profile-1', 'attachment-1'));
  });
});
