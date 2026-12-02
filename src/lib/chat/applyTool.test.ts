import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '@/src/store/useStore';
import { emptyProfile } from '@/src/lib/profile';
import { db } from '@/src/lib/db';
import { applyTool, previewTool, undoApply, MISSING_BULLET } from './applyTool';

const profile = () => useStore.getState().profile;

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
  useStore.setState({ apiKeys: emptyApiKeys(), preferences: { ...DEFAULT_PREFERENCES }, profile: emptyProfile(), backups: [] });
  useStore.getState().addExperience({
    company: 'Acme',
    role: 'Engineer',
    startDate: '2022-01',
    endDate: '',
    current: true,
    bullets: [
      { id: 'b1', text: 'Built things', skills: ['Go'], metric: '2M users' },
      { id: 'b2', text: 'Fixed things', skills: [] },
    ],
  });
  useStore.getState().addSkill({ category: 'Languages', items: ['Go', 'TypeScript'] });
});

const expId = () => profile().experience[0].id;

describe('applyTool', () => {
  it('adds a project and undo restores the previous profile exactly', () => {
    const before = structuredClone(profile());
    const id = applyTool('addProject', { name: 'skillDB', description: 'Resume builder', technologies: ['React'] });
    expect(profile().projects).toHaveLength(1);
    expect(profile().projects[0]).toMatchObject({ name: 'skillDB', description: 'Resume builder', technologies: ['React'] });
    undoApply(id);
    expect(profile()).toEqual(before);
  });

  it('adds an experience with generated bullet ids', () => {
    const before = structuredClone(profile());
    const id = applyTool('addExperience', {
      company: 'Initech',
      role: 'Intern',
      startDate: 'May 2020',
      endDate: 'Aug 2020',
      current: false,
      bullets: ['Wrote TPS reports'],
    });
    const added = profile().experience[1];
    expect(added).toMatchObject({ company: 'Initech', role: 'Intern', current: false });
    expect(added.bullets[0]).toMatchObject({ text: 'Wrote TPS reports', skills: [] });
    expect(added.bullets[0].id).toBeTruthy();
    undoApply(id);
    expect(profile()).toEqual(before);
  });

  it('rewords a bullet keeping its id, skills and metric', () => {
    const before = structuredClone(profile());
    const id = applyTool('updateBullet', { experienceId: expId(), bulletId: 'b1', text: 'Shipped billing' });
    expect(profile().experience[0].bullets).toEqual([
      { id: 'b1', text: 'Shipped billing', skills: ['Go'], metric: '2M users' },
      { id: 'b2', text: 'Fixed things', skills: [] },
    ]);
    undoApply(id);
    expect(profile()).toEqual(before);
  });

  it('throws on a missing bullet and writes nothing', () => {
    const before = structuredClone(profile());
    expect(() => applyTool('updateBullet', { experienceId: expId(), bulletId: 'nope', text: 'x' })).toThrow(MISSING_BULLET);
    expect(() => applyTool('updateBullet', { experienceId: 'nope', bulletId: 'b1', text: 'x' })).toThrow(MISSING_BULLET);
    expect(profile()).toEqual(before);
    expect(useStore.getState().backups).toHaveLength(0);
  });

  it('throws on input that fails the schema', () => {
    expect(() => applyTool('addSkill', { category: 'X', items: [] })).toThrow();
    expect(useStore.getState().backups).toHaveLength(0);
  });

  it('merges skills into a matching category case-insensitively', () => {
    const before = structuredClone(profile());
    const id = applyTool('addSkill', { category: 'languages', items: ['go', 'Rust'] });
    expect(profile().skills).toHaveLength(1);
    expect(profile().skills[0].items).toEqual(['Go', 'TypeScript', 'Rust']);
    undoApply(id);
    expect(profile()).toEqual(before);
  });

  it('adds a new skill category when none matches', () => {
    applyTool('addSkill', { category: 'Cloud', items: ['AWS'] });
    expect(profile().skills[1]).toMatchObject({ category: 'Cloud', items: ['AWS'] });
  });
});

describe('createJob', () => {
  it('creates the job in Dexie and undo removes it', async () => {
    const before = structuredClone(profile());
    const id = await applyTool('createJob', { company: 'Globex', role: 'Staff Engineer', location: 'Remote', jd: 'Build things' });
    const jobs = await db.jobs.toArray();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ company: 'Globex', role: 'Staff Engineer', location: 'Remote', jd: 'Build things' });
    expect(profile()).toEqual(before);
    await undoApply(id);
    expect(await db.jobs.count()).toBe(0);
    expect(profile()).toEqual(before);
  });

  it('throws on a missing company and writes nothing', async () => {
    expect(() => applyTool('createJob', { company: '', role: 'Engineer' })).toThrow();
    expect(await db.jobs.count()).toBe(0);
  });

  it('previews company, role, location and JD length, not a profile diff', () => {
    const p = previewTool('createJob', { company: 'Globex', role: 'Staff Engineer', location: 'Remote', jd: 'abcd' }, profile());
    expect(p.title).toBe('New job');
    expect(p.rows).toEqual([
      { label: 'Company', after: 'Globex' },
      { label: 'Role', after: 'Staff Engineer' },
      { label: 'Location', after: 'Remote' },
      { label: 'Job description', after: '4 characters' },
    ]);
    expect(p.error).toBeUndefined();
  });
});

describe('previewTool', () => {
  it('shows before and after for a bullet rewrite', () => {
    const p = previewTool('updateBullet', { experienceId: expId(), bulletId: 'b1', text: 'Shipped billing' }, profile());
    expect(p.title).toBe('Reword bullet at Acme');
    expect(p.rows[0]).toEqual({ label: 'Bullet', before: 'Built things', after: 'Shipped billing' });
    expect(p.error).toBeUndefined();
  });

  it('reports a missing bullet', () => {
    const p = previewTool('updateBullet', { experienceId: expId(), bulletId: 'gone', text: 'x' }, profile());
    expect(p.error).toBe(MISSING_BULLET);
  });

  it('reports malformed input', () => {
    expect(previewTool('addProject', { name: 1 }, profile()).error).toBeTruthy();
  });
});
