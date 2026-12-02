import { describe, expect, it } from 'vitest';
import { FIXTURE_PROFILES } from '../../parse/fixtures/profiles';
import { evalCases, toExtracted } from './fixtures';
import { extractedProfileSchema } from '../../ai/schemas';

describe('evalCases', () => {
  const cases = evalCases();

  it('has one case per fixture profile with unique ids', () => {
    expect(cases).toHaveLength(FIXTURE_PROFILES.length);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
  });

  it('text mentions the name, first job company, first school and first skill', () => {
    for (const c of cases) {
      const p = c.expected;
      expect(c.text).toContain(p.personalInfo.name);
      expect(c.text).toContain(p.experience[0].company);
      expect(c.text).toContain(p.education[0].institution);
      expect(c.text).toContain(p.skills[0].items[0]);
    }
  });
});

describe('toExtracted', () => {
  it('produces schema-valid output for every fixture', () => {
    for (const c of evalCases()) {
      expect(extractedProfileSchema.safeParse(toExtracted(c.expected)).success).toBe(true);
    }
  });
});
