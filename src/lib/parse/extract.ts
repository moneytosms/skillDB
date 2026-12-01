import { isoDate, normalizeProfile } from '../profile';
import type { ProfileData } from '../../store/useStore';
import { computeFlags } from './flags';
import { publicLines, type RichLine } from './lines';
import { splitSections, type SectionBlock } from './sections';
import type { ParsedResume, SectionKey } from './types';

// ---------- patterns ----------

const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE = `(?:${MON}\\s+\\d{4}|\\d{1,2}/\\d{4}|\\d{4}-\\d{2}(?!\\d)|\\d{4}(?![\\d-]\\d))`;
const END = `(?:${DATE}|present|current|now|ongoing|today)`;
/** "Mar 2021 - Present", "03/2019 – 06/2021", "2018-07 – 2021-02", "2014 to 2018". */
export const DATE_RANGE = new RegExp(`(?<![\\w/])(${DATE})\\s*(?:-|–|—|to|until)\\s*(${END})(?![\\w/])`, 'i');
const SINGLE_DATE = new RegExp(`(?<![\\w/])(${DATE})(?![\\w/])`, 'i');

export const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
/** 10-15 digit phone numbers with the usual separators: "+1 415 555 0134", "(312) 555-0187". */
export const PHONE = /(?<![\w])\+?\(?\d[\d\s().-]{7,}\d(?![\w])/g;
const URLISH = /^(?:https?:\/\/|www\.)\S+$|^[\w-]+(?:\.[\w-]+)*\.(?:com|dev|io|org|net|me|app|co|ai|xyz|tech|site|page|in|uk|de)(?:\/\S*)?$/i;

const ROLE =
  /\b(?:engineer|developer|manager|director|analyst|designer|scientist|intern|lead|head|consultant|architect|specialist|officer|associate|coordinator|administrator|assistant|president|founder|co-founder|vp|chief|cto|ceo|cfo|technician|researcher|writer|editor|accountant|teacher|professor|lecturer|representative|executive|strategist|programmer|owner|partner|advisor|tester|operator|agent|nurse|recruiter|fellow|trainee|apprentice)s?\b/i;
const INSTITUTION = /\b(?:university|universit[éàa]t?|college|institute|school|academy|polytechnic|conservatory)\b/i;
const DEGREE =
  /\b(?:bachelor|master|doctor|associate|diploma|certificate|high school)\b|(?<![A-Za-z])(?:B\.?\s?S\.?c?|M\.?\s?S\.?c?|B\.?\s?A|M\.?\s?A|Ph\.?\s?D|B\.?\s?Tech|M\.?\s?Tech|B\.?\s?E|M\.?\s?E|B\.?\s?Eng|M\.?\s?Eng|MBA|BBA|BCA|MCA|J\.?D|M\.?D|A-Levels?)\.?(?![A-Za-z])/;
const GPA = /\b(?:c?gpa|grade)\s*[:-]?\s*(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)/i;
const PERCENT = /(\d{2,3}(?:\.\d+)?\s*%)/;
const GLYPH = /^[•\-*▪◦●‣–·■□➢►✓]\s*/;
const SENTENCE_END = /[.!?;]$/;

// ---------- small helpers ----------

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s|,;:–—-]+|[\s|,;:–—-]+$/g, '').trim();
const stripGlyph = (s: string) => s.replace(GLYPH, '').trim();
const hasGlyph = (l: RichLine) => GLYPH.test(l.text) && !/^-\d/.test(l.text);
const titleCase = (s: string) => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase()));
const digits = (s: string) => s.replace(/\D/g, '').length;

/** "Mar 2021" | "03/2021" | "2021-03" | "2021" | "Present" -> "YYYY-MM" | "YYYY" | "Present". */
export function toDate(s: string): string {
  const t = s.trim();
  if (/^(present|current|now|ongoing|today)$/i.test(t)) return 'Present';
  const mmyyyy = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (mmyyyy) return `${mmyyyy[2]}-${mmyyyy[1].padStart(2, '0')}`;
  const iso = isoDate(t);
  return iso ? iso.slice(0, 7) : t;
}

