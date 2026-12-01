import type { ProfileData } from '../store/useStore';
import { miscKind, normalizeProfile } from './profile';

// JSON Resume (https://jsonresume.org/schema) <-> skillDB profile. Unknown fields are dropped on import.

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

const url = (u: string | undefined) => (!u ? undefined : /^https?:\/\//i.test(u) ? u : `https://${u}`);
const compact = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))) as Partial<T>;

const PROFILE_NETWORKS = [['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['leetcode', 'LeetCode'], ['codeforces', 'Codeforces']] as const;

export function toJsonResume(p: ProfileData) {
  const i = p.personalInfo;
  const misc = (kind: ReturnType<typeof miscKind>) => p.miscellaneous.filter((m) => miscKind(m) === kind);
  return compact({
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: compact({
      name: i.name,
      email: i.email.includes('@') ? i.email : undefined,
      phone: i.phone,
      url: url(i.website),
      summary: i.summary,
      location: i.location ? { address: i.location } : undefined,
      profiles: PROFILE_NETWORKS.filter(([k]) => i[k]).map(([k, network]) => ({ network, url: url(i[k]) })),
    }),
    work: p.experience.map((e) =>
      compact({ name: e.company, position: e.role, startDate: isoDate(e.startDate), endDate: e.current ? undefined : isoDate(e.endDate), highlights: e.bullets.map((b) => b.text) }),
    ),
    education: p.education.map((e) =>
      compact({ institution: e.institution, studyType: e.degree, startDate: isoDate(e.startDate), endDate: e.current ? undefined : isoDate(e.endDate), score: e.cgpa || e.percentage }),
    ),
    projects: p.projects.map((x) => compact({ name: x.name, description: x.description, url: url(x.link), keywords: x.technologies })),
    skills: p.skills.map((s) => compact({ name: s.category, keywords: s.items })),
    awards: misc('award').map((m) => compact({ title: m.title, awarder: m.subtitle, date: isoDate(m.date), summary: m.description })),
    certificates: misc('certificate').map((m) => compact({ name: m.title, issuer: m.subtitle, date: isoDate(m.date) })),
    volunteer: misc('other').map((m) => compact({ position: m.title, organization: m.subtitle, startDate: isoDate(m.date), summary: [m.type, m.description].filter(Boolean).join(': ') })),
  });
}

/** True when `x` looks like a JSON Resume document rather than a skillDB export. */
export const isJsonResume = (x: any) =>
  !!x && typeof x === 'object' && x.format !== 'skilldb' && !x.profile && (typeof x.basics === 'object' || Array.isArray(x.work));

export function fromJsonResume(j: any): ProfileData {
  const b = j?.basics ?? {};
  const net = (name: string) => (Array.isArray(b.profiles) ? b.profiles : []).find((p: any) => String(p?.network ?? '').toLowerCase() === name)?.url ?? '';
  const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
  return normalizeProfile({
    personalInfo: {
      name: b.name ?? '', email: b.email ?? '', phone: b.phone ?? '', website: b.url ?? '', summary: b.summary ?? '',
      location: b.location ? [b.location.address, b.location.city, b.location.region, b.location.countryCode].filter(Boolean).join(', ') : '',
      linkedin: net('linkedin'), github: net('github'), leetcode: net('leetcode'), codeforces: net('codeforces'),
    },
    experience: list(j?.work).map((w) => ({
      company: w.name ?? '', role: w.position ?? '', startDate: w.startDate ?? '', endDate: w.endDate ?? '', current: !w.endDate,
      bullets: [...list(w.highlights), ...(w.highlights?.length ? [] : [w.summary].filter(Boolean))],
    })),
    projects: list(j?.projects).map((x) => ({ name: x.name ?? '', description: x.description ?? x.summary ?? '', link: x.url ?? '', technologies: list(x.keywords) })),
    education: list(j?.education).map((e) => ({
      institution: e.institution ?? '', degree: [e.studyType, e.area].filter(Boolean).join(', '), startDate: e.startDate ?? '', endDate: e.endDate ?? '', current: !e.endDate && !!e.startDate, cgpa: e.score ?? '',
    })),
    skills: list(j?.skills).map((s) => ({ category: s.name ?? '', items: list(s.keywords) })),
    miscellaneous: [
      ...list(j?.awards).map((a) => ({ type: 'Award', title: a.title ?? '', subtitle: a.awarder ?? '', date: a.date ?? '', description: a.summary ?? '' })),
      ...list(j?.certificates).map((c) => ({ type: 'Certification', title: c.name ?? '', subtitle: c.issuer ?? '', date: c.date ?? '', description: '' })),
      ...list(j?.volunteer).map((v) => ({ type: 'Volunteer', title: v.position ?? '', subtitle: v.organization ?? '', date: v.startDate ?? '', description: v.summary ?? '' })),
    ],
  });
}
