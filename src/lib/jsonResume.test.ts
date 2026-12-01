// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import v1 from '../test/fixtures/v1-export.json';
import sample from '@jsonresume/schema/sample.resume.json';
import { normalizeProfile } from './profile';
import { fromJsonResume, isJsonResume, isoDate, toJsonResume } from './jsonResume';

const { validate } = createRequire(import.meta.url)('@jsonresume/schema') as { validate: (j: unknown, cb: (err: unknown, ok: boolean) => void) => void };
const check = (j: unknown) => new Promise<unknown>((resolve) => validate(j, (err) => resolve(err)));
const profile = normalizeProfile((v1 as any).state.profile);

describe('JSON Resume', () => {
  it('exports a document that validates against the official schema', async () => {
    expect(await check(toJsonResume(profile))).toBeNull();
  });

  it('round-trips the profile through JSON Resume', () => {
    const back = fromJsonResume(toJsonResume(profile));
    expect(back.personalInfo.name).toBe(profile.personalInfo.name);
    expect(back.experience.map((e) => [e.company, e.role, e.bullets.map((b) => b.text)])).toEqual(
      profile.experience.map((e) => [e.company, e.role, e.bullets.map((b) => b.text)]),
    );
    expect(back.skills.map((s) => [s.category, s.items])).toEqual(profile.skills.map((s) => [s.category, s.items]));
    expect(back.projects.map((p) => p.name)).toEqual(profile.projects.map((p) => p.name));
    expect(back.miscellaneous).toHaveLength(profile.miscellaneous.length);
  });

  it('imports the official sample resume', async () => {
    expect(isJsonResume(sample)).toBe(true);
    const p = fromJsonResume(sample);
    expect(p.personalInfo.name).toBe(sample.basics.name);
    expect(p.experience[0].bullets.length).toBeGreaterThan(0);
    expect(await check(toJsonResume(p))).toBeNull();
  });

  it('tells skillDB exports apart', () => {
    expect(isJsonResume({ format: 'skilldb', version: 2, data: {} })).toBe(false);
    expect(isJsonResume({ profile: {} })).toBe(false);
    expect(isJsonResume(null)).toBe(false);
  });

  it('normalises dates to ISO 8601', () => {
    expect(['2024-03', 'Mar 2024', 'August 2019', '2020', 'Present', ''].map(isoDate)).toEqual(['2024-03', '2024-03', '2019-08', '2020', undefined, undefined]);
  });
});