export function findRange(text: string): { start: string; end: string; rest: string } | null {
  const m = DATE_RANGE.exec(text);
  if (!m) return null;
  return { start: toDate(m[1]), end: toDate(m[2]), rest: clean(text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)) };
}

/** Text pieces of a header line: bold runs vs the rest when style is known, else split on separators. */
function pieces(line: RichLine, text: string): string[] {
  const bold = line.parts.filter((p) => p.bold).map((p) => clean(p.text)).filter(Boolean);
  if (bold.length && bold.length < line.parts.length) {
    const head = bold.join(' ');
    let rest = text;
    for (const b of bold) rest = rest.replace(b, ' ');
    rest = clean(rest);
    return [head, rest].filter(Boolean);
  }
  return splitText(text);
}

/** Splits on the first separator that occurs: " at ", "|", dashes, wide gaps, then commas. */
function splitText(text: string): string[] {
  for (const sep of [/\s+at\s+/i, /\s+\|\s+/, /\s+—\s+/, /\s+–\s+/, /\s+-\s+/, /\t|\s{2,}/, /,\s+/]) {
    const parts = text.split(sep).map(clean).filter(Boolean);
    if (parts.length > 1) return parts;
  }
  return text ? [clean(text)] : [];
}

// ---------- profile ----------

