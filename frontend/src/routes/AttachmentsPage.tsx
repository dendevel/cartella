import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { attachmentFileUrl, deleteAttachment, listAttachments, uploadAttachment } from '../api/attachments.js';
import { useT } from '../i18n/index.js';

function formatDate(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleDateString(locale);
  } catch {
    return iso;
  }
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AttachmentsPage() {
  const { id } = useParams<{ id: string }>();
  const profileId = id!;
  const queryClient = useQueryClient();
  const { t, locale } = useT();

  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const attachmentsQueryKey = ['attachments', profileId];

  const { data, isLoading, isError, error } = useQuery({
    queryKey: attachmentsQueryKey,
    queryFn: () => listAttachments(profileId),
  });

  const uploadMutation = useMutation({
    mutationFn: () => uploadAttachment(profileId, file!, label),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attachmentsQueryKey });
      setFile(null);
      setLabel('');
      const input = document.getElementById('attachment-file-input') as HTMLInputElement | null;
      if (input) input.value = '';
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (attachmentId: string) => deleteAttachment(profileId, attachmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attachmentsQueryKey });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!file) {
      setFormError(t('attachments.chooseFile'));
      return;
    }
    uploadMutation.mutate();
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>{t('nav.attachments')}</h2>
          <p>{t('attachments.intro')}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="form-card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 24px', alignItems: 'flex-end' }}>
          <div className="field">
            <label htmlFor="attachment-file-input">{t('attachments.file')}</label>
            <input
              id="attachment-file-input"
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="field" style={{ flex: '1 1 18rem' }}>
            <label htmlFor="attachment-label-input">{t('attachments.label')}</label>
            <input
              id="attachment-label-input"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('attachments.labelPlaceholder')}
            />
          </div>
          <button type="submit" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? t('common.uploading') : t('attachments.upload')}
          </button>
        </div>
        {formError && <p className="form-error">{formError}</p>}
        {uploadMutation.isError && (
          <p className="form-error">
            {uploadMutation.error instanceof Error ? uploadMutation.error.message : t('attachments.uploadFailed')}
          </p>
        )}
      </form>

      {isLoading && <p>{t('attachments.loading')}</p>}
      {isError && (
        <p style={{ color: 'var(--danger)' }}>
          {error instanceof Error ? error.message : t('attachments.loadFailed')}
        </p>
      )}

      {data && data.length === 0 && <p>{t('attachments.empty')}</p>}

      {data && data.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {data.map((attachment) => (
            <li key={attachment.id} className="list-card">
              <div className="grow">
                <strong>{attachment.label}</strong>
                <br />
                <small>
                  {t('attachments.uploadedOn', { date: formatDate(attachment.uploadedAt, locale) })} · {formatSize(attachment.sizeBytes)}
                </small>
              </div>
              <a href={attachmentFileUrl(profileId, attachment.id)} target="_blank" rel="noreferrer">
                {t('attachments.view')}
              </a>
              <button type="button" className="btn-danger" onClick={() => deleteMutation.mutate(attachment.id)}>
                {t('common.delete')}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p>
        <Link to="/">{t('common.backToProfiles')}</Link>
      </p>
    </section>
  );
}
