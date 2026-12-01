import type { RichLine } from './lines';
import type { SectionKey } from './types';

/** Words that name a section, mapped to where its lines go. */
const KEYS: Record<string, SectionKey> = {
  experience: 'experience', experiences: 'experience', work: 'experience', employment: 'experience', career: 'experience', internships: 'experience', internship: 'experience',
  education: 'education', academic: 'education', academics: 'education', qualifications: 'education',
  projects: 'projects', project: 'projects', portfolio: 'projects',
  skills: 'skills', skill: 'skills', technologies: 'skills', competencies: 'skills', expertise: 'skills', tools: 'skills',
  summary: 'profile', profile: 'profile', about: 'profile', objective: 'profile', contact: 'profile',
  certifications: 'misc', certification: 'misc', certificates: 'misc', licenses: 'misc', awards: 'misc', award: 'misc', honors: 'misc', honours: 'misc',
  achievements: 'misc', publications: 'misc', volunteer: 'misc', volunteering: 'misc', activities: 'misc', languages: 'misc', interests: 'misc',
  leadership: 'misc', extracurricular: 'misc', courses: 'misc', coursework: 'misc', talks: 'misc', patents: 'misc', references: 'misc',
};

/** Words allowed around a key word ("Professional Experience", "Awards & Certifications"). */
const MODIFIERS = new Set([
  'professional', 'technical', 'relevant', 'key', 'core', 'selected', 'other', 'additional', 'personal', 'history', 'and', 'of', 'my', 'me', 'information', 'details', 'experience', 'related', 'notable', 'academic', 'work',
]);

const words = (text: string) => text.toLowerCase().replace(/[&/,:]/g, ' ').split(/\s+/).filter(Boolean);

/** The section a heading text names, or null. At most 4 words, all from the heading vocabulary. */
export function headingKey(text: string): SectionKey | null {
  const t = text.trim().replace(/:$/, '');
  if (!/^[A-Za-z][A-Za-z &/,-]*$/.test(t)) return null;
  const w = words(t);
  if (!w.length || w.length > 4) return null;
  if (!w.every((x) => x in KEYS || MODIFIERS.has(x))) return null;
  const key = w.find((x) => x in KEYS && !(MODIFIERS.has(x) && w.some((y) => y !== x && y in KEYS && !MODIFIERS.has(y))));
  return key ? KEYS[key] : null;
}

const isCaps = (t: string) => /[A-Z]/.test(t) && t === t.toUpperCase();

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export type SectionBlock = { key: SectionKey; heading: string; lines: RichLine[] };

export type Sections = { blocks: SectionBlock[]; headings: string[]; nonstandard: boolean };

/**
 * Splits lines into sections. A heading is a known section name of at most 4 words that also
 * looks like one: bold, ALL CAPS or larger than body text (style is skipped when unknown, e.g. DOCX).
 * Lines before the first heading are the profile (name, contacts).
 */
export function splitSections(lines: RichLine[]): Sections {
  const body = median(lines.filter((l) => l.height > 0).map((l) => l.height));
  const styled = (l: RichLine) => l.height === 0 || l.bold || isCaps(l.text) || l.height > body * 1.1;
  const blocks: SectionBlock[] = [{ key: 'profile', heading: '', lines: [] }];
  const headings: string[] = [];
  let candidates = 0;
  lines.forEach((l, i) => {
    const key = headingKey(l.text);
    if (key && styled(l)) {
      headings.push(l.text);
      blocks.push({ key, heading: l.text, lines: [] });
      return;
    }
    const short = l.text.split(/\s+/).length <= 4 && !/[\d@:]/.test(l.text) && /[A-Za-z]/.test(l.text);
    const looksHeading = l.height > 0 ? l.bold || isCaps(l.text) || l.height > body * 1.1 : isCaps(l.text) || /:$/.test(l.text);
    if (i > 0 && short && looksHeading) candidates++;
    blocks[blocks.length - 1].lines.push(l);
  });
  return { blocks, headings, nonstandard: headings.length === 0 && candidates >= 2 };
}
