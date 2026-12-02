import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyProfile } from '../../lib/profile';
import type { Job } from '../../lib/jobs/types';
import { SkillGap } from './SkillGap';

afterEach(cleanup);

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
  skills: [{ id: 's1', category: 'Languages', items: ['Go'] }],
};

describe('SkillGap', () => {
  it('shows an empty state when no job has a jd', () => {
    render(<SkillGap jobs={[job(1)]} profile={profile} />);
    expect(screen.getByText('Add job descriptions to see skill gaps')).toBeTruthy();
  });

  it('lists skills with count, percentage and vault badge', () => {
    render(<SkillGap jobs={[job(1, 'Go and Kubernetes.'), job(2, 'Go.')]} profile={profile} />);
    expect(screen.getByText('2 of 2 jobs (100%)')).toBeTruthy();
    expect(screen.getByText('In vault')).toBeTruthy();
    expect(screen.getByText('1 of 2 jobs (50%)')).toBeTruthy();
    expect(screen.getByText('Missing')).toBeTruthy();
  });
});
