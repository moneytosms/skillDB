import { v4 as uuidv4 } from 'uuid';
import { db } from '../db';
import { getStages } from './stages';
import type { Job, JobEvent, StageId } from './types';

export type NewJob = Partial<Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'order'>> & { company: string; role: string };

// Strictly increasing so events written in one tick still sort in write order.
let lastAt = 0;
const now = () => new Date((lastAt = Math.max(Date.now(), lastAt + 1))).toISOString();

async function nextOrder(stage: StageId): Promise<number> {
  const col = await db.jobs.where('stage').equals(stage).toArray();
  return col.length ? Math.max(...col.map((j) => j.order)) + 1 : 0;
}

export async function addEvent(jobId: string, e: Omit<JobEvent, 'id' | 'jobId' | 'at'> & { at?: string }): Promise<JobEvent> {
  const event: JobEvent = { id: uuidv4(), jobId, at: e.at ?? now(), ...e };
  await db.jobEvents.put(event);
  return event;
}

export async function createJob(input: NewJob): Promise<Job> {
  const stage = input.stage ?? getStages()[0].id;
  const t = now();
  const job: Job = { tags: [], notes: '', ...input, stage, id: uuidv4(), order: await nextOrder(stage), createdAt: t, updatedAt: t };
  await db.jobs.put(job);
  await addEvent(job.id, { type: 'stage', to: stage, at: t });
  return job;
}

export async function updateJob(id: string, changes: Partial<Omit<Job, 'id' | 'createdAt' | 'stage' | 'order'>>): Promise<void> {
  await db.jobs.update(id, { ...changes, updatedAt: now() });
}

export async function deleteJob(id: string): Promise<void> {
  await db.transaction('rw', db.jobs, db.jobEvents, async () => {
    await db.jobs.delete(id);
    await db.jobEvents.where('jobId').equals(id).delete();
  });
}

/**
 * Move a job to `stage` at `index` in that column (default: end) and renumber both columns.
 * Writes one 'stage' event only when the stage changes; a reorder inside a column writes none.
 */
export async function moveJob(id: string, stage: StageId, index?: number): Promise<void> {
  await db.transaction('rw', db.jobs, db.jobEvents, async () => {
    const job = await db.jobs.get(id);
    if (!job) return;
    const target = (await db.jobs.where('stage').equals(stage).sortBy('order')).filter((j) => j.id !== id);
    target.splice(index ?? target.length, 0, { ...job, stage });
    const t = now();
    await db.jobs.bulkPut(target.map((j, i) => ({ ...j, order: i, updatedAt: j.id === id ? t : j.updatedAt })));
    if (job.stage !== stage) {
      const old = (await db.jobs.where('stage').equals(job.stage).sortBy('order'));
      await db.jobs.bulkPut(old.map((j, i) => ({ ...j, order: i })));
      await addEvent(id, { type: 'stage', from: job.stage, to: stage, at: t });
    }
  });
}

export const getJob = (id: string) => db.jobs.get(id);
export const listJobs = () => db.jobs.orderBy('updatedAt').reverse().toArray();
export const listEvents = (jobId: string) => db.jobEvents.where('jobId').equals(jobId).sortBy('at');
export const listAllEvents = () => db.jobEvents.toArray();
