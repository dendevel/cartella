import type { CustomListSection, EntryGroup } from '@cartella/shared';
import SortableList from '../SortableList.js';
import SectionCard from '../SectionCard.js';
import EntryListEditor from '../EntryListEditor.js';
import { generateId } from '../../../state/id.js';
import { useT } from '../../../i18n/index.js';

export interface CustomListSectionEditorProps {
  section: CustomListSection;
  onChange: (section: CustomListSection) => void;
  onRemove?: () => void;
}

/** Editor for user-authored "free" sections (B2) -- structurally identical to
 * `SkillsSectionEditor` (both are just `EntryGroup[]` edited via the shared
 * `EntryListEditor`), the difference is purely which `CvSectionType` it's
 * attached to and that its title is user-chosen instead of fixed. */
export default function CustomListSectionEditor({ section, onChange, onRemove }: CustomListSectionEditorProps) {
  const { t } = useT();
  function updateGroup(index: number, patch: Partial<EntryGroup>) {
    const groups = section.groups.slice();
    groups[index] = { ...groups[index], ...patch };
    onChange({ ...section, groups });
  }

  function removeGroup(index: number) {
    onChange({ ...section, groups: section.groups.filter((_, i) => i !== index) });
  }

  function addGroup() {
    const group: EntryGroup = {
      id: generateId(),
      titleDe: '',
      titleEn: '',
      displayStyle: 'text',
      entries: [],
    };
    onChange({ ...section, groups: [...section.groups, group] });
  }

  return (
    <SectionCard
      typeLabel={t('sectionType.customList')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <SortableList
        items={section.groups}
        onReorder={(groups) => onChange({ ...section, groups })}
        itemLabel={(group) => t('common.moveItem', { name: group.titleDe || group.titleEn || t('group.fallback') })}
        renderItem={(group, index, handle) => (
          <fieldset key={group.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.75rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              {handle}
              <input
                type="text"
                placeholder={t('group.titleDe')}
                value={group.titleDe}
                onChange={(e) => updateGroup(index, { titleDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('group.titleEn')}
                value={group.titleEn}
                onChange={(e) => updateGroup(index, { titleEn: e.target.value })}
              />
              <button type="button" className="btn-danger" onClick={() => removeGroup(index)}>
                {t('group.remove')}
              </button>
            </div>

            <EntryListEditor
              entries={group.entries}
              displayStyle={group.displayStyle}
              onEntriesChange={(entries) => updateGroup(index, { entries })}
              onDisplayStyleChange={(displayStyle) => updateGroup(index, { displayStyle })}
            />
          </fieldset>
        )}
      />

      <button type="button" onClick={addGroup}>
        {t('group.add')}
      </button>
    </SectionCard>
  );
}
