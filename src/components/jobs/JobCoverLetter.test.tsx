import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../lib/db';
import { createJob, getJob } from '../../lib/jobs/jobs';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../../store/useStore';
import type { Job } from '../../lib/jobs/types';
import { JobCoverLetter } from './JobCoverLetter';

vi.mock('../../lib/render', () => ({
  renderPdf: vi.fn(async () => new Uint8Array([1, 2, 3])),
  renderSvg: vi.fn(async () => '<svg></svg>'),
}));

let job: Job;

beforeEach(async () => {
  useStore.setState({
    apiKeys: emptyApiKeys(),
    preferences: { ...DEFAULT_PREFERENCES },
  });
  await db.coverLetters.clear();
  await db.jobs.clear();
  job = await createJob({ company: 'Acme', role: 'Staff Engineer' });
});

afterEach(cleanup);

const renderSection = (j: Job) =>
  render(
    <MemoryRouter>
      <JobCoverLetter job={j} />
    </MemoryRouter>,
  );

describe('JobCoverLetter', () => {
  it('creates a cover letter and links it to the job', async () => {
    renderSection(job);
    fireEvent.click(screen.getByRole('button', { name: 'Create cover letter' }));

    expect(await screen.findByText('Cover letter - Acme')).toBeTruthy();
    await waitFor(async () => expect((await getJob(job.id))?.coverLetterId).toBeTruthy());

    const linked = await getJob(job.id);
    const letters = await db.coverLetters.toArray();
    expect(letters).toHaveLength(1);
    expect(linked?.coverLetterId).toBe(letters[0].id);
    expect(letters[0].jobId).toBe(job.id);
  });

  it('shows the linked letter without creating another one', async () => {
    const { createCoverLetter } = await import('../../lib/coverLetter/store');
    const existing = await createCoverLetter({
      title: 'Existing letter',
      body: 'Hi',
      jobId: job.id,
    });
    const { updateJob } = await import('../../lib/jobs/jobs');
    await updateJob(job.id, { coverLetterId: existing.id });
    const linked = (await getJob(job.id))!;

    renderSection(linked);
    expect(await screen.findByText('Existing letter')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create cover letter' })).toBeNull();
    expect(await db.coverLetters.count()).toBe(1);
  });
});
