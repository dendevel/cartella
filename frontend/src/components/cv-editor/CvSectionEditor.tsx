import type { CvSection } from '@cartella/shared';
import PersonalDataSectionEditor from './section-editors/PersonalDataSectionEditor.js';
import SkillsSectionEditor from './section-editors/SkillsSectionEditor.js';
import LanguagesSectionEditor from './section-editors/LanguagesSectionEditor.js';
import ExperienceSectionEditor from './section-editors/ExperienceSectionEditor.js';
import AcademicsSectionEditor from './section-editors/AcademicsSectionEditor.js';
import CertificatesSectionEditor from './section-editors/CertificatesSectionEditor.js';
import TextBlockSectionEditor from './section-editors/TextBlockSectionEditor.js';
import CustomListSectionEditor from './section-editors/CustomListSectionEditor.js';

export interface CvSectionEditorProps {
  /** Owning profile's id -- only `CertificatesSectionEditor` needs it (D2:
   * linking a certificate entry to one of the profile's attachments), but
   * it's threaded through here so callers don't need to special-case one
   * section type. */
  profileId: string;
  section: CvSection;
  onChange: (section: CvSection) => void;
  /** Optional: lets the caller offer a "remove this section" action (B2 --
   * needed so a section added via `AddSectionMenu` can be undone again).
   * Omit to leave the section un-removable. */
  onRemove?: () => void;
}

/** Dispatches to the type-specific editor for each of the 8 `CvSectionType`s.
 * `customList` (B2) is the user-authored "add your own section" vehicle --
 * structurally identical to `skills` (both are just `EntryGroup[]`). */
export default function CvSectionEditor({ profileId, section, onChange, onRemove }: CvSectionEditorProps) {
  switch (section.type) {
    case 'personalData':
      return <PersonalDataSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'skills':
      return <SkillsSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'languages':
      return <LanguagesSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'experience':
      return <ExperienceSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'academics':
      return <AcademicsSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'certificates':
      return (
        <CertificatesSectionEditor profileId={profileId} section={section} onChange={onChange} onRemove={onRemove} />
      );
    case 'textBlock':
      return <TextBlockSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    case 'customList':
      return <CustomListSectionEditor section={section} onChange={onChange} onRemove={onRemove} />;
    default: {
      const exhaustiveCheck: never = section;
      return exhaustiveCheck;
    }
  }
}
