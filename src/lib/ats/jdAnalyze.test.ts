import { describe, expect, it } from 'vitest';
import { analyzeJd } from './jdAnalyze';

const ids = (jd: string) => analyzeJd(jd).redFlags.map((f) => f.id);

const CLEAN = `Software Engineer
About the role: build payment APIs with our platform team.
Requirements:
- Go and PostgreSQL experience
- Kubernetes
Salary: $150,000 to $180,000
Benefits: health, dental, 401k.`;

describe('analyzeJd seniority', () => {
  it('reads intern from the title', () => {
    expect(analyzeJd('Software Engineer Intern\nBuild tools.').seniority).toBe('intern');
  });

  it('reads junior from the title', () => {
    expect(analyzeJd('Junior Backend Developer\nBuild tools.').seniority).toBe('junior');
  });

  it('treats entry-level as junior', () => {
    expect(analyzeJd('Entry-level Data Analyst\nLearn on the job.').seniority).toBe('junior');
  });

  it('reads senior and sr. from the title', () => {
    expect(analyzeJd('Senior Backend Engineer\nOwn services.').seniority).toBe('senior');
    expect(analyzeJd('Sr. Backend Engineer\nOwn services.').seniority).toBe('senior');
  });

  it('reads staff, principal and lead as staff', () => {
    expect(analyzeJd('Staff Engineer\nSet direction.').seniority).toBe('staff');
    expect(analyzeJd('Principal Engineer\nSet direction.').seniority).toBe('staff');
  });

  it('falls back to years: up to 2 is junior, 3 to 5 mid, 6 or more senior', () => {
    expect(analyzeJd('Engineer\n2+ years of experience.').seniority).toBe('junior');
    expect(analyzeJd('Engineer\n4+ years of experience.').seniority).toBe('mid');
    expect(analyzeJd('Engineer\n8+ years of experience.').seniority).toBe('senior');
  });

  it('is unknown when neither level nor years are stated', () => {
    expect(analyzeJd('Engineer\nBuild things with Go.').seniority).toBe('unknown');
  });
});

describe('analyzeJd years and degree', () => {
  it('takes the largest years requirement', () => {
    expect(analyzeJd('Engineer\n2+ years of Go and 5+ years of Python.').yearsRequired).toBe(5);
  });

  it('reads a bachelor degree', () => {
    expect(analyzeJd("Engineer\nBachelor's degree in Computer Science.").degree).toBe('bachelor');
  });
});

describe('analyzeJd skills', () => {
  it('splits required from preferred and keeps soft skills', () => {
    const a = analyzeJd(
      'Engineer\nRequirements:\n- Go and PostgreSQL\nNice to have:\n- Rust\nStrong communication and teamwork.',
    );
    expect(a.required).toContain('go');
    expect(a.preferred).toContain('rust');
    expect(a.required).not.toContain('rust');
    expect(a.softSkills).toEqual(expect.arrayContaining(['communication', 'teamwork']));
  });
});

describe('analyzeJd red flags', () => {
  it('flags buzzword titles', () => {
    expect(ids('Backend Rockstar wanted.')).toContain('buzzword');
  });

  it('flags many hats', () => {
    expect(ids('You will wear many hats here.')).toContain('many-hats');
  });

  it('flags 24/7 coverage', () => {
    expect(ids('Support is 24/7.')).toContain('always-on');
  });

  it('flags on-call with no compensation mention', () => {
    expect(ids('Join our on-call rotation.')).toContain('always-on');
  });

  it('does not flag on-call when compensation is mentioned', () => {
    expect(ids('Join our on-call rotation with overtime pay.')).not.toContain('always-on');
  });

  it('flags weekend availability', () => {
    expect(ids('Must be available weekends.')).toContain('always-on');
  });

  it('flags unpaid, volunteer and commission-only work', () => {
    expect(ids('This is an unpaid internship.')).toContain('unpaid');
    expect(ids('Volunteer opportunity.')).toContain('unpaid');
    expect(ids('Commission-only sales role.')).toContain('unpaid');
  });

  it('flags junior titles that ask for 5 or more years', () => {
    expect(ids('Junior Engineer\n5+ years of experience required.')).toContain('years-mismatch');
  });

  it('does not flag junior titles asking for fewer years', () => {
    expect(ids('Junior Engineer\n2+ years of experience.')).not.toContain('years-mismatch');
  });

  it('flags competitive pay with no salary figure', () => {
    expect(ids('We offer competitive pay.')).toContain('no-pay');
  });

  it('does not flag no-pay when a salary is shown', () => {
    expect(ids('We offer competitive pay. Salary: $120,000.')).not.toContain('no-pay');
  });

  it('reports no flags on a clean job description', () => {
    expect(analyzeJd(CLEAN).redFlags).toEqual([]);
  });

  it('is deterministic', () => {
    expect(analyzeJd(CLEAN)).toEqual(analyzeJd(CLEAN));
  });
});