function splitContacts(text: string) {
  return text
    .replace(/mailto:/gi, '')
    .split(/\s+[|•·]\s+|\s{2,}|\t|\s+(?=https?:\/\/)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function readProfile(lines: RichLine[], all: RichLine[]) {
  const info: Record<string, string> = {};
  const used = new Set<RichLine>();
  const setUrl = (raw: string) => {
    const url = raw.replace(/[),.;]+$/, '').replace(/\/$/, '');
    const host = url.toLowerCase();
    const key = host.includes('linkedin.com') ? 'linkedin' : host.includes('github.com') ? 'github' : host.includes('leetcode.com') ? 'leetcode' : host.includes('codeforces.com') ? 'codeforces' : 'website';
    if (!info[key]) info[key] = url;
  };

  for (const l of lines) {
    const text = l.text.replace(/mailto:/gi, '');
    const email = EMAIL.exec(text)?.[0];
    if (email && !info.email) {
      info.email = email;
      used.add(l);
    }
    for (const seg of splitContacts(text)) {
      for (const tok of seg.split(/\s+/)) if (!EMAIL.test(tok) && URLISH.test(tok)) (setUrl(tok), used.add(l));
      const phone = [...seg.matchAll(PHONE)].map((m) => m[0].trim()).find((p) => digits(p) >= 10 && digits(p) <= 15);
      if (phone && !info.phone && !DATE_RANGE.test(seg)) (info.phone = phone, used.add(l));
      if (!info.location && /^[A-Z][\p{L} .'-]+,\s*[A-Z][\p{L} .'-]+$/u.test(seg) && !/\d/.test(seg)) (info.location = seg, used.add(l));
    }
  }

  // Name: the largest text in the header that is not contact detail; else the first such line.
  const nameLike = (l: RichLine) => !used.has(l) && /\p{L}/u.test(l.text) && !/[\d@]|https?:|www\./.test(l.text) && l.text.split(/\s+/).length <= 5;
  const pool = lines.filter(nameLike);
  const biggest = pool.reduce<RichLine | null>((b, l) => (!b || l.height > b.height ? l : b), null);
  const nameLine = biggest && biggest.height > 0 ? biggest : pool[0];
  if (nameLine) {
    info.name = titleCase(stripGlyph(nameLine.text));
    used.add(nameLine);
  }

  // Contacts printed elsewhere (sidebar, footer).
  if (!info.email) info.email = EMAIL.exec(all.map((l) => l.text.replace(/mailto:/gi, '')).join('\n'))?.[0] ?? '';
  for (const l of all) {
    for (const tok of l.text.split(/\s+/)) if (/linkedin\.com|github\.com/i.test(tok)) setUrl(tok);
    if (!info.phone && !DATE_RANGE.test(l.text)) {
      const phone = [...l.text.matchAll(PHONE)].map((m) => m[0].trim()).find((p) => digits(p) >= 10 && digits(p) <= 15 && /[\s().+-]/.test(p));
      if (phone) info.phone = phone;
    }
  }

  const prose = lines.filter((l) => !used.has(l) && l.text.split(/\s+/).length >= 6 && !EMAIL.test(l.text));
  info.summary = prose.map((l) => l.text).join(' ');
  return info;
}

// ---------- experience ----------

type RawExp = { header: string[]; line: RichLine | null; start: string; end: string; bullets: string[] };

function splitRoleCompany(e: RawExp): { role: string; company: string } {
  let parts: string[] = [];
  if (e.line) {
    const own = pieces(e.line, findRange(e.line.text)?.rest ?? e.line.text);
    parts = [...e.header, ...own];
  } else parts = [...e.header];
  parts = parts.map(clean).filter(Boolean);
  const atText = parts.join(' ');
  const at = /^(.+?)\s+at\s+(.+)$/i.exec(atText);
  if (at && parts.length <= 2 && !/\s+at\s+/i.test(parts[0]) === false) return { role: clean(at[1]), company: clean(at[2]) };
  if (parts.length === 1) {
    const at1 = /^(.+?)\s+at\s+(.+)$/i.exec(parts[0]);
    if (at1) return { role: clean(at1[1]), company: clean(at1[2]) };
    const split = splitText(parts[0]);
    if (split.length > 1) parts = split;
    else return ROLE.test(parts[0]) ? { role: parts[0], company: '' } : { role: '', company: parts[0] };
  }
  const [a, b] = parts;
  if (ROLE.test(b) && !ROLE.test(a)) return { role: b, company: a };
  return { role: a, company: b ?? '' };
}

function readExperience(lines: RichLine[]) {
  const entries: RawExp[] = [];
  let cur: RawExp | null = null;
  let tail: RichLine[] = []; // header-like lines that may belong to the next entry
  const pushBullet = (l: RichLine, glyph: boolean) => {
    if (!cur) return;
    const text = stripGlyph(l.text);
    const last = cur.bullets.length - 1;
    if (!glyph && last >= 0 && !SENTENCE_END.test(cur.bullets[last])) cur.bullets[last] += ' ' + text;
    else cur.bullets.push(text);
  };
  const flushTail = () => {
    for (const l of tail) {
      if (cur && !cur.bullets.length && cur.header.length + (cur.line ? 1 : 0) < 3) cur.header.push(l.text);
      else pushBullet(l, false);
    }
    tail = [];
  };

  for (const l of lines) {
    const range = findRange(l.text);
    if (range && !hasGlyph(l)) {
      const header = range.rest ? [] : tail.map((t) => t.text);
      if (range.rest) flushTail();
      tail = [];
      cur = { header, line: range.rest ? l : null, start: range.start, end: range.end, bullets: [] };
      entries.push(cur);
      continue;
    }
    if (hasGlyph(l)) {
      flushTail();
      if (!cur) entries.push((cur = { header: [], line: null, start: '', end: '', bullets: [] }));
      pushBullet(l, true);
      continue;
    }
    const prev = cur?.bullets[cur.bullets.length - 1];
    const continuation = prev !== undefined && !SENTENCE_END.test(prev) && !tail.length && (/^[a-z(]/.test(l.text) || (cur?.line && l.x > cur.line.x + 2));
    const headerLike = l.text.split(/\s+/).length <= 8 && !SENTENCE_END.test(l.text) && !/^[a-z]/.test(l.text);
    if (continuation) pushBullet(l, false);
    else if (headerLike) tail.push(l);
    else {
      flushTail();
      if (!cur) entries.push((cur = { header: [], line: null, start: '', end: '', bullets: [] }));
      pushBullet(l, cur.bullets.length > 0 && SENTENCE_END.test(cur.bullets[cur.bullets.length - 1]) ? true : !cur.bullets.length);
    }
  }
  if (tail.length && !cur) entries.push((cur = { header: [], line: null, start: '', end: '', bullets: [] }));
  flushTail();

  return entries
    .map((e) => ({ ...splitRoleCompany(e), startDate: e.start, endDate: e.end, current: e.end === 'Present', bullets: e.bullets.map(clean).filter(Boolean) }))
    .filter((e) => e.role || e.company || e.bullets.length);
}

// ---------- education ----------

type RawEdu = { institution: string; degree: string; startDate: string; endDate: string; cgpa: string; percentage: string };

function splitInstitutionDegree(line: RichLine, text: string): { institution: string; degree: string } {
  const ps = pieces(line, text);
  let institution = '';
  let degree = '';
  const rest: string[] = [];
  for (const p of ps.length > 1 ? ps : []) {
    if (!institution && INSTITUTION.test(p) && !DEGREE.test(p.replace(INSTITUTION, ''))) institution = p;
    else if (!degree && DEGREE.test(p)) degree = p;
    else rest.push(p);
  }
  if (ps.length <= 1 || (!institution && !degree)) {
    const t = clean(text);
    const d = DEGREE.exec(t);
    const i = INSTITUTION.exec(t);
    if (d && i) {
      if (i.index < d.index) return { institution: clean(t.slice(0, d.index)), degree: clean(t.slice(d.index)) };
      const cut = t.slice(0, i.index).search(/\s+(?:at|from)\s+|,\s+|\s+[|–—-]\s+(?=[^|–—-]*$)/i);
      if (cut > 0) return { degree: clean(t.slice(0, cut).replace(/\s+(?:at|from)$/i, '')), institution: clean(t.slice(cut).replace(/^\s*(?:at|from)\s+/i, '')) };
      return { degree: '', institution: t };
    }
    if (i) return { institution: t, degree: '' };
    if (d) return { institution: '', degree: t };
    return { institution: '', degree: '' };
  }
  if (!institution && rest.length) institution = rest.shift()!;
  if (!degree && rest.length) degree = rest.shift()!;
  return { institution, degree };
}

function readEducation(lines: RichLine[]) {
  const out: RawEdu[] = [];
  let cur: RawEdu | null = null;
  const fresh = (): RawEdu => ({ institution: '', degree: '', startDate: '', endDate: '', cgpa: '', percentage: '' });
  for (const l of lines) {
    let text = stripGlyph(l.text);
    const range = findRange(text);
    let start = '';
    let end = '';
    if (range) ({ start, end, rest: text } = range);
    else {
      const single = SINGLE_DATE.exec(text);
      if (single && !GPA.test(text)) {
        end = toDate(single[1]);
        text = clean(text.replace(single[0], ' '));
      }
    }
    const gpa = GPA.exec(text);
    if (gpa) text = clean(text.replace(gpa[0], ' '));
    const pct = gpa ? null : PERCENT.exec(text);
    if (pct) text = clean(text.replace(pct[0], ' '));

    const { institution, degree } = text ? splitInstitutionDegree(l, text) : { institution: '', degree: '' };
    if (!cur || (institution && cur.institution) || (degree && cur.degree && !institution) || (start && cur.startDate)) out.push((cur = fresh()));
    if (institution) cur.institution ||= institution;
    if (degree) cur.degree ||= degree;
    if (start) cur.startDate ||= start;
    if (end) cur.endDate ||= end;
    if (gpa) cur.cgpa ||= gpa[1].replace(/\s+/g, '');
    if (pct) cur.percentage ||= pct[1].replace(/\s+/g, '');
  }
  return out
    .filter((e) => e.institution || e.degree)
    .map((e) => ({ ...e, current: e.endDate === 'Present', ...(e.cgpa ? {} : { cgpa: undefined }), ...(e.percentage ? {} : { percentage: undefined }) }));
}

// ---------- projects ----------

const TECH = /^(?:tech(?:nologies|nology| stack)?|stack|built with|tools)\s*:\s*/i;
const splitList = (s: string) => s.split(/\s*[,;|•·]\s*|\s+\/\s+/).map(clean).filter(Boolean);

function readProjects(lines: RichLine[]) {
  type P = { name: string; description: string[]; technologies: string[]; link: string };
  const out: P[] = [];
  let cur: P | null = null;
  for (const l of lines) {
    let text = l.text;
    const url = text.split(/\s+/).find((t) => /^https?:\/\//i.test(t));
    if (url) text = clean(text.replace(url, ' '));
    if (TECH.test(stripGlyph(text))) {
      if (!cur) out.push((cur = { name: '', description: [], technologies: [], link: '' }));
      cur.technologies.push(...splitList(stripGlyph(text).replace(TECH, '')));
      continue;
    }
    const range = findRange(text);
    if (range) text = range.rest;
    const boldHead = l.parts[0]?.bold && !l.bold && !hasGlyph(l);
    const headerLike = !hasGlyph(l) && text.split(/\s+/).length <= 10 && !SENTENCE_END.test(text) && (l.bold || boldHead || l.height === 0 || !cur || l.x <= (out[0]?.description.length ? 0 : l.x));
    if (text && (boldHead || (headerLike && (!cur || cur.description.length > 0 || !cur.name)))) {
      let name = text;
      let techs: string[] = [];
      const paren = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(text);
      if (paren) ((name = paren[1]), (techs = splitList(paren[2])));
      else if (boldHead) {
        const ps = pieces(l, text);
        name = ps[0];
        if (ps[1]) techs = splitList(ps[1]);
      } else {
        const m = /^(.+?)\s+(?:\||—|–|-)\s+(.+)$/.exec(text);
        if (m) ((name = m[1]), (techs = splitList(m[2])));
      }
      out.push((cur = { name: clean(name), description: [], technologies: techs, link: url ?? '' }));
      continue;
    }
    if (!cur) out.push((cur = { name: '', description: [], technologies: [], link: '' }));
    if (url && !cur.link) cur.link = url;
    if (text) cur.description.push(stripGlyph(text));
  }
  return out
    .filter((p) => p.name || p.description.length)
    .map((p) => ({ name: p.name, description: p.description.join(' '), technologies: [...new Set(p.technologies)], ...(p.link ? { link: p.link } : {}) }));
}

// ---------- skills ----------

function readSkills(lines: RichLine[]) {
  const cats = new Map<string, string[]>();
  const add = (cat: string, items: string[]) => cats.set(cat, [...new Set([...(cats.get(cat) ?? []), ...items])]);
  for (const l of lines) {
    const text = stripGlyph(l.text);
    const m = /^([^:]{1,40}):\s*(.+)$/.exec(text);
    if (m) add(clean(m[1]), splitList(m[2]));
    else add('Skills', splitList(text));
  }
  return [...cats].filter(([, items]) => items.length).map(([category, items]) => ({ category, items }));
}

// ---------- misc ----------

const miscType = (heading: string, line: string) => {
  const h = heading.toLowerCase();
  const cert = /certif|licen/.test(h);
  const award = /award|honou?r|achievement|prize/.test(h);
  if (cert && award) return /certif|certified|licen/i.test(line) ? 'Certification' : 'Award';
  if (cert) return 'Certification';
  if (award) return 'Award';
  if (/publication/.test(h)) return 'Publication';
  if (/volunteer/.test(h)) return 'Volunteering';
  return titleCase(heading.replace(/:$/, '').toLowerCase()).replace(/^\p{L}/u, (c) => c.toUpperCase());
};

function readMisc(block: SectionBlock) {
  const items: { type: string; title: string; subtitle: string; date: string; description: string }[] = [];
  const glyphs = block.lines.some(hasGlyph);
  for (const l of block.lines) {
    if (glyphs && !hasGlyph(l) && items.length) {
      const last = items[items.length - 1];
      last.description = clean(`${last.description} ${l.text}`);
      continue;
    }
    let text = stripGlyph(l.text);
    let date = '';
    const range = findRange(text);
    if (range) ((date = `${range.start} – ${range.end}`), (text = range.rest));
    else {
      const single = SINGLE_DATE.exec(text);
      if (single) ((date = toDate(single[1])), (text = clean(text.replace(single[0], ' '))));
    }
    const m = /^(.+?)(?:\s+[—–|-]\s+|,\s+)(.+)$/.exec(text);
    items.push({ type: miscType(block.heading, l.text), title: clean(m ? m[1] : text), subtitle: m ? clean(m[2]) : '', date, description: '' });
  }
  return items.filter((i) => i.title);
}

// ---------- assembly ----------

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (n: number) => Math.round(n * 100) / 100;

/** Section blocks -> profile (through normalizeProfile) and a 0..1 confidence per section. */
export function linesToProfile(blocks: SectionBlock[]): { profile: ProfileData; confidence: Record<SectionKey, number> } {
  const of = (key: SectionKey) => blocks.filter((b) => b.key === key).flatMap((b) => b.lines);
  const all = blocks.flatMap((b) => b.lines);
  const info = readProfile(of('profile'), all);
  const experience = readExperience(of('experience'));
  const education = readEducation(of('education'));
  const projects = readProjects(of('projects'));
  const skills = readSkills(of('skills'));
  const miscellaneous = blocks.filter((b) => b.key === 'misc').flatMap(readMisc);

  const confidence: Record<SectionKey, number> = {
    profile: round((info.name ? 0.4 : 0) + (info.email ? 0.3 : 0) + (info.phone ? 0.3 : 0)),
    experience: round(avg(experience.map((e) => (e.role ? 0.3 : 0) + (e.company ? 0.3 : 0) + (e.startDate ? 0.2 : 0) + (e.bullets.length ? 0.2 : 0)))),
    education: round(avg(education.map((e) => (e.institution ? 0.4 : 0) + (e.degree ? 0.3 : 0) + (e.startDate || e.endDate ? 0.3 : 0)))),
    projects: round(avg(projects.map((p) => (p.name ? 0.5 : 0) + (p.description ? 0.3 : 0) + (p.technologies.length ? 0.2 : 0)))),
    skills: skills.length ? round(0.7 + 0.3 * (skills.filter((s) => s.category !== 'Skills').length / skills.length)) : 0,
    misc: round(avg(miscellaneous.map((m) => 0.7 + (m.subtitle || m.date ? 0.3 : 0)))),
  };
  const profile = normalizeProfile({ personalInfo: info, experience, education, projects, skills, miscellaneous });
  return { profile, confidence };
}

/** Shared tail of every parser: lines -> sections -> profile -> flags -> ParsedResume. */
export function finishParse(lines: RichLine[], source: ParsedResume['source'], meta: ParsedResume['meta']): ParsedResume {
  const { blocks, headings, nonstandard } = splitSections(lines);
  const { profile, confidence } = linesToProfile(blocks);
  const flags = computeFlags({ profile, meta, nonstandard, hasDates: lines.some((l) => DATE_RANGE.test(l.text)) });
  return { source, profile, lines: publicLines(lines), headings, confidence, flags, meta };
}
