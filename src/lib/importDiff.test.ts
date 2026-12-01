import { describe, expect, it } from 'vitest';
import v1 from '../test/fixtures/v1-export.json';
import { emptyProfile, normalizeProfile } from './profile';
import { applyImport, defaultDecisions, diffProfiles, fieldChanges } from './importDiff';
import type { ProfileData } from '../store/useStore';

const current: ProfileData = normalizeProfile((v1 as any).state.profile);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Partially overlapping copy: one changed job, one unchanged job, one new job, and so on. */
const buildIncoming = (): ProfileData => {
  const p = clone(current);
  p.personalInfo.summary = 'Staff-level backend engineer.';
  p.personalInfo.phone = ''; // blank: never overwrites
  // Changed: same company and role (different case and punctuation), one duplicate and one new bullet, end date filled.
  p.experience[0] = {
    ...p.experience[0],
    id: 'other-id',
    company: 'STRIPE',
    role: 'Senior Software-Engineer',
    endDate: '2025-01',
    current: false,
    bullets: [
      { id: 'b-dup', text: 'mentored 4 engineers', skills: [] },
      { id: 'b-new', text: 'Designed idempotent payouts API', skills: ['Go'] },
    ],
  };
  // exp-2 untouched: same.
  p.experience.push({ id: 'exp-3', company: 'Plaid', role: 'Staff Engineer', startDate: '2025-02', endDate: '', current: true, bullets: [] });
  p.projects[0].technologies = ['go', 'Redis'];
  p.skills = [{ id: 'sk-9', category: 'Data', items: ['Kafka'] }];
  p.education = [];
  return p;
};

describe('diffProfiles', () => {
  it('matches on normalized keys and labels each item', () => {
    const diff = diffProfiles(current, buildIncoming());
    expect(diff.sections.experience.map((i) => i.status)).toEqual(['changed', 'same', 'new']);
    expect(diff.sections.projects.map((i) => i.status)).toEqual(['changed']);
    expect(diff.sections.skills.map((i) => i.status)).toEqual(['new']);
    expect(diff.sections.education).toEqual([]);
    expect(diff.sections.miscellaneous.map((i) => i.status)).toEqual(['same']);
    expect(diff.personalInfo).toEqual([
      { id: 'personalInfo:summary', field: 'summary', current: current.personalInfo.summary, incoming: 'Staff-level backend engineer.' },
    ]);
    expect(defaultDecisions(diff)).toEqual({
      'personalInfo:summary': true,
      'experience:0': true,
      'experience:1': false,
      'experience:2': true,
      'projects:0': true,
      'skills:0': true,
      'miscellaneous:0': false,
    });
  });

  it('never matches blank keys', () => {
    const a = { ...emptyProfile(), experience: [{ id: 'x', company: '', role: '', startDate: '', endDate: '', current: false, bullets: [] }] };
    const b = { ...emptyProfile(), experience: [{ id: 'y', company: ' ', role: '', startDate: '2020', endDate: '', current: false, bullets: [] }] };
    const diff = diffProfiles(a, b);
    expect(diff.sections.experience.map((i) => i.status)).toEqual(['new']);
    const merged = applyImport(a, b, diff, defaultDecisions(diff), 'merge');
    expect(merged.experience.map((e) => e.id)).toEqual(['x', 'y']);
  });
});

describe('applyImport', () => {
  it('merges a partially overlapping file into the exact expected profile', () => {
    const incoming = buildIncoming();
    const diff = diffProfiles(current, incoming);
    const result = applyImport(current, incoming, diff, defaultDecisions(diff), 'merge');

    const [exp1, exp2] = current.experience;
    expect(result).toEqual({
      personalInfo: { ...current.personalInfo, summary: 'Staff-level backend engineer.' },
      experience: [
        {
          ...exp1,
          company: 'STRIPE',
          role: 'Senior Software-Engineer',
          endDate: '2025-01',
          current: false,
          bullets: [...exp1.bullets, { id: 'b-new', text: 'Designed idempotent payouts API', skills: ['Go'] }],
        },
        exp2,
        { id: 'exp-3', company: 'Plaid', role: 'Staff Engineer', startDate: '2025-02', endDate: '', current: true, bullets: [] },
      ],
      projects: [{ ...current.projects[0], technologies: ['Go', 'PostgreSQL', 'Docker', 'Redis'] }],
      education: current.education,
      skills: [...current.skills, { id: 'sk-9', category: 'Data', items: ['Kafka'] }],
      miscellaneous: current.miscellaneous,
    });
  });

  it('leaves rejected items and fields unchanged', () => {
    const incoming = buildIncoming();
    const diff = diffProfiles(current, incoming);
    const result = applyImport(current, incoming, diff, { 'skills:0': true }, 'merge');
    expect(result).toEqual({ ...current, skills: [...current.skills, incoming.skills[0]] });
  });

  it('gives a new item a fresh id when its id is already taken', () => {
    const incoming = { ...emptyProfile(), skills: [{ id: 'sk-1', category: 'Cloud', items: ['GCP'] }] };
    const diff = diffProfiles(current, incoming);
    const result = applyImport(current, incoming, diff, defaultDecisions(diff), 'merge');
    const added = result.skills[result.skills.length - 1];
    expect(added).toMatchObject({ category: 'Cloud', items: ['GCP'] });
    expect(added.id).not.toBe('sk-1');
  });

  it('replace returns the incoming profile', () => {
    const incoming = buildIncoming();
    const diff = diffProfiles(current, incoming);
    expect(applyImport(current, incoming, diff, {}, 'replace')).toBe(incoming);
  });
});

describe('fieldChanges', () => {
  it('lists only the fields a merge would change', () => {
    const incoming = buildIncoming();
    expect(fieldChanges(current.projects[0], incoming.projects[0])).toEqual([
      { field: 'technologies', current: 'Go\nPostgreSQL\nDocker', incoming: 'Go\nPostgreSQL\nDocker\nRedis' },
    ]);
  });
});
