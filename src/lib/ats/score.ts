import { lintBullet, type LintRule } from '../bulletLint';
import type { ParsedResume, ParseFlagId } from '../parse/types';
import type { ProfileData } from '../../store/useStore';
import { DEGREE_RANK, degreeLevels, extractJdTerms, findSoftSkills, findTerms } from './jd';
import { canonical, SKILL_SET } from './synonyms';
import type { AtsBand, AtsCheck, AtsFix, AtsGroup, AtsGroupId, AtsResult, ScoreResume } from './types';
import {
  BANDS,
  BULLET_MAX_WORDS,
  BULLET_MIN_WORDS,
  CONTENT_POINTS,
  FORMAT_POINTS,
  GROUP_LABELS,
  GROUP_MAX,
  JD_POINTS,
  MAX_BULLET_FIXES,
  MAX_FONTS,
  MAX_PAGES,
  METRIC_TARGET_RATIO,
  MIN_YEARS_FOR_TWO_PAGES,
  PARSE_POINTS,
  REPEAT_VERB_MAX,
  SKILLS_MATCH_TARGET,
  TITLE_MATCH_TARGET,
} from './weights';

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function check(
  group: AtsGroupId,
  id: string,
  max: number,
  ratio: number,
  passed: boolean,
  message: string,
  fix?: AtsFix,
): AtsCheck {
  return { id, group, passed, points: round2(max * clamp01(ratio)), max, message, ...(!passed && fix ? { fix } : {}) };
}

const field = (target: string, label: string): AtsFix => ({ kind: 'field', target, label });

export function bandFor(score: number): AtsBand {
  return (BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1]).band;
}

// ---------- parse ----------

function parseChecks(p: ParsedResume): AtsCheck[] {
  const has = (id: ParseFlagId) => p.flags.some((f) => f.id === id);
  const info = p.profile.personalInfo;
  const out: AtsCheck[] = [];

  const textOk = !has('no-text') && p.meta.chars > 0;
  out.push(check('parse', 'parse-text', PARSE_POINTS.text, textOk ? 1 : 0, textOk,
    textOk ? 'Text can be selected and read.' : 'No readable text found. The file looks scanned or image-only, so an ATS sees a blank page.'));

  const sections = (['experience', 'education', 'skills'] as const).filter((k) => p.confidence[k] > 0);
  const missing = (['experience', 'education', 'skills'] as const).filter((k) => p.confidence[k] <= 0);
  const nonstandard = has('nonstandard-headings');
  const headingsOk = missing.length === 0 && !nonstandard;
  out.push(check('parse', 'parse-headings', PARSE_POINTS.headings, (sections.length / 3) * (nonstandard ? 0.5 : 1), headingsOk,
    headingsOk
      ? 'Experience, Education and Skills headings were found.'
      : missing.length
        ? `Missing section headings: ${missing.join(', ')}. Use standard titles like "Experience", "Education", "Skills".`
        : 'Some headings are unusual. Rename them to standard titles like "Experience", "Education", "Skills".',
    missing.includes('skills') ? field('skills', 'Add skills') : undefined));

  const contact: ['name' | 'email' | 'phone', ParseFlagId, string][] = [
    ['name', 'missing-name', 'Name'],
    ['email', 'missing-email', 'Email'],
    ['phone', 'missing-phone', 'Phone number'],
  ];
  for (const [key, flag, label] of contact) {
    const ok = !!info[key].trim() && !has(flag);
    out.push(check('parse', `contact-${key}`, PARSE_POINTS[key], ok ? 1 : 0, ok,
      ok ? `${label} found.` : `${label} not found. Put it in plain text at the top of the page.`,
      field(`personalInfo/${key}`, `Add ${label.toLowerCase()}`)));
  }

  const exp = p.profile.experience;
  const undated = exp.filter((e) => !e.startDate.trim());
  const noDates = has('no-dates');
  const datesOk = undated.length === 0 && !noDates;
  const datesRatio = noDates ? 0 : exp.length ? (exp.length - undated.length) / exp.length : 1;
  out.push(check('parse', 'parse-dates', PARSE_POINTS.dates, datesRatio, datesOk,
    datesOk
      ? 'Every role has a readable start date.'
      : undated.length
        ? `${undated.length} role${undated.length > 1 ? 's have' : ' has'} no readable start date. Use a month and year, e.g. "Mar 2022".`
        : 'No dates could be read. Use a month and year, e.g. "Mar 2022".',
    undated[0] ? field(`experience/${undated[0].id}`, 'Add start date') : undefined));

  const singleCol = !has('multi-column') && p.meta.columns <= 1;
  out.push(check('parse', 'parse-columns', PARSE_POINTS.columns, singleCol ? 1 : 0, singleCol,
    singleCol ? 'Single-column layout reads in order.' : 'Multi-column layout: an ATS may read across columns and mix sections. Use one column.'));

  const imagesOk = !has('text-in-images');
  out.push(check('parse', 'parse-images', PARSE_POINTS.images, imagesOk ? 1 : 0, imagesOk,
    imagesOk ? 'No text hidden in images.' : 'Some text is inside images. An ATS cannot read it: type it as text.'));

  const typeOk = p.source === 'pdf' || p.source === 'docx';
  out.push(check('parse', 'parse-file-type', PARSE_POINTS.fileType, typeOk ? 1 : 0, typeOk,
    typeOk ? `${p.source.toUpperCase()} is a safe file type.` : p.source === 'ocr'
      ? 'Text was only readable with OCR. Submit a PDF with a real text layer or a DOCX.'
      : 'Plain text loses structure. Submit a PDF or DOCX.'));

  return out;
}

