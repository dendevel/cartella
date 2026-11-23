import type { AcademicDegree, AcademicsSection } from '@cartella/shared';
import PeriodFields from '../PeriodFields.js';
import SortableList from '../SortableList.js';
import SectionCard from '../SectionCard.js';
import { generateId } from '../../../state/id.js';
import { useT } from '../../../i18n/index.js';

export interface AcademicsSectionEditorProps {
  section: AcademicsSection;
  onChange: (section: AcademicsSection) => void;
  onRemove?: () => void;
}

export default function AcademicsSectionEditor({ section, onChange, onRemove }: AcademicsSectionEditorProps) {
  const { t } = useT();
  function updateDegree(index: number, patch: Partial<AcademicDegree>) {
    const degrees = section.degrees.slice();
    degrees[index] = { ...degrees[index], ...patch };
    onChange({ ...section, degrees });
  }

  function removeDegree(index: number) {
    onChange({ ...section, degrees: section.degrees.filter((_, i) => i !== index) });
  }

  function addDegree() {
    const degree: AcademicDegree = {
      id: generateId(),
      dateRange: '',
      institutionDe: '',
      institutionEn: '',
      degreeDe: '',
      degreeEn: '',
    };
    onChange({ ...section, degrees: [...section.degrees, degree] });
  }

  return (
    <SectionCard
      typeLabel={t('sectionType.academics')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <SortableList
        items={section.degrees}
        onReorder={(degrees) => onChange({ ...section, degrees })}
        itemLabel={(degree) => t('common.moveItem', { name: degree.institutionDe || degree.degreeDe || t('academics.fallback') })}
        renderItem={(degree, index, handle) => (
          <fieldset key={degree.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.75rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              {handle}
              <PeriodFields
                dateRange={degree.dateRange}
                period={degree.period}
                onChange={(period, dateRange) => updateDegree(index, { period, dateRange })}
              />
              <input
                type="text"
                placeholder={t('academics.institutionDe')}
                value={degree.institutionDe}
                onChange={(e) => updateDegree(index, { institutionDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.institutionEn')}
                value={degree.institutionEn}
                onChange={(e) => updateDegree(index, { institutionEn: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.degreeDe')}
                value={degree.degreeDe}
                onChange={(e) => updateDegree(index, { degreeDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.degreeEn')}
                value={degree.degreeEn}
                onChange={(e) => updateDegree(index, { degreeEn: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.grade')}
                value={degree.grade ?? ''}
                onChange={(e) => updateDegree(index, { grade: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.fieldDe')}
                value={degree.fieldDe ?? ''}
                onChange={(e) => updateDegree(index, { fieldDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('academics.fieldEn')}
                value={degree.fieldEn ?? ''}
                onChange={(e) => updateDegree(index, { fieldEn: e.target.value })}
              />
              <button type="button" onClick={() => removeDegree(index)}>
                {t('common.remove')}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column' }}>
                {t('academics.thesisDe')}
                <textarea
                  rows={2}
                  value={degree.thesisDe ?? ''}
                  onChange={(e) => updateDegree(index, { thesisDe: e.target.value })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column' }}>
                {t('academics.thesisEn')}
                <textarea
                  rows={2}
                  value={degree.thesisEn ?? ''}
                  onChange={(e) => updateDegree(index, { thesisEn: e.target.value })}
                />
              </label>
            </div>
          </fieldset>
        )}
      />

      <button type="button" onClick={addDegree}>
        {t('academics.add')}
      </button>
    </SectionCard>
  );
}
