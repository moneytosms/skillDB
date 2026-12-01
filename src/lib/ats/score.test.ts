import { describe, expect, it } from 'vitest';
import type { ParsedResume, TextLine } from '../parse/types';
import type { Experience, ProfileData } from '../../store/useStore';
import { emptyProfile } from '../profile';
import { bandFor, experienceYears, scoreResume } from './score';
import type { AtsCheck } from './types';
import { BANDS, CONTENT_POINTS, FORMAT_POINTS, GROUP_MAX, JD_POINTS, PARSE_POINTS } from './weights';

const line = (text: string): TextLine => ({ text, page: 1, x: 0, y: 0, height: 10, bold: false });

const GOOD_BULLETS = [
  'Built a billing pipeline in Python serving 2M users across 4 regions',
  'Cut p99 latency by 40% on 12 PostgreSQL services by rewriting the cache',
  'Led a team of 5 engineers shipping a Kubernetes migration in 3 months',
  'Designed REST APIs in TypeScript handling 10k requests per second at peak',
];

const exp = (over: Partial<Experience> = {}, bullets: string[] = GOOD_BULLETS): Experience => ({
  id: 'e1',
  company: 'Acme',
  role: 'Backend Engineer',
  startDate: '2018-01',
  endDate: '2021-12',
  current: false,
  bullets: bullets.map((text, i) => ({ id: `b${i + 1}`, text, skills: [] })),
  ...over,
});

const goodProfile = (): ProfileData => ({
  ...emptyProfile(),
  personalInfo: {
    ...emptyProfile().personalInfo,
    name: 'Priya Raman',
    email: 'priya@example.com',
    phone: '+1 415 555 0134',
    summary: 'Backend engineer who mentors and collaborates across teams with clear communication.',
  },
  experience: [exp()],
  education: [{ id: 'ed1', institution: 'State U', degree: 'Bachelor of Science in Computer Science', startDate: '2014-08', endDate: '2018-05', current: false }],
  skills: [{ id: 's1', category: 'Tech', items: ['Python', 'TypeScript', 'PostgreSQL', 'k8s', 'Docker', 'AWS'] }],
});

function makeParsed(overrides: Partial<Omit<ParsedResume, 'meta'>> & { meta?: Partial<ParsedResume['meta']> } = {}): ParsedResume {
  const { meta, ...rest } = overrides;
  return {
    source: 'pdf',
    profile: goodProfile(),
    lines: [line('Priya Raman'), line('Jan 2018 - Dec 2021'), line('Aug 2014 - May 2018')],
    headings: ['Experience', 'Education', 'Skills'],
    confidence: { profile: 1, experience: 1, education: 1, skills: 1, projects: 0, misc: 0 },
    flags: [],
    ...rest,
    meta: { pages: 1, fonts: ['Inter'], chars: 2000, columns: 1, lowTextPages: [], ...meta },
  };
}

const flag = (id: ParsedResume['flags'][number]['id']) => [{ id, severity: 'warn' as const, message: id }];
const get = (checks: AtsCheck[], id: string) => {
  const c = checks.find((x) => x.id === id);
  if (!c) throw new Error(`no check ${id}`);
  return c;
};
const run = (p: ParsedResume, jd?: string) => scoreResume({ parsed: p, jd });
const withProfile = (fn: (p: ProfileData) => void) => {
  const profile = goodProfile();
  fn(profile);
  return makeParsed({ profile });
};

const JD = `Backend Engineer
Acme is hiring.

Requirements:
- Python and PostgreSQL
- Kubernetes in production
- Bachelor's degree in CS

Nice to have:
- Docker, AWS
Strong communication.`;

// Field targets allowed by the grammar in types.ts.
const TARGET_RE =
  /^(personalInfo\/\w+|experience\/[^/]+(\/bullets\/[^/]+)?|education\/[^/]+|projects\/[^/]+|skills|miscellaneous\/[^/]+)$/;

