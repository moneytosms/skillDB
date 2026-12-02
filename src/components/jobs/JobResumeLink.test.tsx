import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../lib/db';
import { emptyProfile } from '../../lib/profile';
import { useStore, type GeneratedResume, type ProfileData } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import ResumeBuilder from '../../pages/ResumeBuilder';
import { JdHighlight } from './JdHighlight';
import { JobResumeLink } from './JobResumeLink';

vi.mock('../render/ResumePreview', () => ({ ResumePreview: () => <div data-testid="preview" /> }));
vi.mock('../render/DesignPanel', () => ({ DesignPanel: () => null }));
vi.mock('../../lib/render', () => ({ renderPdf: vi.fn() }));

const JD = 'We need React, Kubernetes and PostgreSQL experience.';

const job = (over: Partial<Job> = {}): Job => ({
  id: 'j1',
  company: 'Acme',
  role: 'Frontend Engineer',
  jd: JD,
  stage: 'applied',
  order: 0,
  tags: [],
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const profile: ProfileData = {
  ...emptyProfile(),
  experience: [
    {
      id: 'e1',
      company: 'Globex',
      role: 'Engineer',
      startDate: '',
      endDate: '',
      current: true,
      bullets: [{ id: 'b1', text: 'Built React dashboards on PostgreSQL', skills: ['React'] }],
    },
  ],
  skills: [{ id: 's1', category: 'Tools', items: ['React', 'Postgres'] }],
};

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{`${loc.pathname}|${JSON.stringify(loc.state)}`}</div>;
}

beforeEach(async () => {
  await db.jobs.clear();
  useStore.setState({ profile, resumes: [] });
});

afterEach(cleanup);

describe('JdHighlight', () => {
  it('marks matched skills and lists missing ones as pills', () => {
    const { container } = render(<JdHighlight job={job()} />);
    const marks = [...container.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['React', 'Kubernetes', 'PostgreSQL']);
    expect(container.querySelectorAll('mark')[0].className).toContain('bg-accent');
    expect(screen.getByText('Missing from your vault')).toBeTruthy();
    expect(screen.getByText('kubernetes', { selector: 'li' })).toBeTruthy();
    expect(screen.queryByText('react', { selector: 'li' })).toBeNull();
  });
});

describe('JobResumeLink', () => {
  it('offers to tailor a resume when none is linked', async () => {
    render(
      <MemoryRouter>
        <JobResumeLink job={job()} />
        <LocationProbe />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: /tailor for this job/i }));
    expect(screen.getByTestId('location').textContent).toContain('/builder|{"jobId":"j1","jobDescription":');
  });

  it('opens the linked resume and shows the ATS estimate', () => {
    const resume: GeneratedResume = { id: 'r1', jobDescription: JD, content: '{}', createdAt: '2026-01-02T00:00:00.000Z' };
    useStore.setState({ resumes: [resume] });
    render(
      <MemoryRouter>
        <JobResumeLink job={job({ resumeId: 'r1', atsScore: 72 })} />
        <LocationProbe />
      </MemoryRouter>,
    );
    expect(screen.getByText('ATS estimate 72')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /tailor for this job/i })).toBeNull();
    expect(screen.getByRole('link', { name: /open resume/i }).getAttribute('href')).toBe('/builder');
  });
});

describe('ResumeBuilder without AI', () => {
  it('saves a vault-ranked resume and links it to the job', async () => {
    await db.jobs.put(job());
    render(
      <MemoryRouter initialEntries={[{ pathname: '/builder', state: { jobId: 'j1', jobDescription: JD } }]}>
        <Routes>
          <Route path="/builder" element={<ResumeBuilder />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole('button', { name: /build without ai/i }));

    await waitFor(async () => {
      const stored = await db.jobs.get('j1');
      expect(stored?.resumeId).toBeDefined();
    });
    const saved = useStore.getState().resumes;
    expect(saved).toHaveLength(1);
    expect(saved[0].jobId).toBe('j1');
    expect(JSON.parse(saved[0].content).experience[0].company).toBe('Globex');
    expect((await db.jobs.get('j1'))?.resumeId).toBe(saved[0].id);
  });
});
