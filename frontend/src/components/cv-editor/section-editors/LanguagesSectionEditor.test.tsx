import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LanguagesSection } from '@cartella/shared';
import LanguagesSectionEditor from './LanguagesSectionEditor.js';

const section: LanguagesSection = {
  id: 'lang',
  type: 'languages',
  titleDe: 'Sprachen',
  titleEn: 'Languages',
  enabled: true,
  column: 'sidebar',
  displayStyle: 'dots',
  entries: [{ id: 'de', labelDe: 'Deutsch', labelEn: 'German', level: 5, noteDe: 'C2', noteEn: 'C2' }],
};

describe('LanguagesSectionEditor', () => {
  it('edits CEFR level and "Muttersprache" instead of a 1-5 level, migrating legacy notes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<LanguagesSectionEditor section={section} onChange={onChange} />);

    expect(screen.getByLabelText('Niveau')).toHaveValue('C2');
    expect(screen.queryByRole('radiogroup', { name: 'Level' })).toBeNull();
    expect(screen.getByLabelText('Notiz (DE)')).toHaveValue('');

    await user.click(screen.getByLabelText('Muttersprache'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        entries: [
          expect.objectContaining({ cefr: 'C2', native: true, level: undefined, noteDe: undefined, noteEn: undefined }),
        ],
      }),
    );
  });
});
