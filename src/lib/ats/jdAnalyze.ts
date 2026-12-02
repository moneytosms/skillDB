import { extractJdTerms, findSoftSkills } from './jd';

export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'staff' | 'unknown';

export type RedFlag = { id: string; label: string; detail: string };

export type JdAnalysis = {
  seniority: Seniority;
  yearsRequired?: number;
  required: string[];
  preferred: string[];
  softSkills: string[];
  degree?: string;
  redFlags: RedFlag[];
};

const LEVEL_KEYWORDS: [Seniority, RegExp][] = [
  ['intern', /\bintern\b/i],
  ['junior', /\b(junior|entry[- ]level|entry)\b/i],
  ['senior', /\b(senior|sr\.)/i],
  ['staff', /\b(staff|principal|lead)\b/i],
];

const YEARS_PLUS_RE = /(\d{1,2})\s*\+\s*years?/gi;
const YEARS_EXPERIENCE_RE = /(\d{1,2})\s+years?\s+(?:of\s+)?(?:relevant\s+|professional\s+|industry\s+)?experience/gi;

function seniorityFromYears(years: number | undefined): Seniority {
  if (years === undefined) return 'unknown';
  if (years <= 2) return 'junior';
  if (years <= 5) return 'mid';
  return 'senior';
}

function maxYears(text: string): number | undefined {
  const found = [...text.matchAll(YEARS_PLUS_RE), ...text.matchAll(YEARS_EXPERIENCE_RE)].map((m) => Number(m[1]));
  return found.length ? Math.max(...found) : undefined;
}

function levelFrom(text: string): Seniority | undefined {
  return LEVEL_KEYWORDS.find(([, re]) => re.test(text))?.[0];
}

/** Deterministic read of a job description: level, requirements, soft skills and red flags. */
export function analyzeJd(jd: string): JdAnalysis {
  const { terms, title, degree } = extractJdTerms(jd);
  const yearsRequired = maxYears(jd);
  const seniority = (title && levelFrom(title)) || levelFrom(jd) || seniorityFromYears(yearsRequired);
  const hasSalary = /[$£€]/.test(jd) || /salary\D{0,20}\d/i.test(jd);

  const redFlags: RedFlag[] = [];
  const flag = (id: string, label: string, detail: string) => redFlags.push({ id, label, detail });

  if (/\b(rockstar|ninja|guru|wizard)s?\b/i.test(jd)) {
    flag('buzzword', 'Buzzword title', 'Uses vague hype words such as rockstar or ninja instead of a clear role.');
  }
  if (/wear many hats/i.test(jd)) {
    flag('many-hats', 'Many hats', 'Expects you to wear many hats, which often means an unclear scope.');
  }
  const compensated = /compensat|overtime|stipend|time off in lieu/i.test(jd);
  if (/24\s*\/\s*7|\b24x7\b/i.test(jd) || (/on[- ]call/i.test(jd) && !compensated) || /available weekends/i.test(jd)) {
    flag(
      'always-on',
      'Always on',
      'Mentions 24/7 coverage, on-call or weekend availability without clear compensation.',
    );
  }
  if (/\bunpaid\b|volunteer|commission[- ]only/i.test(jd)) {
    flag('unpaid', 'Unpaid work', 'Mentions unpaid, volunteer or commission-only work.');
  }
  if (/\b(junior|intern|entry)\b/i.test(title ?? '') && yearsRequired !== undefined && yearsRequired >= 5) {
    flag(
      'years-mismatch',
      'Experience mismatch',
      `Junior-level title but asks for ${yearsRequired}+ years of experience.`,
    );
  }
  if (!hasSalary && /competitive/i.test(jd)) {
    flag('no-pay', 'No salary shown', 'Says "competitive" pay but gives no salary figure.');
  }

  return {
    seniority,
    ...(yearsRequired !== undefined ? { yearsRequired } : {}),
    required: terms.filter((t) => t.required).map((t) => t.term),
    preferred: terms.filter((t) => !t.required).map((t) => t.term),
    softSkills: findSoftSkills(jd),
    ...(degree ? { degree } : {}),
    redFlags,
  };
}