// ---------- profile text ----------

type BulletRef = { expId: string; bulletId: string; text: string; ended: boolean };

function bulletsOf(profile: ProfileData): BulletRef[] {
  return profile.experience.flatMap((e) =>
    e.bullets
      .filter((b) => b.text.trim())
      .map((b) => ({ expId: e.id, bulletId: b.id, text: b.text.trim(), ended: !e.current && !!e.endDate.trim() })),
  );
}

function profileText(profile: ProfileData): string {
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

function profileTerms(profile: ProfileData): Set<string> {
  const listed = [
    ...profile.skills.flatMap((s) => s.items),
    ...profile.projects.flatMap((x) => x.technologies),
    ...profile.experience.flatMap((e) => e.bullets.flatMap((b) => b.skills)),
  ];
  return new Set([...listed.map(canonical), ...findTerms(profileText(profile))]);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- jd ----------

const TITLE_STOP = new Set(['senior', 'junior', 'sr', 'jr', 'staff', 'principal', 'i', 'ii', 'iii', 'iv', 'the', 'a', 'an', 'of', 'and', 'for', 'at', 'to', 'in', 'remote', 'hybrid', 'full', 'time', 'contract']);
const titleWords = (s: string) =>
  s.toLowerCase().split(/[^a-z0-9+#.]+/).map((w) => w.replace(/\.+$/, '')).filter((w) => w && !TITLE_STOP.has(w));

function jdChecks(p: ParsedResume, jd: string): { checks: AtsCheck[]; jdMatch: NonNullable<AtsResult['jdMatch']> } {
  const { terms, title, degree } = extractJdTerms(jd);
  const profile = p.profile;
  const have = profileTerms(profile);
  const text = profileText(profile).toLowerCase();
  const isMatched = (term: string) =>
    have.has(term) || (!SKILL_SET.has(term) && new RegExp(`(?<![a-z0-9])${escapeRe(term)}(?![a-z0-9+#])`).test(text));

  const matched = terms.filter((t) => isMatched(t.term));
  const missing = terms.filter((t) => !isMatched(t.term));
  const total = terms.reduce((s, t) => s + t.weight, 0);
  const got = matched.reduce((s, t) => s + t.weight, 0);
  const ratio = total ? got / total : 1;
  const percent = Math.round(ratio * 100);
  const checks: AtsCheck[] = [];

  const missingRequired = missing.filter((t) => t.required).map((t) => t.term);
  const skillsOk = ratio >= SKILLS_MATCH_TARGET;
  checks.push(check('jd', 'jd-skills', JD_POINTS.skills, ratio, skillsOk,
    !terms.length
      ? 'No specific skills or tools found in the job description.'
      : skillsOk
        ? `Covers ${percent}% of the skills the job asks for.`
        : `Covers ${percent}% of the skills the job asks for. Missing${missingRequired.length ? ` (required: ${missingRequired.join(', ')})` : ''}: ${missing.map((t) => t.term).join(', ')}.`,
    field('skills', 'Add missing skills')));

  if (title) {
    const want = titleWords(title);
    const best = Math.max(0, ...profile.experience.map((e) => {
      const has = new Set(titleWords(e.role));
      return want.length ? want.filter((w) => has.has(w)).length / want.length : 1;
    }));
    const ok = best >= TITLE_MATCH_TARGET;
    checks.push(check('jd', 'jd-title', JD_POINTS.title, want.length ? best : 1, ok,
      ok ? `A past role title matches "${title}".` : `No past role title is close to "${title}". If accurate, use the matching title wording.`,
      profile.experience[0] ? field(`experience/${profile.experience[0].id}`, 'Review role title') : undefined));
  } else {
    checks.push(check('jd', 'jd-title', JD_POINTS.title, 1, true, 'No job title found in the job description.'));
  }

  if (degree) {
    const have = Math.max(0, ...profile.education.flatMap((e) => degreeLevels(e.degree).map((l) => DEGREE_RANK[l])));
    const ok = have >= DEGREE_RANK[degree];
    checks.push(check('jd', 'jd-education', JD_POINTS.education, ok ? 1 : 0, ok,
      ok ? `Education meets the ${degree} degree requirement.` : `The job asks for a ${degree} degree and none was found. Write the degree name in full.`,
      profile.education[0] ? field(`education/${profile.education[0].id}`, 'Review degree') : undefined));
  } else {
    checks.push(check('jd', 'jd-education', JD_POINTS.education, 1, true, 'No degree requirement found in the job description.'));
  }

  const soft = findSoftSkills(jd);
  const haveSoft = new Set(findSoftSkills(profileText(profile)));
  const softHit = soft.filter((s) => haveSoft.has(s));
  const softOk = softHit.length === soft.length;
  checks.push(check('jd', 'jd-soft-skills', JD_POINTS.soft, soft.length ? softHit.length / soft.length : 1, softOk,
    !soft.length
      ? 'No soft skills named in the job description.'
      : softOk
        ? 'Shows the soft skills the job names.'
        : `Show these through results in your bullets: ${soft.filter((s) => !haveSoft.has(s)).join(', ')}.`));

  return { checks, jdMatch: { matched: matched.map((t) => t.term), missing: missing.map((t) => t.term), percent } };
}

// ---------- content ----------

const PAST_IRREGULAR = new Set(['led', 'built', 'ran', 'made', 'wrote', 'drove', 'grew', 'cut', 'set', 'won', 'took', 'gave', 'began', 'brought', 'taught', 'sold', 'held', 'met', 'kept', 'spent', 'found', 'rebuilt', 'rewrote', 'overcame', 'oversaw', 'put', 'shut', 'split', 'spun', 'bought', 'thought', 'sent', 'lent', 'chose', 'broke', 'froze']);
const PRESENT_BASE = new Set(['build', 'lead', 'manage', 'develop', 'design', 'create', 'drive', 'own', 'run', 'write', 'maintain', 'implement', 'deliver', 'work', 'help', 'support', 'mentor']);

const firstWord = (t: string) => (t.split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z]/g, '');

function isPresentTense(word: string): boolean {
  if (!word || word.endsWith('ed') || PAST_IRREGULAR.has(word)) return false;
  return PRESENT_BASE.has(word) || word.endsWith('ing') || (word.endsWith('s') && !word.endsWith('ss'));
}

const RULES: { rule: LintRule; id: string; points: number; label: string; why: string }[] = [
  { rule: 'no-metric', id: 'bullet-metric', points: CONTENT_POINTS.metric, label: 'Add a number', why: 'have no number (scale, %, $, time)' },
  { rule: 'weak-verb', id: 'bullet-verb', points: CONTENT_POINTS.verb, label: 'Use a strong verb', why: 'start with a weak verb' },
  { rule: 'length', id: 'bullet-length', points: CONTENT_POINTS.length, label: 'Fix bullet length', why: `are shorter than ${BULLET_MIN_WORDS} or longer than ${BULLET_MAX_WORDS} words` },
  { rule: 'buzzword', id: 'bullet-buzzword', points: CONTENT_POINTS.buzzword, label: 'Remove buzzwords', why: 'use buzzwords' },
  { rule: 'first-person', id: 'bullet-first-person', points: CONTENT_POINTS.firstPerson, label: 'Drop first person', why: 'use I, my or we' },
  { rule: 'passive', id: 'bullet-passive', points: CONTENT_POINTS.passive, label: 'Use active voice', why: 'use passive voice' },
];

const bulletFix = (b: BulletRef, label: string) => field(`experience/${b.expId}/bullets/${b.bulletId}`, label);

/** Aggregate check plus up to MAX_BULLET_FIXES zero-point per-bullet checks (`<id>:<bulletId>`) carrying fixes. */
function ruleChecks(id: string, points: number, ratio: number, failed: BulletRef[], label: string, okMsg: string, failMsg: string): AtsCheck[] {
  const passed = failed.length === 0;
  const out = [check('content', id, points, ratio, passed, passed ? okMsg : failMsg, failed[0] ? bulletFix(failed[0], label) : undefined)];
  for (const b of failed.slice(0, MAX_BULLET_FIXES)) {
    out.push(check('content', `${id}:${b.bulletId}`, 0, 0, false, `"${b.text}"`, bulletFix(b, label)));
  }
  return out;
}

function contentChecks(profile: ProfileData): AtsCheck[] {
  const bullets = bulletsOf(profile);
  const firstExp = profile.experience[0];
  if (!bullets.length) {
    const fix = firstExp ? field(`experience/${firstExp.id}`, 'Add bullets') : undefined;
    const ids = [...RULES.map((r) => [r.id, r.points] as const), ['bullet-tense', CONTENT_POINTS.tense] as const, ['bullet-repetition', CONTENT_POINTS.repetition] as const];
    return ids.map(([id, pts]) => check('content', id, pts, 0, false, 'No experience bullets found. Add 3-5 bullets per role.', fix));
  }

  const issues = new Map(bullets.map((b) => [b.bulletId, lintBullet(b.text)]));
  // Worst first: most issues, then original order (stable sort).
  const ranked = [...bullets].sort((a, b) => issues.get(b.bulletId)!.length - issues.get(a.bulletId)!.length);
  const out: AtsCheck[] = [];

  for (const r of RULES) {
    const failed = ranked.filter((b) => issues.get(b.bulletId)!.some((i) => i.rule === r.rule));
    const n = bullets.length;
    const ratio = r.rule === 'no-metric' ? (n - failed.length) / n / METRIC_TARGET_RATIO : (n - failed.length) / n;
    const passed = r.rule === 'no-metric' ? (n - failed.length) / n >= METRIC_TARGET_RATIO : failed.length === 0;
    const msg = `${failed.length} of ${n} bullets ${r.why}.`;
    const checks = ruleChecks(r.id, r.points, ratio, passed ? [] : failed, r.label, r.rule === 'no-metric' ? `${n - failed.length} of ${n} bullets carry a number.` : `No bullets ${r.why}.`, msg);
    out.push(...checks);
  }

  const ended = bullets.filter((b) => b.ended);
  const wrongTense = ended.filter((b) => isPresentTense(firstWord(b.text)));
  out.push(...ruleChecks('bullet-tense', CONTENT_POINTS.tense, ended.length ? (ended.length - wrongTense.length) / ended.length : 1, wrongTense, 'Use past tense',
    'Past roles use past tense.', `${wrongTense.length} bullet${wrongTense.length > 1 ? 's' : ''} in past roles use present tense. Write finished work in past tense.`));

  const byVerb = new Map<string, BulletRef[]>();
  for (const b of bullets) {
    const w = firstWord(b.text);
    if (w) byVerb.set(w, [...(byVerb.get(w) ?? []), b]);
  }
  const overused = [...byVerb.entries()].filter(([, bs]) => bs.length > REPEAT_VERB_MAX).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const extra = overused.flatMap(([, bs]) => bs.slice(REPEAT_VERB_MAX));
  out.push(...ruleChecks('bullet-repetition', CONTENT_POINTS.repetition, 1 - overused.length / 3, extra, 'Vary the verb',
    `No opening verb used more than ${REPEAT_VERB_MAX} times.`,
    `Opening verbs repeat: ${overused.map(([w, bs]) => `"${w}" ${bs.length} times`).join(', ')}. Vary them.`));

  return out;
}

// ---------- format ----------

const DATE_STYLES: [string, RegExp][] = [
  ['month name', /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}\b/i],
  ['MM/YYYY', /\b(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/],
  ['YYYY-MM', /\b(19|20)\d{2}-(0[1-9]|1[0-2])\b/],
];

const monthIndex = (d: string): number | undefined => {
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(d.trim());
  return m ? Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0) : undefined;
};

/** Total years worked, overlaps merged. Current roles end at the latest date on the resume (no clock: deterministic). */
export function experienceYears(profile: ProfileData): number {
  const all = profile.experience.flatMap((e) => [e.startDate, e.endDate]).concat(profile.education.flatMap((e) => [e.startDate, e.endDate]));
  const latest = Math.max(-Infinity, ...all.map(monthIndex).filter((n): n is number => n !== undefined));
  const ranges = profile.experience
    .map((e) => {
      const s = monthIndex(e.startDate);
      const end = e.current || !e.endDate.trim() ? latest : monthIndex(e.endDate);
      return s !== undefined && end !== undefined && Number.isFinite(end) && end >= s ? [s, end + 1] : undefined;
    })
    .filter((r): r is number[] => !!r)
    .sort((a, b) => a[0] - b[0]);
  let months = 0;
  let curEnd = -Infinity;
  for (const [s, e] of ranges) {
    const from = Math.max(s, curEnd);
    if (e > from) months += e - from;
    curEnd = Math.max(curEnd, e);
  }
  return months / 12;
}

function formatChecks(p: ParsedResume): AtsCheck[] {
  const out: AtsCheck[] = [];
  const pages = p.meta.pages;

  const pagesOk = pages <= MAX_PAGES;
  out.push(check('format', 'format-pages', FORMAT_POINTS.pages, pagesOk ? 1 : MAX_PAGES / pages, pagesOk,
    pages <= 0 ? 'Page count not available.' : pagesOk ? `${pages} page${pages > 1 ? 's' : ''}.` : `${pages} pages. Keep it to ${MAX_PAGES} at most.`));

  const fonts = p.meta.fonts.length;
  const fontsOk = fonts <= MAX_FONTS;
  out.push(check('format', 'format-fonts', FORMAT_POINTS.fonts, fontsOk ? 1 : MAX_FONTS / fonts, fontsOk,
    fonts === 0 ? 'Font count not available.' : fontsOk ? `${fonts} font${fonts > 1 ? 's' : ''}.` : `${fonts} fonts. Use ${MAX_FONTS} at most.`));

  const styles = DATE_STYLES.filter(([, re]) => p.lines.some((l) => re.test(l.text))).map(([s]) => s);
  const datesOk = styles.length <= 1;
  out.push(check('format', 'format-date-style', FORMAT_POINTS.dateFormat, datesOk ? 1 : 0, datesOk,
    datesOk ? 'Dates use one format.' : `Dates mix formats (${styles.join(', ')}). Pick one, e.g. "Mar 2022".`));

  const years = experienceYears(p.profile);
  const lengthOk = !(pages > 1 && years < MIN_YEARS_FOR_TWO_PAGES);
  out.push(check('format', 'format-length', FORMAT_POINTS.length, lengthOk ? 1 : 0, lengthOk,
    lengthOk ? 'Length fits the experience shown.' : `${pages} pages for under ${MIN_YEARS_FOR_TWO_PAGES} years of experience. Cut to one page.`));

  return out;
}

// ---------- score ----------

export const scoreResume: ScoreResume = ({ parsed, jd }) => {
  const hasJd = !!jd?.trim();
  const jdPart = hasJd ? jdChecks(parsed, jd!) : undefined;
  const checks = [...parseChecks(parsed), ...(jdPart?.checks ?? []), ...contentChecks(parsed.profile), ...formatChecks(parsed)];
  const ids: AtsGroupId[] = hasJd ? ['parse', 'jd', 'content', 'format'] : ['parse', 'content', 'format'];
  const groups: AtsGroup[] = ids.map((id) => ({
    id,
    label: GROUP_LABELS[id],
    score: round2(checks.filter((c) => c.group === id).reduce((s, c) => s + c.points, 0)),
    max: GROUP_MAX[id],
  }));
  const earned = groups.reduce((s, g) => s + g.score, 0);
  const max = groups.reduce((s, g) => s + g.max, 0);
  const score = Math.max(0, Math.min(100, Math.round((earned / max) * 100)));
  return { score, band: bandFor(score), groups, checks, ...(jdPart ? { jdMatch: jdPart.jdMatch } : {}) };
};
