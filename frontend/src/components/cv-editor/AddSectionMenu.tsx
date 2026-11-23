import { useState } from 'react';
import type { CvSection } from '@cartella/shared';
import { generateId } from '../../state/id.js';
import { useT } from '../../i18n/index.js';

export interface AddSectionMenuProps {
  /** Appends the newly built section to the document. The caller decides
   * where it goes (end of `doc.sections`, per the B2 acceptance criteria --
   * reordering between columns is out of scope here, see B3). */
  onAdd: (section: CvSection) => void;
}

type AddableSectionType = 'customList' | 'textBlock';

function buildSection(type: AddableSectionType, titleDe: string, titleEn: string): CvSection {
  const base = {
    id: generateId(),
    titleDe,
    titleEn,
    enabled: true,
    // No dedicated "which column" input here -- 'main' is a sensible
    // default; moving a section between columns is B3's job (drag & drop),
    // not this story's.
    column: 'main' as const,
  };

  if (type === 'customList') {
    return { ...base, type: 'customList', groups: [] };
  }
  return { ...base, type: 'textBlock', bodyDe: '', bodyEn: '' };
}

/** Lets the user add a new, freely named section (B2) -- either a
 * `customList` (structured groups/entries, like Skills) or a `textBlock`
 * (free-form text). The new section is appended immediately via `onAdd`; it
 * still needs an explicit "Save" click (in the owning page) to be
 * persisted, same as every other edit in this app. */
export default function AddSectionMenu({ onAdd }: AddSectionMenuProps) {
  const { t } = useT();
  const [type, setType] = useState<AddableSectionType>('customList');
  const [titleDe, setTitleDe] = useState('');
  const [titleEn, setTitleEn] = useState('');

  function handleAdd() {
    onAdd(buildSection(type, titleDe, titleEn));
    setTitleDe('');
    setTitleEn('');
  }

  return (
    <fieldset style={{ border: '1px dashed var(--line)', borderRadius: 6, padding: '1rem', marginBottom: '1.5rem' }}>
      <legend>{t('addSection.legend')}</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          {t('addSection.type')}
          <select value={type} onChange={(e) => setType(e.target.value as AddableSectionType)}>
            <option value="customList">{t('sectionType.customList')}</option>
            <option value="textBlock">{t('sectionType.textBlock')}</option>
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          {t('section.titleDe')}
          <input type="text" value={titleDe} onChange={(e) => setTitleDe(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          {t('section.titleEn')}
          <input type="text" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </label>
        <button type="button" onClick={handleAdd}>
          {t('addSection.add')}
        </button>
      </div>
    </fieldset>
  );
}
