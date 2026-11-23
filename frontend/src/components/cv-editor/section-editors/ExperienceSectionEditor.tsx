import type { ExperienceEntry, ExperiencePosition, ExperienceSection } from '@cartella/shared';
import PeriodFields from '../PeriodFields.js';
import SortableList from '../SortableList.js';
import SectionCard from '../SectionCard.js';
import { generateId } from '../../../state/id.js';
import { useT } from '../../../i18n/index.js';

export interface ExperienceSectionEditorProps {
  section: ExperienceSection;
  onChange: (section: ExperienceSection) => void;
  onRemove?: () => void;
}

function bulletsToText(bullets: string[]): string {
  return bullets.join('\n');
}

function textToBullets(text: string): string[] {
  // ''.split('\n') is ['']; an empty textarea must round-trip to no
  // bullets, not one empty bullet.
  return text === '' ? [] : text.split('\n');
}

export default function ExperienceSectionEditor({ section, onChange, onRemove }: ExperienceSectionEditorProps) {
  const { t } = useT();
  function updateEntry(index: number, patch: Partial<ExperienceEntry>) {
    const entries = section.entries.slice();
    entries[index] = { ...entries[index], ...patch };
    onChange({ ...section, entries });
  }

  function removeEntry(index: number) {
    onChange({ ...section, entries: section.entries.filter((_, i) => i !== index) });
  }

  function addEntry() {
    const entry: ExperienceEntry = {
      id: generateId(),
      employerDateRange: '',
      employer: '',
      positions: [],
    };
    onChange({ ...section, entries: [...section.entries, entry] });
  }

  function updatePosition(entryIndex: number, positionIndex: number, patch: Partial<ExperiencePosition>) {
    const entry = section.entries[entryIndex];
    const positions = entry.positions.slice();
    positions[positionIndex] = { ...positions[positionIndex], ...patch };
    updateEntry(entryIndex, { positions });
  }

  function removePosition(entryIndex: number, positionIndex: number) {
    const entry = section.entries[entryIndex];
    updateEntry(entryIndex, { positions: entry.positions.filter((_, i) => i !== positionIndex) });
  }

  function addPosition(entryIndex: number) {
    const entry = section.entries[entryIndex];
    const position: ExperiencePosition = {
      id: generateId(),
      dateRange: '',
      roleDe: '',
      roleEn: '',
      bulletsDe: [],
      bulletsEn: [],
    };
    updateEntry(entryIndex, { positions: [...entry.positions, position] });
  }

  return (
    <SectionCard
      typeLabel={t('sectionType.experience')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <SortableList
        items={section.entries}
        onReorder={(entries) => onChange({ ...section, entries })}
        itemLabel={(entry) => t('common.moveItem', { name: entry.employer || t('experience.employer') })}
        renderItem={(entry, entryIndex, handle) => (
          <fieldset key={entry.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
              {handle}
              <input
                type="text"
                placeholder={t('experience.employer')}
                value={entry.employer}
                onChange={(e) => updateEntry(entryIndex, { employer: e.target.value })}
              />
              <PeriodFields
                label={t('experience.employerPeriod')}
                dateRange={entry.employerDateRange}
                period={entry.employerPeriod}
                onChange={(employerPeriod, employerDateRange) => updateEntry(entryIndex, { employerPeriod, employerDateRange })}
              />
              <button type="button" className="btn-danger" onClick={() => removeEntry(entryIndex)}>
                {t('experience.removeEmployer')}
              </button>
            </div>

            <SortableList
              items={entry.positions}
              onReorder={(positions) => updateEntry(entryIndex, { positions })}
              itemLabel={(position) => t('common.moveItem', { name: position.roleDe || position.roleEn || t('experience.position') })}
              renderItem={(position, positionIndex, handle) => (
                <fieldset
                  key={position.id}
                  style={{ border: '1px dashed var(--line)', borderRadius: 4, padding: '0.75rem', marginBottom: '0.75rem' }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    {handle}
                    <PeriodFields
                      label={t('experience.positionPeriod')}
                      dateRange={position.dateRange}
                      period={position.period}
                      onChange={(period, dateRange) => updatePosition(entryIndex, positionIndex, { period, dateRange })}
                    />
                    <input
                      type="text"
                      placeholder={t('experience.roleDe')}
                      value={position.roleDe}
                      onChange={(e) => updatePosition(entryIndex, positionIndex, { roleDe: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder={t('experience.roleEn')}
                      value={position.roleEn}
                      onChange={(e) => updatePosition(entryIndex, positionIndex, { roleEn: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder={t('experience.subtitleDe')}
                      value={position.subtitleDe ?? ''}
                      onChange={(e) => updatePosition(entryIndex, positionIndex, { subtitleDe: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder={t('experience.subtitleEn')}
                      value={position.subtitleEn ?? ''}
                      onChange={(e) => updatePosition(entryIndex, positionIndex, { subtitleEn: e.target.value })}
                    />
                    <button type="button" className="btn-danger" onClick={() => removePosition(entryIndex, positionIndex)}>
                      {t('experience.removePosition')}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                      {t('experience.bulletsDe')}
                      <textarea
                        rows={3}
                        value={bulletsToText(position.bulletsDe)}
                        onChange={(e) =>
                          updatePosition(entryIndex, positionIndex, { bulletsDe: textToBullets(e.target.value) })
                        }
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                      {t('experience.bulletsEn')}
                      <textarea
                        rows={3}
                        value={bulletsToText(position.bulletsEn)}
                        onChange={(e) =>
                          updatePosition(entryIndex, positionIndex, { bulletsEn: textToBullets(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                </fieldset>
              )}
            />

            <button type="button" onClick={() => addPosition(entryIndex)}>
              {t('experience.addPosition')}
            </button>
          </fieldset>
        )}
      />

      <button type="button" onClick={addEntry}>
        {t('experience.addEmployer')}
      </button>
    </SectionCard>
  );
}
