import {
  CEFR_LEVELS,
  resolveLanguageEntry,
  type CefrLevel,
  type EntryDisplayStyle,
  type EntryItem,
} from '@cartella/shared';
import { generateId } from '../../state/id.js';
import SortableList from './SortableList.js';
import { IconPlus, IconTrash } from '../layout/icons.js';
import { useT, type MessageKey } from '../../i18n/index.js';

type Level = 1 | 2 | 3 | 4 | 5;

/** 1-5 level as clickable dots (like in the PDF), plus "–" for no level,
 * e.g. a native language or "Latinum" -- rendered without pictogram. */
function LevelDots({ value, onChange }: { value?: number; onChange: (level: Level | undefined) => void }) {
  const { t } = useT();
  return (
    <span className="level-dots" role="radiogroup" aria-label={t('entries.level')}>
      {([1, 2, 3, 4, 5] as Level[]).map((level) => (
        <button
          key={level}
          type="button"
          role="radio"
          aria-checked={value === level}
          aria-label={t('entries.levelN', { level })}
          title={t('entries.levelN', { level })}
          className={value !== undefined && level <= value ? 'filled' : ''}
          onClick={() => onChange(level)}
        />
      ))}
      <button
        type="button"
        role="radio"
        aria-checked={value === undefined}
        aria-label={t('entries.noLevel')}
        title={t('entries.noLevel')}
        className="level-clear"
        onClick={() => onChange(undefined)}
      >
        –
      </button>
    </span>
  );
}

const displayStyleOptions: Array<{ value: EntryDisplayStyle; label: MessageKey }> = [
  { value: 'dots', label: 'displayStyle.dots' },
  { value: 'bars', label: 'displayStyle.bars' },
  { value: 'tags', label: 'displayStyle.tags' },
  { value: 'text', label: 'displayStyle.text' },
  { value: 'bullets', label: 'displayStyle.bullets' },
];

const levelStyles: EntryDisplayStyle[] = ['dots', 'bars'];

export interface EntryListEditorProps {
  entries: EntryItem[];
  displayStyle: EntryDisplayStyle;
  onEntriesChange: (entries: EntryItem[]) => void;
  onDisplayStyleChange: (displayStyle: EntryDisplayStyle) => void;
  /** 'languages': CEFR level + "Muttersprache" instead of the 1-5 level. */
  variant?: 'default' | 'languages';
}

/** Shared editor for any `EntryItem[]` + its `EntryDisplayStyle` -- the
 * building block behind `SkillsSection.groups[].entries` and
 * `LanguagesSection.entries`. Per B4, `displayStyle` is always a per-group
 * dropdown, never a global switch. */
export default function EntryListEditor({
  entries,
  displayStyle,
  onEntriesChange,
  onDisplayStyleChange,
  variant = 'default',
}: EntryListEditorProps) {
  const { t } = useT();
  const isLanguages = variant === 'languages';
  const showLevel = !isLanguages && levelStyles.includes(displayStyle);

  function updateEntry(index: number, patch: Partial<EntryItem>) {
    const next = entries.slice();
    const current = next[index];
    // Languages: store CEFR/native explicitly (also migrating values that
    // older entries kept in the free note) and drop the unused 1-5 level.
    const base = isLanguages ? { ...current, ...resolveLanguageEntry(current), level: undefined } : current;
    next[index] = { ...base, ...patch };
    onEntriesChange(next);
  }

  function removeEntry(index: number) {
    onEntriesChange(entries.filter((_, i) => i !== index));
  }

  function addEntry() {
    onEntriesChange([
      ...entries,
      { id: generateId(), labelDe: '', labelEn: '', level: showLevel ? 3 : undefined },
    ]);
  }

  return (
    <div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6em', marginBottom: '0.75rem' }}>
        {t('entries.displayStyle')}
        <select value={displayStyle} onChange={(e) => onDisplayStyleChange(e.target.value as EntryDisplayStyle)}>
          {displayStyleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </select>
      </label>

      <SortableList
        items={entries}
        onReorder={onEntriesChange}
        itemLabel={(entry) => t('common.moveItem', { name: entry.labelDe || entry.labelEn || t('entries.fallback') })}
        renderItem={(entry, index, handle) => {
          const language = isLanguages ? resolveLanguageEntry(entry) : undefined;
          const noteDe = language ? language.noteDe : entry.noteDe;
          const noteEn = language ? language.noteEn : entry.noteEn;
          return (
            <div key={entry.id} className="entry-row">
              {handle}
              <input
                type="text"
                placeholder={t('entries.labelDe')}
                value={entry.labelDe}
                onChange={(e) => updateEntry(index, { labelDe: e.target.value })}
              />
              <input
                type="text"
                placeholder={t('entries.labelEn')}
                value={entry.labelEn}
                onChange={(e) => updateEntry(index, { labelEn: e.target.value })}
              />
              <input
                type="text"
                placeholder={isLanguages ? t('entries.extraDe') : t('entries.noteDePlaceholder')}
                className="entry-note entry-note-de"
                aria-label={t('common.noteDe')}
                value={noteDe ?? ''}
                onChange={(e) => updateEntry(index, { noteDe: e.target.value || undefined })}
              />
              <input
                type="text"
                placeholder={isLanguages ? t('entries.extraEn') : t('common.noteEn')}
                className="entry-note entry-note-en"
                aria-label={t('common.noteEn')}
                value={noteEn ?? ''}
                onChange={(e) => updateEntry(index, { noteEn: e.target.value || undefined })}
              />
              {language && (
                <>
                  <label>
                    {t('entries.cefr')}
                    <select
                      value={language.cefr ?? ''}
                      onChange={(e) => updateEntry(index, { cefr: (e.target.value || undefined) as CefrLevel | undefined })}
                    >
                      <option value="">–</option>
                      {CEFR_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={language.native}
                      onChange={(e) => updateEntry(index, { native: e.target.checked })}
                    />
                    {t('entries.native')}
                  </label>
                </>
              )}
              {showLevel && (
                <LevelDots
                  value={entry.level}
                  onChange={(level) => updateEntry(index, { level })}
                />
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label={t('common.remove')}
                title={t('entries.remove')}
                onClick={() => removeEntry(index)}
              >
                <IconTrash />
              </button>
            </div>
          );
        }}
      />

      <button type="button" className="btn-ghost" onClick={addEntry} style={{ color: 'var(--accent-text)' }}>
        <IconPlus />
        {t('entries.add')}
      </button>
    </div>
  );
}
