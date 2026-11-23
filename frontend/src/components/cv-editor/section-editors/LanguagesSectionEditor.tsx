import type { LanguagesSection } from '@cartella/shared';
import SectionCard from '../SectionCard.js';
import EntryListEditor from '../EntryListEditor.js';
import { useT } from '../../../i18n/index.js';

export interface LanguagesSectionEditorProps {
  section: LanguagesSection;
  onChange: (section: LanguagesSection) => void;
  onRemove?: () => void;
}

export default function LanguagesSectionEditor({ section, onChange, onRemove }: LanguagesSectionEditorProps) {
  const { t } = useT();
  return (
    <SectionCard
      typeLabel={t('sectionType.languages')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <EntryListEditor
        entries={section.entries}
        displayStyle={section.displayStyle}
        onEntriesChange={(entries) => onChange({ ...section, entries })}
        onDisplayStyleChange={(displayStyle) => onChange({ ...section, displayStyle })}
        variant="languages"
      />
    </SectionCard>
  );
}