describe('weights', () => {
  it('per-check points sum to each group max', () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(PARSE_POINTS)).toBe(GROUP_MAX.parse);
    expect(sum(JD_POINTS)).toBe(GROUP_MAX.jd);
    expect(sum(CONTENT_POINTS)).toBe(GROUP_MAX.content);
    expect(sum(FORMAT_POINTS)).toBe(GROUP_MAX.format);
    expect(sum(GROUP_MAX)).toBe(100);
  });

  it('group maxima match check maxima in a result', () => {
    const r = run(makeParsed(), JD);
    for (const g of r.groups) {
      expect(r.checks.filter((c) => c.group === g.id).reduce((s, c) => s + c.max, 0)).toBe(g.max);
    }
  });
});

describe('bands', () => {
  it.each([
    [100, 'strong'], [85, 'strong'], [84, 'good'], [75, 'good'], [74, 'fair'], [60, 'fair'], [59, 'needs-work'], [0, 'needs-work'],
  ] as const)('%i -> %s', (score, band) => {
    expect(bandFor(score)).toBe(band);
  });

  it('BANDS are ordered high to low', () => {
    expect(BANDS.map((b) => b.min)).toEqual([85, 75, 60, 0]);
  });
});

describe('overall score', () => {
  it('a strong resume scores >= 85 with and without a JD', () => {
    const p = makeParsed();
    expect(run(p).score).toBeGreaterThanOrEqual(85);
    expect(run(p, JD).score).toBeGreaterThanOrEqual(85);
    expect(run(p, JD).band).toBe('strong');
  });

  it('an empty resume scores < 60', () => {
    const r = run(makeParsed({ profile: emptyProfile(), lines: [], headings: [], confidence: { profile: 0, experience: 0, education: 0, skills: 0, projects: 0, misc: 0 }, meta: { chars: 0 } }));
    expect(r.score).toBeLessThan(60);
    expect(r.band).toBe('needs-work');
  });

  it('without a JD the jd group is omitted and the score rescales to 0..100', () => {
    const r = run(makeParsed());
    expect(r.groups.map((g) => g.id)).toEqual(['parse', 'content', 'format']);
    expect(r.checks.some((c) => c.group === 'jd')).toBe(false);
    expect(r.jdMatch).toBeUndefined();
    const earned = r.groups.reduce((s, g) => s + g.score, 0);
    expect(r.score).toBe(Math.round((earned / 65) * 100));
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThanOrEqual(0);
  });

  it('a blank JD counts as no JD', () => {
    expect(run(makeParsed(), '   ').groups.map((g) => g.id)).not.toContain('jd');
  });

  it('is deterministic', () => {
    const p = makeParsed();
    expect(run(p, JD)).toEqual(run(p, JD));
    expect(run(p)).toEqual(run(p));
  });

  it('every failed check with a fix uses the target grammar', () => {
    const p = withProfile((pr) => {
      pr.personalInfo.email = '';
      pr.experience = [exp({ startDate: '' }, ['Helped with stuff', 'Worked on things I liked', 'Helped the team', 'Helped again'])];
    });
    const r = run(p, JD);
    const fixes = r.checks.filter((c) => c.fix);
    expect(fixes.length).toBeGreaterThan(3);
    for (const c of fixes) {
      expect(c.passed).toBe(false);
      expect(c.fix!.kind).toBe('field');
      expect(c.fix!.target).toMatch(TARGET_RE);
    }
  });
});

