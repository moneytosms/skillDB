import { CASE_SENSITIVE_SKILLS, canonical, SKILL_SET, SKILLS, SOFT_SKILLS } from './synonyms';
import { REQUIRED_WEIGHT } from './weights';

export type JdTerm = { term: string; weight: number; required: boolean };
export type JdTerms = { terms: JdTerm[]; title?: string; degree?: string };

type Token = { raw: string; low: string };

const ACRONYM_STOP = new Set([
  'US', 'USA', 'UK', 'EU', 'EOE', 'EEO', 'CEO', 'CTO', 'CFO', 'COO', 'VP', 'HR', 'PTO', 'OR', 'AND', 'THE', 'WE',
  'YOU', 'OUR', 'FAQ', 'ID', 'OK', 'NA', 'PM', 'AM', 'ETC', 'LLC', 'INC', 'LTD', 'II', 'III', 'IV', 'SR', 'JR',
  'B2B', 'B2C', 'KPI', 'KPIS', 'ROI', 'EST', 'PST', 'BS', 'BA', 'BE', 'MS', 'MA', 'MBA', 'PHD', 'GPA', 'DEI', 'ADA',
  'WFH', 'NYC', 'SF', 'APAC', 'EMEA', 'ASAP', 'TBD', 'FYI', 'NOTE', 'ALL', 'NEW', 'IT', 'A', 'I',
]);

const startsSkill = (low: string) => SKILLS.some((s) => s.startsWith(`${low} `));

