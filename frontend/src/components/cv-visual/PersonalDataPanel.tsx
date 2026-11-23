import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PersonalData, Profile } from '@cartella/shared';
import { deletePhoto, uploadPhoto } from '../../api/photo.js';
import { updatePersonalData } from '../../api/profiles.js';
import PersonalDataForm from '../profile/PersonalDataForm.js';
import { useT } from '../../i18n/index.js';

export interface PersonalDataPanelProps {
  profileId: string;
  personalData: PersonalData;
  hasPhoto: boolean;
  /** Called after a photo upload/removal so the preview can refetch it. */
  onPhotoChanged: () => void;
  /** "Show photo" of this CV's personal-data section; the checkbox is
   * left out when the CV has no such section. */
  showPhoto?: boolean;
  onShowPhotoChange?: (show: boolean) => void;
}

/** Edits the profile's personal data and photo. Unlike CV sections, both
 * belong to the *profile* (shared by every application), so they are saved
 * directly here instead of via the CV editor's own "Save". */
export default function PersonalDataPanel({
  profileId,
  personalData,
  hasPhoto,
  onPhotoChanged,
  showPhoto,
  onShowPhotoChange,
}: PersonalDataPanelProps) {
  const queryClient = useQueryClient();
  const { t } = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const [savedMessage, setSavedMessage] = useState(false);

  const photoMutation = useMutation({
    mutationFn: (file: File | null) => (file ? uploadPhoto(profileId, file) : deletePhoto(profileId)),
    onSuccess: () => {
      if (fileInput.current) fileInput.current.value = '';
      onPhotoChanged();
    },
  });

  return (
    <div>
      <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: '0.9em' }}>
        {t('personalPanel.intro')}
      </p>

      <fieldset style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '1rem', marginBottom: '1.5rem' }}>
        <legend>{t('personalPanel.photo')}</legend>
        {onShowPhotoChange && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.75rem', fontWeight: 600 }}>
            <input type="checkbox" checked={showPhoto !== false} onChange={(e) => onShowPhotoChange(e.target.checked)} />
            {t('personalPanel.showPhoto')}
            <span style={{ fontWeight: 400, color: 'var(--muted)', fontSize: '0.85em' }}>{t('personalPanel.appliedOnSave')}</span>
          </label>
        )}
        <p style={{ marginTop: 0, fontSize: '0.9em' }}>
          {hasPhoto ? t('personalPanel.hasPhoto') : t('personalPanel.noPhoto')} {t('personalPanel.photoHint')}
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png"
          aria-label={t('personalPanel.choosePhoto')}
          disabled={photoMutation.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) photoMutation.mutate(file);
          }}
        />
        {hasPhoto && (
          <button
            type="button"
            style={{ marginLeft: '0.5rem' }}
            disabled={photoMutation.isPending}
            onClick={() => photoMutation.mutate(null)}
          >
            {t('personalPanel.removePhoto')}
          </button>
        )}
        {photoMutation.isPending && <p>{t('common.uploading')}</p>}
        {photoMutation.isError && (
          <p style={{ color: 'var(--danger)' }}>
            {photoMutation.error instanceof Error ? photoMutation.error.message : t('personalPanel.uploadFailed')}
          </p>
        )}
      </fieldset>

      <PersonalDataForm
        // Remount on external changes so the form never shows stale values.
        key={JSON.stringify(personalData)}
        initialValue={personalData}
        submitLabel={t('personalPanel.save')}
        onSave={async (next) => {
          setSavedMessage(false);
          const updated = await updatePersonalData(profileId, next);
          queryClient.setQueryData(['profile', profileId], (prev: Profile | undefined) =>
            prev ? { ...prev, personalData: updated.personalData, displayName: updated.displayName } : updated,
          );
          await queryClient.invalidateQueries({ queryKey: ['profiles'] });
          setSavedMessage(true);
        }}
      />
      {savedMessage && <p style={{ color: 'var(--success)' }}>{t('personalPanel.saved')}</p>}
    </div>
  );
}
