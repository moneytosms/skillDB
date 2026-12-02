import { describe, expect, it } from 'vitest';
import type { ProfileData } from '../../store/useStore';
import type { Job } from '../jobs/types';
import { buildContext, DEFAULT_BODY, mergeFields, MERGE_FIELDS } from './merge';

const profile = {
  personalInfo: {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '+44 20 0000 0000',
    location: 'London',
    website: '',
    linkedin: '',
    github: '',
    leetcode: '',
    codeforces: '',
    summary: 'Engineer.',
  },
  experience: [],
  projects: [],
  education: [],
  skills: [],
  miscellaneous: [],
} as ProfileData;

const job = {
  id: 'j1',
  company: 'Acme',
  role: 'Staff Engineer',
  jd: 'We need TypeScript and React experience.',
  stage: 'wishlist',
  order: 0,
  tags: [],
  notes: '',
  createdAt: '',
  updatedAt: '',
} as Job;

const ctx = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '+44 20 0000 0000',
  location: 'London',
  company: 'Acme',
  role: 'Staff Engineer',
  date: '2 December 2026',
  skills: 'TypeScript, React',
};

describe('mergeFields', () => {
  it('replaces every known merge field', () => {
    expect(mergeFields('Role: {{role}} at {{company}}', ctx)).toBe('Role: Staff Engineer at Acme');
  });

  it('accepts whitespace inside the braces', () => {
    expect(mergeFields('{{ company }} and {{  email  }}', ctx)).toBe('Acme and ada@example.com');
  });

  it('leaves unknown fields exactly as written', () => {
    expect(mergeFields('Hi {{nickname}}', ctx)).toBe('Hi {{nickname}}');
  });

  it('leaves known fields missing from the context as the token', () => {
    expect(mergeFields('Call {{phone}}', { company: 'Acme' })).toBe('Call {{phone}}');
  });

  it('replaces a field with an empty string when the value is empty', () => {
    expect(mergeFields('Skills: {{skills}}.', { ...ctx, skills: '' })).toBe('Skills: .');
  });

  it('replaces repeated occurrences of the same field', () => {
    expect(mergeFields('{{company}} / {{company}}', ctx)).toBe('Acme / Acme');
  });
});

describe('buildContext', () => {
  it('maps profile contact details and job fields', () => {
    const built = buildContext(profile, job, new Date(2026, 11, 2));
    expect(built.name).toBe('Ada Lovelace');
    expect(built.email).toBe('ada@example.com');
    expect(built.company).toBe('Acme');
    expect(built.role).toBe('Staff Engineer');
  });

  it('formats the date in en-GB long form', () => {
    expect(buildContext(profile, job, new Date(2026, 11, 2)).date).toBe('2 December 2026');
  });

  it('gives an empty skills string when nothing in the profile matches the job description', () => {
    expect(buildContext(profile, job).skills).toBe('');
  });

  it('provides a value for every merge field', () => {
    const built = buildContext(profile, job);
    expect(Object.keys(built).sort()).toEqual([...MERGE_FIELDS].sort());
  });
});

describe('DEFAULT_BODY', () => {
  it('only uses known merge fields', () => {
    const tokens = [...DEFAULT_BODY.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) expect((MERGE_FIELDS as readonly string[]).includes(token)).toBe(true);
  });

  it('does not include the sender name, which the PDF layout already prints', () => {
    expect(DEFAULT_BODY).not.toContain('{{name}}');
  });

  it('renders fully when merged with a complete context', () => {
    expect(mergeFields(DEFAULT_BODY, buildContext(profile, job))).not.toMatch(/\{\{/);
  });
});
