import type { PersonalDataSection } from '@cartella/shared';
import SectionCard from '../SectionCard.js';
import { useT, type MessageKey } from '../../../i18n/index.js';

export interface PersonalDataSectionEditorProps {
  section: PersonalDataSection;
  onChange: (section: PersonalDataSection) => void;
  onRemove?: () => void;
}

const toggleFields: Array<{ key: keyof PersonalDataSection & `show${string}`; label: MessageKey }> = [
  { key: 'showPhoto', label: 'personalSection.showPhoto' },
  { key: 'showEmail', label: 'personalSection.showEmail' },
  { key: 'showPhone', label: 'personalSection.showPhone' },
  { key: 'showLinkedin', label: 'personalSection.showLinkedin' },
  { key: 'showXing', label: 'personalSection.showXing' },
  { key: 'showGithub', label: 'personalSection.showGithub' },
  { key: 'showLocation', label: 'personalSection.showLocation' },
];

export default function PersonalDataSectionEditor({ section, onChange, onRemove }: PersonalDataSectionEditorProps) {
  const { t } = useT();
  return (
    <SectionCard
      typeLabel={t('sectionType.personalData')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        {toggleFields.map((field) => (
          <label key={field.key} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <input
              type="checkbox"
              // showPhoto is optional: unset means shown.
              checked={section[field.key] !== false}
              onChange={(e) => onChange({ ...section, [field.key]: e.target.checked })}
            />
            {t(field.label)}
          </label>
        ))}
      </div>
    </SectionCard>
  );
}