describe('parse group', () => {
  it('text extractable: pass, and fail on no-text flag', () => {
    expect(get(run(makeParsed()).checks, 'parse-text').passed).toBe(true);
    const c = get(run(makeParsed({ flags: flag('no-text') })).checks, 'parse-text');
    expect(c).toMatchObject({ passed: false, points: 0 });
  });

  it('standard headings: pass, fail when a section is missing, half credit for nonstandard', () => {
    expect(get(run(makeParsed()).checks, 'parse-headings').passed).toBe(true);
    const missing = get(run(makeParsed({ confidence: { profile: 1, experience: 1, education: 1, skills: 0, projects: 0, misc: 0 } })).checks, 'parse-headings');
    expect(missing.passed).toBe(false);
    expect(missing.fix?.target).toBe('skills');
    const odd = get(run(makeParsed({ flags: flag('nonstandard-headings') })).checks, 'parse-headings');
    expect(odd).toMatchObject({ passed: false, points: PARSE_POINTS.headings / 2 });
  });

  it('contact fields: each missing field fails with a personalInfo fix', () => {
    expect(get(run(makeParsed()).checks, 'contact-email').passed).toBe(true);
    const p = withProfile((pr) => {
      pr.personalInfo.phone = '';
      pr.personalInfo.name = '';
    });
    const r = run(p);
    expect(get(r.checks, 'contact-phone').fix).toEqual({ kind: 'field', target: 'personalInfo/phone', label: 'Add phone number' });
    expect(get(r.checks, 'contact-name').fix?.target).toBe('personalInfo/name');
    expect(get(r.checks, 'contact-email').passed).toBe(true);
    expect(get(run(makeParsed({ flags: flag('missing-email') })).checks, 'contact-email').passed).toBe(false);
  });

  it('dates: fail when a role has no start date, fix targets that role', () => {
    expect(get(run(makeParsed()).checks, 'parse-dates').passed).toBe(true);
    const p = withProfile((pr) => pr.experience.push(exp({ id: 'e2', startDate: '' })));
    const c = get(run(p).checks, 'parse-dates');
    expect(c).toMatchObject({ passed: false, points: PARSE_POINTS.dates / 2 });
    expect(c.fix?.target).toBe('experience/e2');
  });

  it('single column: fail on multi-column flag or 2 columns', () => {
    expect(get(run(makeParsed()).checks, 'parse-columns').passed).toBe(true);
    expect(get(run(makeParsed({ flags: flag('multi-column') })).checks, 'parse-columns').passed).toBe(false);
    expect(get(run(makeParsed({ meta: { columns: 2 } })).checks, 'parse-columns').passed).toBe(false);
  });

  it('text in images fails', () => {
    expect(get(run(makeParsed()).checks, 'parse-images').passed).toBe(true);
    expect(get(run(makeParsed({ flags: flag('text-in-images') })).checks, 'parse-images').passed).toBe(false);
  });

  it('file type: pdf and docx pass, ocr and text lose points', () => {
    expect(get(run(makeParsed({ source: 'docx' })).checks, 'parse-file-type').passed).toBe(true);
    expect(get(run(makeParsed({ source: 'ocr' })).checks, 'parse-file-type').points).toBe(0);
    expect(get(run(makeParsed({ source: 'text' })).checks, 'parse-file-type').passed).toBe(false);
  });
});

