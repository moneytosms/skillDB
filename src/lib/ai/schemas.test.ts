import { describe, expect, it } from 'vitest';
import { bulletVariantsSchema, extractedProfileSchema, tailoredResumeSchema, tailoredResumeToJSON } from './schemas';

const profileSample = {
  personalInfo: {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '',
    location: 'London',
    website: '',
    linkedin: '',
    github: 'ada',
    leetcode: '',
    codeforces: '',
    summary: 'Engineer',
  },
  experience: [
    { company: 'Analytical Co', role: 'Engineer', startDate: 'Aug 2024', endDate: 'Present', current: true, bullets: ['Built things'] },
  ],
  projects: [{ name: 'Engine', description: 'A machine', technologies: ['TS'], link: '' }],
  education: [
    { institution: 'Uni', degree: 'BSc', startDate: '2020', endDate: '2024', current: false, cgpa: '9.0', percentage: '' },
  ],
  skills: [{ category: 'Programming', items: ['TypeScript'] }],
  miscellaneous: [{ type: 'Award', title: 'Prize', subtitle: 'Org', date: '2023', description: '' }],
};

const resumeSample = {
  personalInfo: {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '',
    location: 'London',
    linkedin: '',
    github: '',
    leetcode: '',
    codeforces: '',
    website: '',
  },
  education: [{ institution: 'Uni', degree: 'BSc', startDate: '2020', endDate: '2024', details: '' }],
  experience: [{ company: 'Analytical Co', role: 'Engineer', startDate: '2024', endDate: 'Present', description: ['Shipped X'] }],
  projects: [{ name: 'Engine', link: '', description: 'A machine', technologies: ['TS'] }],
  skills: [{ category: 'Programming', value: 'TypeScript, Go' }],
  certifications: [{ name: 'Cert', issuer: 'Org', link: '' }],
  awards: ['Prize'],
  coverLetter: '',
};

describe('extractedProfileSchema', () => {
  it('parses a valid profile', () => {
    expect(extractedProfileSchema.safeParse(profileSample).success).toBe(true);
  });

  it('rejects a profile missing a required field', () => {
    const { personalInfo: _omit, ...rest } = profileSample;
    expect(extractedProfileSchema.safeParse(rest).success).toBe(false);
  });
});

describe('tailoredResumeSchema', () => {
  it('parses a valid resume', () => {
    expect(tailoredResumeSchema.safeParse(resumeSample).success).toBe(true);
  });

  it('rejects a resume missing a required field', () => {
    const { experience: _omit, ...rest } = resumeSample;
    expect(tailoredResumeSchema.safeParse(rest).success).toBe(false);
  });

  it('turns the skills array into a category map', () => {
    const json = tailoredResumeToJSON(tailoredResumeSchema.parse(resumeSample));
    expect(json.skills).toEqual({ Programming: 'TypeScript, Go' });
  });
});

describe('bulletVariantsSchema', () => {
  it('accepts a list of variants and rejects other shapes', () => {
    expect(bulletVariantsSchema.safeParse({ variants: ['a', 'b', 'c'] }).success).toBe(true);
    expect(bulletVariantsSchema.safeParse({ variants: 'a' }).success).toBe(false);
  });
});
