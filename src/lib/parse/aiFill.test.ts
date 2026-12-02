import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractSection } from '../ai';
import { aiFillSections, lowConfidenceSections } from './aiFill';
import { parseText } from './index';
import type { ParsedResume } from './types';

vi.mock('../ai', () => ({ extractSection: vi.fn() }));

const extract = vi.mocked(extractSection);

const RESUME = `Jane Doe
jane@example.com

Experience
Software Engineer, Acme 2020 - 2023
- Led migration of billing service, cut costs 30%`;

const withConfidence = (confidence: Partial<ParsedResume['confidence']>): ParsedResume => {
  const parsed = parseText(RESUME);
  return { ...parsed, confidence: { profile: 0.9, experience: 0.9, education: 0.9, projects: 0.9, skills: 0.9, misc: 0.9, ...confidence } };
};

describe('lowConfidenceSections', () => {
  it('returns sections below the threshold, in resume order', () => {
    const parsed = withConfidence({ skills: 0.2, profile: 0.49, education: 0.5 });
    expect(lowConfidenceSections(parsed)).toEqual(['profile', 'skills']);
    expect(lowConfidenceSections(parsed, 0.6)).toEqual(['profile', 'education', 'skills']);
    expect(lowConfidenceSections(withConfidence({}))).toEqual([]);
  });
});

describe('aiFillSections', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls the AI only for low sections and merges them into a copy', async () => {
    const parsed = withConfidence({ skills: 0, profile: 0.3 });
    const before = structuredClone(parsed);
    extract.mockImplementation(async (section) =>
      section === 'skills'
        ? { skills: [{ category: 'Languages', items: ['TypeScript', 'Go'] }] }
        : { personalInfo: { name: '', email: '', phone: '+1 415 555 0134', location: 'Berlin', website: '', linkedin: '', github: '', leetcode: '', codeforces: '', summary: '' } },
    );

    const filled = await aiFillSections(parsed);

    expect(extract.mock.calls.map((c) => c[0])).toEqual(['profile', 'skills']);
    expect(extract.mock.calls[0][1]).toBe(parsed.lines.map((l) => l.text).join('\n'));
    expect(filled.profile.skills).toHaveLength(1);
    expect(filled.profile.skills[0]).toMatchObject({ category: 'Languages', items: ['TypeScript', 'Go'] });
    expect(filled.profile.skills[0].id).toBeTruthy();
    expect(filled.profile.personalInfo).toMatchObject({ name: 'Jane Doe', email: 'jane@example.com', phone: '+1 415 555 0134', location: 'Berlin' });
    expect(filled.confidence).toMatchObject({ skills: 0.75, profile: 0.75, experience: 0.9, education: 0.9 });
    expect(filled.profile.experience).toEqual(parsed.profile.experience);
    expect(filled.flags).toEqual(parsed.flags);
    expect(parsed).toEqual(before);
  });

  it('keeps the parsed section when the AI returns nothing for it', async () => {
    const parsed = withConfidence({ experience: 0.1 });
    extract.mockResolvedValue({ experience: [] });
    const filled = await aiFillSections(parsed);
    expect(filled.profile.experience).toEqual(parsed.profile.experience);
    expect(filled.confidence.experience).toBe(0.75);
  });
});
