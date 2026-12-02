import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../lib/db';
import { createThread, updateThread } from '../../lib/chat/threads';
import { createJob } from '../../lib/jobs/jobs';
import type { Job } from '../../lib/jobs/types';
import { JobPrep } from './JobPrep';

const navigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));

let job: Job;

beforeEach(async () => {
  await db.threads.clear();
  await db.jobs.clear();
  await db.jobEvents.clear();
  navigate.mockReset();
  job = await createJob({ company: 'Acme', role: 'Staff Engineer' });
});

afterEach(cleanup);

const renderPrep = () =>
  render(
    <MemoryRouter>
      <JobPrep job={job} />
    </MemoryRouter>,
  );

describe('JobPrep', () => {
  it('creates a coach thread linked to the job and opens chat', async () => {
    renderPrep();
    fireEvent.click(screen.getByRole('button', { name: 'Prep with Coach' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/chat'));
    const threads = await db.threads.toArray();
    expect(threads).toHaveLength(1);
    expect(threads[0].jobId).toBe(job.id);
    expect(threads[0].preset).toBe('coach');
  });

  it('lists linked threads with their mock interview summary and ignores unrelated ones', async () => {
    const linked = await createThread('coach', 'Mock: Acme');
    await updateThread(linked.id, { jobId: job.id, summary: 'Strong on systems design' });
    await createThread('coach', 'Unrelated chat');

    renderPrep();
    expect(await screen.findByText('Mock: Acme')).toBeTruthy();
    expect(screen.queryByText('Unrelated chat')).toBeNull();
    expect(screen.getByText('Strong on systems design')).toBeTruthy();
  });

  it('shows an empty state when no threads are linked', () => {
    renderPrep();
    expect(screen.getByText('No prep chats for this job yet.')).toBeTruthy();
  });
});
