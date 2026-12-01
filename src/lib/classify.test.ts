import { describe, expect, it } from 'vitest';
import { classifyInput } from './classify';

const JD = `Senior Backend Engineer at Acme
About the role
You will build payment APIs.
Responsibilities
- Design services in Go
Requirements
- 5+ years of experience with distributed systems`;

const RESUME = `Priya Raman
priya@example.com | +1 415 555 0134
Experience
Stripe, Senior Engineer, 2021 - Present
- Cut payout time 80%
Education
University of Michigan, BS CS
Skills
Go, Rust`;

describe('classifyInput', () => {
  it('detects GitHub repo URLs', () => {
    expect(classifyInput('https://github.com/moneytosms/skillDB')).toMatchObject({ kind: 'github-repo', owner: 'moneytosms', repo: 'skillDB' });
    expect(classifyInput('github.com/a/b.git/tree/main')).toMatchObject({ kind: 'github-repo', repo: 'b' });
  });

  it('detects job board URLs', () => {
    expect(classifyInput('https://boards.greenhouse.io/acme/jobs/123').kind).toBe('job-url');
    expect(classifyInput('https://www.linkedin.com/jobs/view/42').kind).toBe('job-url');
    expect(classifyInput('https://jobs.lever.co/acme/1').kind).toBe('job-url');
  });

  it('treats other URLs as plain links', () => {
    expect(classifyInput('https://example.com/about').kind).toBe('url');
    expect(classifyInput('https://github.com/moneytosms').kind).toBe('url');
  });

  it('detects a job description', () => {
    expect(classifyInput(JD).kind).toBe('job-description');
  });

  it('detects resume text', () => {
    expect(classifyInput(RESUME).kind).toBe('resume');
  });

  it('detects skillDB and JSON Resume files', () => {
    expect(classifyInput(JSON.stringify({ format: 'skilldb', version: 2, data: { profile: {} } })).kind).toBe('resume-file');
    expect(classifyInput(JSON.stringify({ basics: { name: 'A' }, work: [] })).kind).toBe('resume-file');
  });

  it('detects a single bullet and strips its marker', () => {
    expect(classifyInput('- Led a 4-engineer team that shipped idempotent retries')).toEqual({ kind: 'bullet', text: 'Led a 4-engineer team that shipped idempotent retries' });
  });

  it('returns unknown for short or unclear input', () => {
    expect(classifyInput('hello').kind).toBe('unknown');
    expect(classifyInput('What should I do next?').kind).toBe('unknown');
    expect(classifyInput('{not json').kind).toBe('unknown');
  });
});
