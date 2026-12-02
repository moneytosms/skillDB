import type { ProfileData } from '../../store/useStore';
import { extractJdTerms, findTerms } from '../ats/jd';
import { canonical, CASE_SENSITIVE_SKILLS, SKILL_SET, SYNONYMS } from '../ats/synonyms';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every profile field a skill can be written in, one line per field. */
export function profileSkillText(profile: ProfileData): string {
  return [
    profile.personalInfo.summary,
    ...profile.experience.flatMap((e) => [e.role, ...e.bullets.map((b) => b.text), ...e.bullets.flatMap((b) => b.skills)]),
    ...profile.projects.flatMap((x) => [x.name, x.description, ...x.technologies]),
    ...profile.skills.flatMap((s) => s.items),
    ...profile.miscellaneous.flatMap((m) => [m.title, m.description]),
  ]
    .filter(Boolean)
    .join('\n');
}

/** Skills the job asks for (canonical, JD order) split by whether the vault shows them. */
export function matchSkills(jd: string, profile: ProfileData): { matched: string[]; missing: string[] } {
  const text = profileSkillText(profile);
  const listed = [
    ...profile.skills.flatMap((s) => s.items),
    ...profile.projects.flatMap((x) => x.technologies),
    ...profile.experience.flatMap((e) => e.bullets.flatMap((b) => b.skills)),
  ];
  const have = new Set([...listed.map(canonical), ...findTerms(text)]);
  const lower = text.toLowerCase();
  const has = (term: string) =>
    have.has(term) || (!SKILL_SET.has(term) && new RegExp(`(?<![a-z0-9])${escapeRe(term)}(?![a-z0-9+#])`).test(lower));
  const terms = extractJdTerms(jd).terms.map((t) => t.term);
  return { matched: terms.filter(has), missing: terms.filter((t) => !has(t)) };
}

export type TermSegment = { text: string; term?: string };

/**
 * Split `text` into plain and term segments. A term matches its own name or any SYNONYMS alias,
 * whole words only, case-insensitively (case-sensitive skills need a capital letter).
 */
export function segmentTerms(text: string, terms: string[]): TermSegment[] {
  const alias = new Map<string, string>();
  for (const term of terms) alias.set(term, term);
  for (const [from, to] of Object.entries(SYNONYMS)) if (terms.includes(to)) alias.set(from.toLowerCase(), to);
  if (!alias.size) return [{ text }];
  const alts = [...alias.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  const re = new RegExp(`(?<![a-z0-9+#])(${alts})(?![a-z0-9+#])`, 'gi');
  const out: TermSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const word = m[1];
    const term = alias.get(word.toLowerCase());
    if (!term) continue;
    if (CASE_SENSITIVE_SKILLS.has(term) && !/^[A-Z.]/.test(word)) continue;
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: word, term });
    last = at + word.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
