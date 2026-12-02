import type { Job } from './types';

export type Extracted = Partial<Pick<Job, 'company' | 'role' | 'location' | 'remote' | 'salaryMin' | 'salaryMax' | 'currency' | 'url'>>;

const NAME = "[A-Z][\\w&.'-]*(?:\\s+[A-Z][\\w&.'-]*){0,3}";
const NOT_A_NAME = new Set(['us', 'the', 'role', 'job', 'team', 'me', 'you', 'remote', 'home', 'anywhere', 'our', 'we', 'least']);
const TITLE = /\b(engineer|developer|manager|designer|analyst|scientist|intern|lead|architect)\b/i;
const COUNTRY = 'United States|USA|UK|United Kingdom|Canada|Germany|France|India|Ireland|Netherlands|Australia|Singapore|Spain|Italy|Poland|Japan|Brazil|Mexico|Sweden|Israel|[A-Z]{2}';
const CITY_LINE = new RegExp(`^([A-Z][A-Za-z.'\\- ]{1,40}),\\s*(${COUNTRY})$`);
const SEGMENT = /\s*[·•|]\s*/;
const URL_RE = /https?:\/\/[^\s<>"'\])]+/i;
const SALARY_KEYWORD = /salary|compensation|\bpay\b|\bbase\b|\bOTE\b|per (?:year|annum|hour)|annual|\/\s?(?:yr|year|hr|hour)/i;
const CURRENCY = "[$£€]|(?:USD|EUR|GBP|INR|CAD)\\b";
const AMOUNT = `(?:(${CURRENCY})\\s?)?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(?:\\s*([kK])\\b)?`;
const RANGE = new RegExp(`${AMOUNT}\\s*(?:-|–|—|to)\\s*${AMOUNT}`, 'gi');
const SINGLE = new RegExp(AMOUNT, 'gi');
const SYMBOLS: Record<string, string> = { $: 'USD', '£': 'GBP', '€': 'EUR' };

type Amount = { value: number; cur?: string; k: boolean };

const toAmount = (cur: string | undefined, digits: string, k: string | undefined): Amount => {
  const n = Number(digits.replace(/,/g, ''));
  return { value: k ? n * 1000 : n, cur: cur ? (SYMBOLS[cur] ?? cur.toUpperCase()) : undefined, k: !!k };
};

/** A plausible salary figure: written with k, or at least 1000 (so "5 to 10 years" is ignored). */
const usable = (a: Amount) => a.k || a.value >= 1000;

const stripParens = (s: string) => s.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

function cleanName(raw: string | undefined): string | undefined {
  const v = raw?.replace(/[.,;:!]+$/, '').trim();
  if (!v || NOT_A_NAME.has(v.toLowerCase())) return undefined;
  return v;
}

/** Value of the first "Label: value" line whose label matches `names`. */
function labeled(lines: string[], names: string): string | undefined {
  const re = new RegExp(`^(?:${names})\\s*:\\s*(.+)$`, 'i');
  for (const line of lines) {
    const m = line.match(re);
    if (m) return m[1].trim();
  }
  return undefined;
}

function findCompany(lines: string[]): string | undefined {
  const candidates: (() => string | undefined)[] = [
    () => labeled(lines, 'Company|Employer|Organi[sz]ation'),
    () => lines.slice(0, 3).map((l) => l.match(new RegExp(`\\bat\\s+(${NAME})`))?.[1]).find(Boolean),
    () => lines.map((l) => l.match(new RegExp(`^(${NAME})\\s+(?:is|are)\\s+(?:hiring|looking|seeking)\\b`))?.[1]).find(Boolean),
    () => lines.map((l) => l.match(new RegExp(`^#*\\s*About\\s+(${NAME})[.:]?$`))?.[1]).find(Boolean),
  ];
  for (const find of candidates) {
    const raw = find();
    const name = raw ? cleanName(stripParens(raw)) : undefined;
    if (name) return name;
  }
  return undefined;
}

function findRole(lines: string[]): string | undefined {
  const label = labeled(lines, 'Job Title|Title|Role|Position');
  if (label && stripParens(label)) return stripParens(label);
  const first = lines[0];
  if (!first || first.length >= 80 || /\bis (?:hiring|looking)\b/i.test(first)) return undefined;
  const head = stripParens(first.split(/\s+(?:at|@|-|–|—|\|)\s+/)[0]);
  return TITLE.test(head) && head.length < 80 ? head : undefined;
}

function findLocation(lines: string[]): string | undefined {
  const label = labeled(lines, 'Location|Job Location|Office');
  if (label) {
    const v = stripParens(label);
    if (v && !/^remote/i.test(v)) return v;
  }
  for (const line of lines.slice(0, 10)) {
    for (const segment of line.split(SEGMENT)) {
      const m = stripParens(segment).match(CITY_LINE);
      if (m) return `${m[1].trim()}, ${m[2]}`;
    }
  }
  return undefined;
}

function findRemote(text: string): Extracted['remote'] {
  if (/\bhybrid\b/i.test(text)) return 'hybrid';
  if (/\bremote\b/i.test(text) && !/\b(?:not|no)\s+(?:a\s+)?remote\b/i.test(text)) return 'remote';
  if (/\bon[- ]?site\b|\bin[- ]office\b/i.test(text)) return 'onsite';
  return undefined;
}

function findSalary(lines: string[]): Pick<Extracted, 'salaryMin' | 'salaryMax' | 'currency'> | undefined {
  // Lines that name a salary come first, so a stray "$1,000,000 funding" loses to a real pay line.
  const ordered = [...lines.filter((l) => SALARY_KEYWORD.test(l)), ...lines.filter((l) => !SALARY_KEYWORD.test(l))];
  for (const line of ordered) {
    for (const m of line.matchAll(RANGE)) {
      const lo = toAmount(m[1], m[2], m[3]);
      const hi = toAmount(m[4], m[5], m[6]);
      if (usable(lo) && usable(hi) && (lo.cur || hi.cur || lo.k || hi.k)) {
        const currency = lo.cur ?? hi.cur;
        return { salaryMin: lo.value, salaryMax: hi.value, ...(currency ? { currency } : {}) };
      }
    }
    for (const m of line.matchAll(SINGLE)) {
      const a = toAmount(m[1], m[2], m[3]);
      if (usable(a) && (a.cur || a.k)) return { salaryMin: a.value, ...(a.cur ? { currency: a.cur } : {}) };
    }
  }
  return undefined;
}

function findUrl(text: string): string | undefined {
  const m = text.match(URL_RE);
  return m ? m[0].replace(/[.,;:!?]+$/, '') : undefined;
}

/** Rule-based company/role/location/remote/salary/url from a pasted job description. Returns only what it found. */
export function extractJob(text: string): Extracted {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: Extracted = {};
  const company = findCompany(lines);
  const role = findRole(lines);
  const location = findLocation(lines);
  const remote = findRemote(text);
  const salary = findSalary(lines);
  const url = findUrl(text);
  if (company) out.company = company;
  if (role) out.role = role;
  if (location) out.location = location;
  if (remote) out.remote = remote;
  if (salary) Object.assign(out, salary);
  if (url) out.url = url;
  return out;
}
