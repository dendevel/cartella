import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Attachment, CertificatesSection } from '@cartella/shared';
import CertificatesSectionEditor from './CertificatesSectionEditor.js';
import * as attachmentsApi from '../../../api/attachments.js';

vi.mock('../../../api/attachments.js');

const mockAttachment: Attachment = {
  id: 'attachment-1',
  profileId: 'profile-1',
  fileName: 'zeugnis.pdf',
  storedFileName: 'attachment-1.pdf',
  label: 'Arbeitszeugnis Acme GmbH',
  mimeType: 'application/pdf',
  sizeBytes: 1024,
  uploadedAt: '2024-01-01T00:00:00.000Z',
};

const section: CertificatesSection = {
  id: 'sec-1',
  type: 'certificates',
  titleDe: 'Zertifikate',
  titleEn: 'Certificates',
  enabled: true,
  column: 'sidebar',
  entries: [{ id: 'entry-1', date: '2024', titleDe: 'Zeugnis', titleEn: 'Certificate' }],
};

function renderEditor(onChange: (section: CertificatesSection) => void) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <CertificatesSectionEditor profileId="profile-1" section={section} onChange={onChange} />
    </QueryClientProvider>,
  );
}

describe('CertificatesSectionEditor', () => {
  beforeEach(() => {
    vi.mocked(attachmentsApi.listAttachments).mockResolvedValue([mockAttachment]);
  });

  it('lets a certificate entry link to one of the profile attachments', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderEditor(onChange);

    await screen.findByRole('option', { name: mockAttachment.label });
    const select = screen.getByRole('combobox', { name: /Anlage/ });
    await user.selectOptions(select, mockAttachment.label);

    expect(onChange).toHaveBeenCalledWith({
      ...section,
      entries: [{ ...section.entries[0], attachmentId: mockAttachment.id }],
    });
  });

  it('clears the link when "Keine" is selected again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const linkedSection: CertificatesSection = {
      ...section,
      entries: [{ ...section.entries[0], attachmentId: mockAttachment.id }],
    };

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <CertificatesSectionEditor profileId="profile-1" section={linkedSection} onChange={onChange} />
      </QueryClientProvider>,
    );

    const select = await screen.findByRole('combobox', { name: /Anlage/ });
    await user.selectOptions(select, 'Keine');

    expect(onChange).toHaveBeenCalledWith({
      ...linkedSection,
      entries: [{ ...section.entries[0], attachmentId: undefined }],
    });
  });
});