describe('jd group', () => {
  it('matches synonyms (k8s in skills vs Kubernetes in the JD)', () => {
    const r = run(makeParsed(), 'Requirements:\n- Kubernetes');
    expect(r.jdMatch).toEqual({ matched: ['kubernetes'], missing: [], percent: 100 });
    expect(get(r.checks, 'jd-skills').passed).toBe(true);
  });

  it('jdMatch percent is weighted by frequency', () => {
    const r = run(makeParsed(), 'Python, Python, Python and Rust');
    expect(r.jdMatch).toEqual({ matched: ['python'], missing: ['rust'], percent: 75 });
  });

  it('missing skills fail with a skills fix', () => {
    const c = get(run(makeParsed(), 'Scala, Haskell, Elixir').checks, 'jd-skills');
    expect(c).toMatchObject({ passed: false, points: 0 });
    expect(c.fix?.target).toBe('skills');
    expect(c.message).toMatch(/scala/);
  });

  it('a missing required skill costs more than a missing optional one', () => {
    const optional = run(makeParsed(), 'Python\nPython\nRust');
    const required = run(makeParsed(), 'Python\nPython\nRequirements:\n- Rust');
    expect(get(required.checks, 'jd-skills').points).toBeLessThan(get(optional.checks, 'jd-skills').points);
    expect(required.jdMatch!.percent).toBeLessThan(optional.jdMatch!.percent);
    expect(get(required.checks, 'jd-skills').message).toMatch(/required: rust/);
  });

  it('job title: pass on matching role, fail otherwise', () => {
    expect(get(run(makeParsed(), 'Senior Backend Engineer\nPython').checks, 'jd-title').passed).toBe(true);
    const c = get(run(makeParsed(), 'Product Designer\nFigma').checks, 'jd-title');
    expect(c).toMatchObject({ passed: false, points: 0 });
    expect(c.fix?.target).toBe('experience/e1');
  });

  it('education: pass when the degree level is met, fail when below', () => {
    expect(get(run(makeParsed(), "Bachelor's degree required").checks, 'jd-education').passed).toBe(true);
    const c = get(run(makeParsed(), "Master's degree required").checks, 'jd-education');
    expect(c.passed).toBe(false);
    expect(c.fix?.target).toBe('education/ed1');
  });

  it('soft skills: pass when shown, fail when missing', () => {
    expect(get(run(makeParsed(), 'Strong communication').checks, 'jd-soft-skills').passed).toBe(true);
    const c = get(run(makeParsed(), 'Proven negotiation').checks, 'jd-soft-skills');
    expect(c).toMatchObject({ passed: false, points: 0, max: JD_POINTS.soft });
  });
});

describe('content group', () => {
  it('all content checks pass on strong bullets', () => {
    const r = run(makeParsed());
    for (const id of ['bullet-metric', 'bullet-verb', 'bullet-length', 'bullet-buzzword', 'bullet-first-person', 'bullet-passive', 'bullet-tense', 'bullet-repetition']) {
      expect(get(r.checks, id).passed).toBe(true);
    }
    expect(r.groups.find((g) => g.id === 'content')!.score).toBe(GROUP_MAX.content);
  });

  it('metrics: fail under the target ratio, with per-bullet fixes', () => {
    const p = withProfile((pr) => (pr.experience = [exp({}, ['Built the billing pipeline for the payments team', 'Rewrote the deploy scripts for the platform group', 'Cut costs by 30% on the main cluster'])]));
    const r = run(p);
    const c = get(r.checks, 'bullet-metric');
    expect(c.passed).toBe(false);
    expect(c.fix).toEqual({ kind: 'field', target: 'experience/e1/bullets/b1', label: 'Add a number' });
    expect(get(r.checks, 'bullet-metric:b2')).toMatchObject({ passed: false, points: 0, max: 0, fix: { target: 'experience/e1/bullets/b2' } });
    expect(r.checks.some((x) => x.id === 'bullet-metric:b3')).toBe(false);
  });

  it('weak verbs, first person, passive, buzzwords and length each fail', () => {
    const p = withProfile((pr) => (pr.experience = [exp({}, ['Helped my team ship 3 synergy releases', 'Was tasked with 4 reports that were reviewed by 2 leads', 'Did 5 things'])]));
    const r = run(p);
    for (const id of ['bullet-verb', 'bullet-first-person', 'bullet-passive', 'bullet-buzzword', 'bullet-length']) {
      expect(get(r.checks, id).passed).toBe(false);
    }
  });

  it('per-bullet fixes are capped and worst bullets come first', () => {
    const bad = ['Helped 1 time', ...Array.from({ length: 6 }, (_, i) => `Built ${i} widgets for the team platform`)];
    const p = withProfile((pr) => (pr.experience = [exp({}, bad)]));
    const r = run(p);
    expect(r.checks.filter((c) => c.id.startsWith('bullet-length:')).map((c) => c.id)).toEqual(['bullet-length:b1']);
    expect(get(r.checks, 'bullet-verb').fix?.target).toBe('experience/e1/bullets/b1');
  });

  it('tense: present tense in an ended role fails, current role is fine', () => {
    const present = ['Builds 3 services for 2M users in the billing team', 'Leads 4 engineers through the yearly platform migration'];
    const ended = run(withProfile((pr) => (pr.experience = [exp({}, present)])));
    expect(get(ended.checks, 'bullet-tense').passed).toBe(false);
    expect(get(ended.checks, 'bullet-tense:b1').fix?.target).toBe('experience/e1/bullets/b1');
    const current = run(withProfile((pr) => (pr.experience = [exp({ current: true, endDate: '' }, present)])));
    expect(get(current.checks, 'bullet-tense').passed).toBe(true);
  });

  it('repetition: the same first verb more than twice fails', () => {
    const p = withProfile((pr) => (pr.experience = [exp({}, Array.from({ length: 4 }, (_, i) => `Built ${i + 2} services for the payments team at scale`))]));
    const c = get(run(p).checks, 'bullet-repetition');
    expect(c.passed).toBe(false);
    expect(c.message).toMatch(/"built" 4 times/);
    expect(c.fix?.target).toBe('experience/e1/bullets/b3');
  });

  it('no bullets: every content check fails, fix points at the role', () => {
    const r = run(withProfile((pr) => (pr.experience = [exp({}, [])])));
    const content = r.checks.filter((c) => c.group === 'content');
    expect(content).toHaveLength(8);
    expect(content.every((c) => !c.passed && c.points === 0 && c.fix?.target === 'experience/e1')).toBe(true);
  });
});

