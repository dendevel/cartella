import type { TextBlockSection } from '@cartella/shared';
import SectionCard from '../SectionCard.js';
import { useT } from '../../../i18n/index.js';

export interface TextBlockSectionEditorProps {
  section: TextBlockSection;
  onChange: (section: TextBlockSection) => void;
  onRemove?: () => void;
}

export default function TextBlockSectionEditor({ section, onChange, onRemove }: TextBlockSectionEditorProps) {
  const { t } = useT();
  return (
    <SectionCard
      typeLabel={t('sectionType.textBlock')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          {t('common.textDe')}
          <textarea
            rows={4}
            value={section.bodyDe}
            onChange={(e) => onChange({ ...section, bodyDe: e.target.value })}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          {t('common.textEn')}
          <textarea
            rows={4}
            value={section.bodyEn}
            onChange={(e) => onChange({ ...section, bodyEn: e.target.value })}
          />
        </label>
      </div>
    </SectionCard>
  );
}
