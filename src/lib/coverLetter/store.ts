import { db } from '../db';
import { updateJob } from '../jobs/jobs';
import type { CoverLetter } from './types';

export type NewCoverLetter = Pick<CoverLetter, 'title' | 'body'> & Partial<Pick<CoverLetter, 'jobId'>>;

const now = () => new Date().toISOString();

export async function createCoverLetter(input: NewCoverLetter): Promise<CoverLetter> {
  const t = now();
  const letter: CoverLetter = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: t,
    updatedAt: t,
  };
  await db.coverLetters.put(letter);
  return letter;
}

export async function updateCoverLetter(
  id: string,
  changes: Partial<Omit<CoverLetter, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.coverLetters.update(id, { ...changes, updatedAt: now() });
}

export const getCoverLetter = (id: string) => db.coverLetters.get(id);

export const deleteCoverLetter = (id: string) => db.coverLetters.delete(id);

export const linkCoverLetter = (jobId: string, coverLetterId: string) => updateJob(jobId, { coverLetterId });
