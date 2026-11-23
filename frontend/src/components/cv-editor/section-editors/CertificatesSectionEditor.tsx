import { useQuery } from '@tanstack/react-query';
import SortableList from '../SortableList.js';
import type { CertificateEntry, CertificatesSection } from '@cartella/shared';
import SectionCard from '../SectionCard.js';
import { generateId } from '../../../state/id.js';
import { listAttachments } from '../../../api/attachments.js';
import { useT } from '../../../i18n/index.js';

export interface CertificatesSectionEditorProps {
  profileId: string;
  section: CertificatesSection;
  onChange: (section: CertificatesSection) => void;
  onRemove?: () => void;
}

export default function CertificatesSectionEditor({
  profileId,
  section,
  onChange,
  onRemove,
}: CertificatesSectionEditorProps) {
  const { t } = useT();
  // D2: lets a certificate entry optionally link to one of the profile's
  // attachments (e.g. the actual PDF Zeugnis backing this entry). Loaded
  // here rather than passed down from the page, since only this one section
  // type needs it.
  const { data: attachments } = useQuery({
    queryKey: ['attachments', profileId],
    queryFn: () => listAttachments(profileId),
  });
  function updateEntry(index: number, patch: Partial<CertificateEntry>) {
    const entries = section.entries.slice();
    entries[index] = { ...entries[index], ...patch };
    onChange({ ...section, entries });
  }

  function removeEntry(index: number) {
    onChange({ ...section, entries: section.entries.filter((_, i) => i !== index) });
  }

  function addEntry() {
    const entry: CertificateEntry = { id: generateId(), date: '', titleDe: '', titleEn: '' };
    onChange({ ...section, entries: [...section.entries, entry] });
  }

  return (
    <SectionCard
      typeLabel={t('sectionType.certificates')}
      header={section}
      onHeaderChange={(header) => onChange({ ...section, ...header })}
      onRemove={onRemove}
    >
      <SortableList
        items={section.entries}
        onReorder={(entries) => onChange({ ...section, entries })}
        itemLabel={(entry) => t('common.moveItem', { name: entry.titleDe || entry.titleEn || t('certificates.fallback') })}
        renderItem={(entry, index, handle) => (
          <fieldset key={entry.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.75rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {handle}
              <input
                type="text"
                placeholder={t('certificates.date')}
                value={entry.date}
                onChange={(e) => updateEntry(index, { date: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('section.titleDe')}
                value={entry.titleDe}
                onChange={(e) => updateEntry(index, { titleDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('section.titleEn')}
                value={entry.titleEn}
                onChange={(e) => updateEntry(index, { titleEn: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('common.noteDe')}
                value={entry.noteDe ?? ''}
                onChange={(e) => updateEntry(index, { noteDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('common.noteEn')}
                value={entry.noteEn ?? ''}
                onChange={(e) => updateEntry(index, { noteEn: e.target.value })}
              />
              <label>
                {t('certificates.attachment')}{' '}
                <select
                  value={entry.attachmentId ?? ''}
                  onChange={(e) => updateEntry(index, { attachmentId: e.target.value || undefined })}
                >
                  <option value="">{t('common.none')}</option>
                  {attachments?.map((attachment) => (
                    <option key={attachment.id} value={attachment.id}>
                      {attachment.label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => removeEntry(index)}>
                {t('common.remove')}
              </button>
            </div>
          </fieldset>
        )}
      />

      <button type="button" onClick={addEntry}>
        {t('certificates.add')}
      </button>
    </SectionCard>
  );
}
