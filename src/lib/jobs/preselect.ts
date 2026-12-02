import type { ProfileData } from '../../store/useStore';
import { findTerms } from '../ats/jd';
import { canonical } from '../ats/synonyms';

const K1 = 1.5;
const B = 0.75;
const MAX_BULLETS = 5;
const MAX_PROJECTS = 4;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'for', 'from', 'has', 'have', 'in', 'is', 'it', 'its', 'of', 'on',
  'or', 'our', 'the', 'their', 'they', 'this', 'to', 'we', 'will', 'with', 'you', 'your', 'who', 'that', 'using', 'work',
]);

/** Lowercase words, stopwords dropped. Keeps tech tokens like c++, c#, node.js. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#.]*/g) ?? [])
    .map((t) => t.replace(/\.+$/, ''))
    .filter((t) => t && !STOPWORDS.has(t));
}

/** Okapi BM25 score of each document against the query. */
export function bm25(docs: string[][], query: string[]): number[] {
  const n = docs.length;
  const avgLen = docs.reduce((s, d) => s + d.length, 0) / (n || 1) || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const terms = [...new Set(query)];
  return docs.map((d) => {
    const tf = new Map<string, number>();
    for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const t of terms) {
      const f = tf.get(t);
      if (!f) continue;
      const containing = df.get(t) ?? 0;
      const idf = Math.log(1 + (n - containing + 0.5) / (containing + 0.5));
      score += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.length) / avgLen));
    }
    return score;
  });
}

/**
 * Zero-AI tailoring: keep personal info and education, rank experience bullets, projects and
 * skill categories by BM25 against the JD. Returns `profile` unchanged when the JD is empty.
 */
export function preselectProfile(jd: string, profile: ProfileData): ProfileData {
  if (!jd.trim()) return profile;
  const query = tokens(jd);
  const jdTerms = new Set(findTerms(jd));

  const items: { ref: object; text: string }[] = [
    ...profile.experience.flatMap((e) => e.bullets.map((b) => ({ ref: b, text: `${b.text} ${b.skills.join(' ')}` }))),
    ...profile.projects.map((x) => ({ ref: x, text: `${x.name} ${x.description} ${x.technologies.join(' ')}` })),
    ...profile.skills.map((s) => ({ ref: s, text: `${s.category} ${s.items.join(' ')}` })),
  ];
  const scores = new Map<object, number>();
  bm25(items.map((i) => tokens(i.text)), query).forEach((score, i) => scores.set(items[i].ref, score));

  // Highest score first; ties keep the order the user wrote them in.
  const ranked = <T extends object>(xs: T[], limit: number): T[] =>
    xs
      .map((x, i) => ({ x, i }))
      .sort((a, b) => (scores.get(b.x) ?? 0) - (scores.get(a.x) ?? 0) || a.i - b.i)
      .slice(0, limit)
      .map((r) => r.x);

  const skills = ranked(profile.skills, Infinity).map((s) => ({
    ...s,
    items: [...s.items].sort((a, b) => Number(jdTerms.has(canonical(b))) - Number(jdTerms.has(canonical(a)))),
  }));

  return {
    ...profile,
    experience: profile.experience.map((e) => ({ ...e, bullets: ranked(e.bullets, MAX_BULLETS) })),
    projects: ranked(profile.projects, MAX_PROJECTS),
    skills,
  };
}
