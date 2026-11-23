import { describe, expect, it } from 'vitest';
import { createDefaultCvSections } from './defaultCvSections.js';

describe('createDefaultCvSections', () => {
  it('creates exactly one section per in-scope CvSectionType (B1 excludes customList)', () => {
    const sections = createDefaultCvSections();
    const types = sections.map((s) => s.type).sort();
    expect(types).toEqual(
      ['academics', 'certificates', 'experience', 'languages', 'personalData', 'skills', 'textBlock'].sort(),
    );
  });

  it('gives every default section a unique id', () => {
    const sections = createDefaultCvSections();
    const ids = new Set(sections.map((s) => s.id));
    expect(ids.size).toBe(sections.length);
  });

  it('marks every default section enabled and starts with empty content', () => {
    const sections = createDefaultCvSections();
    expect(sections.every((s) => s.enabled)).toBe(true);

    const skills = sections.find((s) => s.type === 'skills');
    expect(skills && 'groups' in skills ? skills.groups : undefined).toEqual([]);

    const experience = sections.find((s) => s.type === 'experience');
    expect(experience && 'entries' in experience ? experience.entries : undefined).toEqual([]);
  });
});
