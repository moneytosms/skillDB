import { extractSection } from '../ai';
import { normalizeProfile } from '../profile';
import type { ParsedResume, SectionKey } from './types';

const SECTIONS: SectionKey[] = ['profile', 'experience', 'education', 'projects', 'skills', 'misc'];

/** Sections the local parser is unsure about (confidence below the threshold), in resume order. */
export function lowConfidenceSections(parsed: ParsedResume, threshold = 0.5): SectionKey[] {
  return SECTIONS.filter((s) => (parsed.confidence[s] ?? 0) < threshold);
}

/** AI-fills each low-confidence section from the raw lines; other sections and flags stay as parsed. */
export async function aiFillSections(parsed: ParsedResume, signal?: AbortSignal): Promise<ParsedResume> {
  const text = parsed.lines.map((l) => l.text).join('\n');
  const profile = { ...parsed.profile, personalInfo: { ...parsed.profile.personalInfo } };
  const confidence = { ...parsed.confidence };

  for (const section of lowConfidenceSections(parsed)) {
    const filled = await extractSection(section, text, signal);
    if (section === 'profile') {
      for (const [key, value] of Object.entries(filled.personalInfo ?? {})) {
        if (value) (profile.personalInfo as Record<string, string>)[key] = value;
      }
    } else {
      const field = section === 'misc' ? 'miscellaneous' : section;
      const items = filled[field];
      if (Array.isArray(items) && items.length) (profile as Record<string, unknown>)[field] = items;
    }
    confidence[section] = Math.max(confidence[section] ?? 0, 0.75);
  }

  return { ...parsed, profile: normalizeProfile(profile), confidence };
}