/** Words in reading order. "React/Redux" splits unless the whole token is a known skill (ci/cd, a/b). */
function tokenize(text: string): Token[] {
  const cleaned = text.replace(/\b[A-Z]&[A-Z]\b/g, ' ');
  const out: Token[] = [];
  for (const m of cleaned.matchAll(/\.?[A-Za-z0-9][A-Za-z0-9+#./-]*/g)) {
    const raw = m[0].replace(/[./-]+$/, '');
    if (!raw) continue;
    const low = raw.toLowerCase();
    if (raw.includes('/') && !SKILL_SET.has(canonical(low)) && !startsSkill(low)) {
      for (const part of raw.split('/')) if (part) out.push({ raw: part, low: part.toLowerCase() });
    } else out.push({ raw, low });
  }
  return out;
}

/** Not in the dictionary but written like tech: PostgreSQL, C++, Node.js, .NET, AWS. */
function looksTechy(raw: string): boolean {
  if (/^[A-Za-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/.test(raw) && /[a-z]/.test(raw)) return true;
  if (/^[A-Za-z][A-Za-z0-9]*[+#]+$/.test(raw)) return true;
  if (/^\.[A-Za-z]+$/.test(raw) || /[A-Za-z]\.(js|ts)$/i.test(raw)) return true;
  return /^[A-Z][A-Z0-9]{1,5}$/.test(raw) && !ACRONYM_STOP.has(raw);
}

/** Every skill mention in `text`, canonical form, longest match first (1-3 grams). */
export function findTerms(text: string): string[] {
  const toks = tokenize(text);
  const found: string[] = [];
  for (let i = 0; i < toks.length; ) {
    let hit: { term: string; n: number } | undefined;
    for (let n = Math.min(3, toks.length - i); n >= 1 && !hit; n--) {
      const gram = toks.slice(i, i + n).map((t) => t.low).join(' ');
      const c = canonical(gram);
      if (!SKILL_SET.has(c)) continue;
      if (n === 1 && CASE_SENSITIVE_SKILLS.has(gram) && !/^[A-Z.]/.test(toks[i].raw)) continue;
      hit = { term: c, n };
    }
    if (!hit && looksTechy(toks[i].raw)) hit = { term: canonical(toks[i].raw), n: 1 };
    if (hit) found.push(hit.term);
    i += hit?.n ?? 1;
  }
  return found;
}

const HEADER_RE =
  /^(minimum |basic |preferred |required |key |desired )?(requirements?|qualifications?|must[- ]haves?|skills|nice[- ]to[- ]haves?|bonus( points)?|responsibilities|about( us| the role| you)?|benefits|perks|what you('ll| will) (need|do|bring)|what we('re| are) looking for|who you are|you have|you bring|the role|duties|compensation)\b/i;
const REQUIRED_HEADER = /requir|must|minimum|basic qualif|^qualifications?\b|need|you have|you bring|looking for|who you are/i;
const OPTIONAL_HEADER = /prefer|nice|bonus|plus|desired/i;

/** "Requirements:" / "## Must have" -> section kind plus any text after the colon. */
function headerOf(line: string): { required: boolean; rest: string } | null {
  const colon = line.indexOf(':');
  const head = (colon >= 0 ? line.slice(0, colon) : line).trim();
  const rest = colon >= 0 ? line.slice(colon + 1).trim() : '';
  if (head.split(/\s+/).length > 6 || !HEADER_RE.test(head)) return null;
  if (colon < 0 && head.split(/\s+/).length > 5) return null;
  return { required: REQUIRED_HEADER.test(head) && !OPTIONAL_HEADER.test(head), rest };
}

const ROLE_RE =
  /\b(engineer|developer|manager|designer|analyst|scientist|architect|intern|consultant|specialist|administrator|lead|director|programmer|researcher|technician)\b/i;

function findTitle(jd: string): string | undefined {
  const labelled = /^\s*(?:job\s+)?(?:title|position|role)\s*:\s*(.+)$/im.exec(jd)?.[1]?.trim();
  if (labelled) return labelled;
  const first = jd.split(/\r?\n/).map((l) => l.replace(/^[#*\s]+/, '').trim()).filter(Boolean).slice(0, 3);
  return first.find((l) => l.split(/\s+/).length <= 8 && ROLE_RE.test(l));
}

export const DEGREE_RANK: Record<string, number> = { associate: 1, bachelor: 2, master: 3, phd: 4 };

const DEGREE_PATTERNS: [string, RegExp][] = [
  ['associate', /\bassociate'?s? degree|\bassociate of\b/i],
  ['bachelor', /\bbachelor|\bundergraduate degree/i],
  ['bachelor', /\b(BS|BA|BSc|BE|BTech|B\.Tech|B\.S\.?|B\.A\.?|B\.E\.?|B\.Sc\.?)(?![A-Za-z])/],
  ['master', /\bmaster'?s?\b|\bmba\b/i],
  ['master', /\b(MS|MSc|MTech|M\.Tech|M\.S\.?|M\.Sc\.?|M\.A\.?)(?![A-Za-z])/],
  ['phd', /\bph\.?\s?d\b|\bdoctora(te|l)\b/i],
];

/** Degree levels named in `text`, e.g. ['bachelor', 'master']. */
export function degreeLevels(text: string): string[] {
  return [...new Set(DEGREE_PATTERNS.filter(([, re]) => re.test(text)).map(([lvl]) => lvl))];
}

/** Hard skills and tools in a job description, weighted by frequency; required sections count double. */
export function extractJdTerms(jd: string): JdTerms {
  const acc = new Map<string, JdTerm>();
  let inRequired = false;
  for (const line of jd.split(/\r?\n/)) {
    let body = line.trim().replace(/^[#*\-•\s]+/, '').trim();
    if (!body) continue;
    const h = headerOf(body);
    if (h) {
      inRequired = h.required;
      body = h.rest;
      if (!body) continue;
    }
    const required = inRequired || /\b(required|must[- ]have|must)\b/i.test(body);
    for (const term of findTerms(body)) {
      const cur = acc.get(term) ?? { term, weight: 0, required: false };
      cur.weight += required ? REQUIRED_WEIGHT : 1;
      cur.required ||= required;
      acc.set(term, cur);
    }
  }
  const terms = [...acc.values()].sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term));
  const levels = degreeLevels(jd).sort((a, b) => DEGREE_RANK[a] - DEGREE_RANK[b]);
  const title = findTitle(jd);
  return { terms, ...(title ? { title } : {}), ...(levels[0] ? { degree: levels[0] } : {}) };
}

const SOFT_PATTERNS: Record<string, RegExp> = Object.fromEntries(
  SOFT_SKILLS.map((s) => [s, new RegExp(`\\b${s.replace(/\s+/g, '[\\s-]')}\\b`, 'i')]),
);
Object.assign(SOFT_PATTERNS, {
  communication: /\bcommunicat/i,
  collaboration: /\bcollaborat/i,
  mentoring: /\bmentor/i,
  'problem solving': /\bproblem[\s-]solv/i,
  teamwork: /\bteam[\s-]?work/i,
  presentation: /\bpresent(ation|ing)/i,
  leadership: /\bleadership\b/i,
});

/** Soft skills named in `text`, in SOFT_SKILLS order. */
export function findSoftSkills(text: string): string[] {
  return SOFT_SKILLS.filter((s) => SOFT_PATTERNS[s].test(text));
}
