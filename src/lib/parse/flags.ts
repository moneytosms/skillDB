import type { ProfileData } from '../../store/useStore';
import type { ParseFlag, ParsedResume } from './types';

export type FlagInput = {
  profile: ProfileData;
  meta: ParsedResume['meta'];
  nonstandard: boolean; // heading-like lines found, none from the section dictionary
  hasDates: boolean; // any date range anywhere in the text
};

/** What an ATS will likely trip over, in order of severity. */
export function computeFlags({ profile, meta, nonstandard, hasDates }: FlagInput): ParseFlag[] {
  const flags: ParseFlag[] = [];
  const info = profile.personalInfo;
  if (meta.chars < 100) {
    flags.push({ id: 'no-text', severity: 'error', message: 'Almost no text could be read. The file is probably a scan or an image, which an ATS cannot read.' });
  }
  if (!info.name) flags.push({ id: 'missing-name', severity: 'error', message: 'No name found at the top of the resume.' });
  if (!info.email) flags.push({ id: 'missing-email', severity: 'error', message: 'No email address found.' });
  if (!info.phone) flags.push({ id: 'missing-phone', severity: 'warn', message: 'No phone number found.' });
  const expDates = profile.experience.some((e) => e.startDate || e.endDate);
  if (profile.experience.length && !expDates && !hasDates) {
    flags.push({ id: 'no-dates', severity: 'warn', message: 'Experience has no readable dates. Use ranges like "Mar 2021 - Present".' });
  }
  if (meta.columns > 1) {
    flags.push({ id: 'multi-column', severity: 'warn', message: 'Two-column layout detected. An ATS may read the columns out of order.' });
  }
  if (nonstandard) {
    flags.push({ id: 'nonstandard-headings', severity: 'warn', message: 'Section headings were not recognised. Use standard names like Experience, Education and Skills.' });
  }
  if (meta.lowTextPages.length && meta.lowTextPages.length < meta.pages) {
    flags.push({ id: 'text-in-images', severity: 'warn', message: `Page ${meta.lowTextPages.join(', ')} has almost no text layer. Text inside images is invisible to an ATS.` });
  }
  return flags;
}
