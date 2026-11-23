import { useState } from 'react';
import type { FormEvent } from 'react';
import type { PersonalData } from '@cartella/shared';
import { useT, type MessageKey } from '../../i18n/index.js';

const emptyPersonalData: PersonalData = {
  firstName: '',
  lastName: '',
  addressLine1: '',
  postalCode: '',
  city: '',
  country: '',
  email: '',
  phone: '',
  linkedin: '',
  xing: '',
  github: '',
};

export interface PersonalDataFormProps {
  initialValue?: PersonalData;
  submitLabel?: string;
  onSave: (personalData: PersonalData) => void | Promise<void>;
}

type FieldKey = Exclude<keyof PersonalData, 'photoPath'>;

const fieldGroups: Array<{ legend: MessageKey; fields: Array<{ key: FieldKey; label: MessageKey; required?: boolean; wide?: boolean }> }> = [
  {
    legend: 'personal.group.name',
    fields: [
      { key: 'firstName', label: 'personal.firstName', required: true },
      { key: 'lastName', label: 'personal.lastName', required: true },
    ],
  },
  {
    legend: 'personal.group.address',
    fields: [
      { key: 'addressLine1', label: 'personal.addressLine1', wide: true },
      { key: 'postalCode', label: 'personal.postalCode' },
      { key: 'city', label: 'personal.city' },
      { key: 'country', label: 'personal.country' },
    ],
  },
  {
    legend: 'personal.group.contact',
    fields: [
      { key: 'email', label: 'personal.email', wide: true },
      { key: 'phone', label: 'personal.phone' },
      { key: 'linkedin', label: 'personal.linkedin' },
      { key: 'xing', label: 'personal.xing' },
      { key: 'github', label: 'personal.github' },
    ],
  },
];

export default function PersonalDataForm({
  initialValue,
  submitLabel,
  onSave,
}: PersonalDataFormProps) {
  const { t } = useT();
  const [values, setValues] = useState<PersonalData>(initialValue ?? emptyPersonalData);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function updateField(key: FieldKey, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!values.firstName.trim() || !values.lastName.trim()) {
      setError(t('personal.nameRequired'));
      return;
    }

    setIsSaving(true);
    try {
      await onSave(values);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('personal.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="form-grid">
        {fieldGroups.map((group) => (
          <fieldset key={group.legend}>
            <legend>{t(group.legend)}</legend>
            <div className="field-grid">
              {group.fields.map((field) => (
                <div key={field.key} className={field.wide ? 'field wide' : 'field'}>
                  <label htmlFor={field.key}>
                    {t(field.label)}
                    {field.required ? ' *' : ''}
                  </label>
                  <input
                    id={field.key}
                    type="text"
                    value={values[field.key] ?? ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    required={field.required}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="form-actions">
        <button type="submit" disabled={isSaving}>
          {isSaving ? t('common.saving') : (submitLabel ?? t('personal.saveProfile'))}
        </button>
      </div>
    </form>
  );
}
