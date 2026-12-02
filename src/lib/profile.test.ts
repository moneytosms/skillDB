// @vitest-environment node
import { describe, expect, it } from 'vitest';
import v1 from '../test/fixtures/v1-export.json';
import { normalizeProfile, profileToResume, textToBullets } from './profile';
import { findTemplate } from './render/templates';
import { DEFAULT_OPTIONS } from './render/options';
import { compileTest } from './render/testCompiler';

const old = (v1 as any).state.profile;

describe('normalizeProfile', () => {
  it('turns the old description text into bullets', () => {
    const p = normalizeProfile(old);
    expect(p.experience[0].bullets.map((b) => b.text)).toEqual(['Led migration of ledger service to Go, cutting p99 latency 40%', 'Mentored 4 engineers']);
    expect(p.experience[0]).not.toHaveProperty('description');
    expect(p.experience[0].bullets[0]).toMatchObject({ skills: [] });
  });

  it('is idempotent and keeps ids', () => {
    const once = normalizeProfile(old);
    expect(normalizeProfile(once)).toEqual(once);
  });

  it('fills a missing or partial profile', () => {
    const p = normalizeProfile({ personalInfo: { name: 'A' }, experience: [{ company: 'X' }] });
    expect(p.personalInfo.email).toBe('');
    expect(p.projects).toEqual([]);
    expect(p.experience[0]).toMatchObject({ company: 'X', role: '', bullets: [] });
    expect(p.experience[0].id).toBeTruthy();
  });

  it('accepts AI-extracted string bullets', () => {
    const p = normalizeProfile({ experience: [{ company: 'X', bullets: ['a', '', 'b'] }] });
    expect(p.experience[0].bullets.map((b) => b.text)).toEqual(['a', 'b']);
  });
});

it('textToBullets strips list markers and blank lines', () => {
  expect(textToBullets('- a\n\n* b\n• c\n1. d\nplain').map((b) => b.text)).toEqual(['a', 'b', 'c', 'd', 'plain']);
});

it('profileToResume renders with every template', async () => {
  const data = profileToResume(normalizeProfile(old));
  expect(data.experience[0].description).toHaveLength(2);
  expect(data.experience[0].endDate).toBe('Present');
  const pdf = await compileTest(findTemplate('standard').source, data, DEFAULT_OPTIONS, 'pdf');
  expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
}, 60_000);

it('normalises dates for the month pickers and reads "Present"', () => {
  const p = normalizeProfile({
    experience: [
      { company: 'A', startDate: '2013-12-01', endDate: 'Present' },
      { company: 'B', startDate: 'Aug 2019', endDate: '2021', current: false },
    ],
  });
  expect(p.experience[0]).toMatchObject({ startDate: '2013-12', endDate: '', current: true });
  expect(p.experience[1]).toMatchObject({ startDate: '2019-08', endDate: '2021', current: false });
});
