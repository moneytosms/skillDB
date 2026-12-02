import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../lib/db';
import { emptyProfile } from '../../lib/profile';
import type { Job } from '../../lib/jobs/types';
import { useStore } from '../../store/useStore';
import { JobStats } from './JobStats';

const job = (over: Partial<Job> = {}): Job => ({
  id: 'j1',
  company: 'Acme',
  role: 'Engineer',
  jd: 'Go and Kubernetes.',
  stage: 'applied',
  order: 0,
  tags: [],
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

beforeEach(async () => {
  await db.jobEvents.clear();
  useStore.setState({
    profile: {
      ...emptyProfile(),
      skills: [{ id: 's1', category: 'Languages', items: ['Go'] }],
    },
  });
});

afterEach(cleanup);

describe('JobStats skill gap', () => {
  it('renders the skill gap section for saved jobs', () => {
    render(<JobStats jobs={[job()]} onOpen={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Skill gap' })).toBeTruthy();
    expect(screen.getAllByText('1 of 1 jobs (100%)').length).toBe(2);
  });

  it('shows the empty skill gap hint when no job has a jd', () => {
    render(<JobStats jobs={[job({ jd: undefined })]} onOpen={() => {}} />);
    expect(screen.getByText('Add job descriptions to see skill gaps')).toBeTruthy();
  });
});
