import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { createJob, getJob } from '../jobs/jobs';
import { createCoverLetter, deleteCoverLetter, getCoverLetter, linkCoverLetter, updateCoverLetter } from './store';

beforeEach(async () => {
  await db.coverLetters.clear();
  await db.jobs.clear();
});

describe('cover letter store', () => {
  it('creates a letter with an id and matching timestamps', async () => {
    const letter = await createCoverLetter({ title: 'Draft', body: 'Hello' });
    expect(letter.id).toBeTruthy();
    expect(letter.createdAt).toBe(letter.updatedAt);
    expect(await getCoverLetter(letter.id)).toEqual(letter);
  });

  it('updates the body and bumps updatedAt without changing createdAt', async () => {
    const letter = await createCoverLetter({ title: 'Draft', body: 'Hello' });
    await new Promise((r) => setTimeout(r, 5));
    await updateCoverLetter(letter.id, { body: 'Changed' });
    const saved = await getCoverLetter(letter.id);
    expect(saved?.body).toBe('Changed');
    expect(saved?.createdAt).toBe(letter.createdAt);
    expect(saved!.updatedAt > letter.updatedAt).toBe(true);
  });

  it('deletes a letter', async () => {
    const letter = await createCoverLetter({ title: 'Draft', body: 'Hello' });
    await deleteCoverLetter(letter.id);
    expect(await getCoverLetter(letter.id)).toBeUndefined();
  });

  it('links a letter to a job through coverLetterId', async () => {
    const job = await createJob({ company: 'Acme', role: 'Engineer' });
    const letter = await createCoverLetter({
      title: 'Draft',
      body: 'Hello',
      jobId: job.id,
    });
    await linkCoverLetter(job.id, letter.id);
    expect((await getJob(job.id))?.coverLetterId).toBe(letter.id);
  });
});
