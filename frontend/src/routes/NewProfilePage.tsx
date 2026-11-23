import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { PersonalData } from '@cartella/shared';
import PersonalDataForm from '../components/profile/PersonalDataForm.js';
import { createProfile } from '../api/profiles.js';
import { useT } from '../i18n/index.js';

export default function NewProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useT();

  const mutation = useMutation({
    mutationFn: (personalData: PersonalData) => createProfile(personalData),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      navigate('/');
    },
  });

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>{t('newProfile.title')}</h2>
          <p>{t('newProfile.intro')}</p>
        </div>
      </div>
      <div className="form-card">
        <PersonalDataForm
          onSave={async (personalData) => {
            await mutation.mutateAsync(personalData);
          }}
        />
      </div>
    </section>
  );
}
