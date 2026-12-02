import { describe, expect, it } from 'vitest';
import { canonical } from '../ats/synonyms';
import { emptyProfile } from '../profile';
import type { Job } from './types';
import { skillGap } from './skillGap';

const job = (i: number, jd?: string): Job => ({
  id: `j${i}`,
  company: `Co ${i}`,
  role: 'Engineer',
  jd,
  stage: 'applied',
  order: i,
  tags: [],
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const profile = {
  ...emptyProfile(),
  skills: [{ id: 's1', category: 'Languages', items: ['Go', 'Python'] }],
};

const GO = canonical('Go');
const K8S = canonical('Kubernetes');
const PY = canonical('Python');
const RUST = canonical('Rust');

describe('skillGap', () => {
  const jobs = [
    job(1, 'Go, Kubernetes and Python.'),
    job(2, 'Go and Kubernetes. We run Kubernetes daily.'),
    job(3, 'Rust and Go.'),
    job(4, undefined),
    job(5, '   '),
  ];

  it('counts each skill once per job and sorts by count then name', () => {
    const rows = skillGap(jobs, profile);
    expect(rows.map((r) => r.skill)).toEqual([GO, K8S, ...[PY, RUST].sort()]);
    expect(rows.find((r) => r.skill === K8S)?.count).toBe(2);
    expect(rows.find((r) => r.skill === GO)?.count).toBe(3);
  });

  it('computes pct over jobs that have a jd', () => {
    const rows = skillGap(jobs, profile);
    expect(rows.find((r) => r.skill === GO)?.pct).toBe(1);
    expect(rows.find((r) => r.skill === K8S)?.pct).toBeCloseTo(2 / 3);
  });

  it('marks inVault when the profile shows the skill', () => {
    const rows = skillGap(jobs, profile);
    expect(rows.find((r) => r.skill === GO)?.inVault).toBe(true);
    expect(rows.find((r) => r.skill === PY)?.inVault).toBe(true);
    expect(rows.find((r) => r.skill === K8S)?.inVault).toBe(false);
    expect(rows.find((r) => r.skill === RUST)?.inVault).toBe(false);
  });

  it('ignores jobs without a jd', () => {
    const rows = skillGap([job(1, undefined), job(2, '  ')], profile);
    expect(rows).toEqual([]);
  });

  it('returns an empty array when no job has a jd', () => {
    expect(skillGap([], profile)).toEqual([]);
  });

  it('breaks count ties alphabetically', () => {
    const rows = skillGap([job(1, 'Rust and Python.')], profile);
    expect(rows.map((r) => r.skill)).toEqual([...new Set([PY, RUST])].sort());
  });
});