describe('format group', () => {
  it('pages: 1-2 pass, 3 fails', () => {
    expect(get(run(makeParsed({ meta: { pages: 2 } })).checks, 'format-pages').passed).toBe(true);
    expect(get(run(makeParsed({ meta: { pages: 3 } })).checks, 'format-pages').passed).toBe(false);
  });

  it('fonts: <= 2 pass, more fail, empty is skipped as a pass', () => {
    expect(get(run(makeParsed({ meta: { fonts: ['A', 'B'] } })).checks, 'format-fonts').passed).toBe(true);
    expect(get(run(makeParsed({ meta: { fonts: ['A', 'B', 'C', 'D'] } })).checks, 'format-fonts')).toMatchObject({ passed: false, points: 1 });
    expect(get(run(makeParsed({ meta: { fonts: [] } })).checks, 'format-fonts').passed).toBe(true);
  });

  it('date format: mixed styles fail', () => {
    expect(get(run(makeParsed()).checks, 'format-date-style').passed).toBe(true);
    const c = get(run(makeParsed({ lines: [line('Jan 2018 - Dec 2021'), line('2014-08 - 05/2018')] })).checks, 'format-date-style');
    expect(c.passed).toBe(false);
    expect(c.message).toMatch(/month name, MM\/YYYY, YYYY-MM/);
  });

  it('length: 2 pages with under 3 years fails, with 4 years passes', () => {
    const short = withProfile((pr) => (pr.experience = [exp({ startDate: '2020-01', endDate: '2021-06' })]));
    short.meta.pages = 2;
    expect(get(run(short).checks, 'format-length').passed).toBe(false);
    expect(get(run(makeParsed({ meta: { pages: 2 } })).checks, 'format-length').passed).toBe(true);
  });

  it('experienceYears merges overlaps and ends current roles at the latest date', () => {
    const pr = goodProfile();
    pr.experience = [exp({ startDate: '2018-01', endDate: '2019-12' }), exp({ id: 'e2', startDate: '2019-01', endDate: '', current: true }), exp({ id: 'e3', startDate: '2016-01', endDate: '2021-12' })];
    pr.education = [];
    expect(experienceYears(pr)).toBe(6);
  });
});
