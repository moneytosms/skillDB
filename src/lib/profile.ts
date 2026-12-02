import { v4 as uuidv4 } from 'uuid';
import type { Bullet, MiscItem, PersonalInfo, ProfileData } from '../store/useStore';

export const EMPTY_PERSONAL_INFO: PersonalInfo = {
  name: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '', leetcode: '', codeforces: '', summary: '',
};

export const emptyProfile = (): ProfileData => ({
  personalInfo: { ...EMPTY_PERSONAL_INFO }, experience: [], projects: [], education: [], skills: [], miscellaneous: [],
});

export const newBullet = (text = ''): Bullet => ({ id: uuidv4(), text, skills: [] });

/** "- a\n* b\n• c" (the old description blob) -> one bullet per non-empty line. */
export const textToBullets = (text: string): Bullet[] =>
  text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .map((t) => newBullet(t));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** skillDB dates ("2024-03", "Mar 2024", "2024") -> ISO 8601 "YYYY[-MM[-DD]]" the schema accepts, or undefined. */
export function isoDate(d: string | undefined): string | undefined {
  const s = (d ?? '').trim();
  if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s)) return s;
  const year = /\b(19|20)\d{2}\b/.exec(s)?.[0];
  if (!year) return undefined;
  const month = MONTHS.findIndex((m) => s.toLowerCase().includes(m));
  return month >= 0 ? `${year}-${String(month + 1).padStart(2, '0')}` : year;
}

/** Any date -> "YYYY-MM" for the month pickers when a month is known; otherwise kept as written. */
const toMonth = (d: string) => (/^\d{4}-\d{2}/.test(isoDate(d) ?? '') ? isoDate(d)!.slice(0, 7) : d);
const isPresent = (d: unknown) => typeof d === 'string' && /^(present|current|now|ongoing)$/i.test(d.trim());

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

const toBullets = (e: any): Bullet[] => {
  if (Array.isArray(e?.bullets)) {
    return e.bullets
      .map((b: any) => (typeof b === 'string' ? newBullet(b) : { id: str(b?.id) || uuidv4(), text: str(b?.text), skills: arr<string>(b?.skills), ...(b?.metric ? { metric: str(b.metric) } : {}) }))
      .filter((b: Bullet) => b.text);
  }
  if (Array.isArray(e?.description)) return e.description.map((t: unknown) => newBullet(str(t))).filter((b: Bullet) => b.text);
  return textToBullets(str(e?.description));
};

/**
 * Brings any stored, imported or AI-extracted profile to the current shape: missing lists filled,
 * ids assigned, and experience `description` text turned into `bullets`. Idempotent.
 */
export function normalizeProfile(p: any): ProfileData {
  const withId = <T extends object>(x: any, rest: T) => ({ id: str(x?.id) || uuidv4(), ...rest });
  return {
    personalInfo: { ...EMPTY_PERSONAL_INFO, ...(p?.personalInfo ?? {}) },
    experience: arr<any>(p?.experience).map((e) => {
      const { description: _old, ...rest } = e ?? {};
      return withId(e, { ...rest, company: str(e?.company), role: str(e?.role), startDate: toMonth(str(e?.startDate)), endDate: isPresent(e?.endDate) ? '' : toMonth(str(e?.endDate)), current: !!e?.current || isPresent(e?.endDate), bullets: toBullets(e) });
    }),
    projects: arr<any>(p?.projects).map((x) => withId(x, { ...x, name: str(x?.name), description: str(x?.description), technologies: arr<string>(x?.technologies) })),
    education: arr<any>(p?.education).map((x) => withId(x, { ...x, institution: str(x?.institution), degree: str(x?.degree), startDate: toMonth(str(x?.startDate)), endDate: isPresent(x?.endDate) ? '' : toMonth(str(x?.endDate)), current: !!x?.current || isPresent(x?.endDate) })),
    skills: arr<any>(p?.skills).map((x) => withId(x, { ...x, category: str(x?.category), items: arr<string>(x?.items) })),
    miscellaneous: arr<any>(p?.miscellaneous).map((x) => withId(x, { ...x, type: str(x?.type), title: str(x?.title), subtitle: str(x?.subtitle), date: str(x?.date), description: str(x?.description) })),
  } as ProfileData;
}

export const miscKind = (m: MiscItem): 'certificate' | 'award' | 'other' =>
  /cert/i.test(m.type) ? 'certificate' : /award|honou?r|prize|scholar/i.test(m.type) ? 'award' : 'other';

const range = (start: string, end: string, current: boolean) => ({ startDate: start, endDate: current ? 'Present' : end });

/** Whole vault -> the resume JSON the Typst templates read (see src/lib/render/fixtures/resume.json). */
export function profileToResume(p: ProfileData) {
  const misc = p.miscellaneous;
  return {
    personalInfo: { ...p.personalInfo },
    experience: p.experience.map((e) => ({ company: e.company, role: e.role, ...range(e.startDate, e.endDate, e.current), description: e.bullets.map((b) => b.text) })),
    projects: p.projects.map((x) => ({ name: x.name, link: x.link ?? '', description: x.description, technologies: x.technologies })),
    education: p.education.map((x) => ({
      institution: x.institution, degree: x.degree, ...range(x.startDate, x.endDate, x.current),
      details: [x.cgpa && `CGPA: ${x.cgpa}`, x.percentage].filter(Boolean).join(' | '),
    })),
    skills: Object.fromEntries(p.skills.filter((s) => s.category).map((s) => [s.category, s.items.join(', ')])),
    certifications: misc.filter((m) => miscKind(m) === 'certificate').map((m) => ({ name: m.title, issuer: m.subtitle, link: '' })),
    // Non-award misc (volunteering, talks...) keeps its type as a label so the master CV loses nothing.
    awards: misc.filter((m) => miscKind(m) !== 'certificate').map((m) => (miscKind(m) === 'other' && m.type ? `${m.type}: ` : '') + [m.title, m.subtitle].filter(Boolean).join(', ')),
    coverLetter: '',
  };
}
