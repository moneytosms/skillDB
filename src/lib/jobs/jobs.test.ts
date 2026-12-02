import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { createJob, deleteJob, listEvents, listJobs, moveJob } from './jobs';
import { isStale } from './stale';

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
});

const col = async (stage: string) => (await db.jobs.where('stage').equals(stage).sortBy('order')).map((j) => j.company);

describe('jobs', () => {
  it('creates in the first stage with a stage event', async () => {
    const j = await createJob({ company: 'A', role: 'Dev' });
    expect(j.stage).toBe('wishlist');
    expect((await listEvents(j.id)).map((e) => [e.type, e.to])).toEqual([['stage', 'wishlist']]);
  });

  it('records stage history across moves and reorders', async () => {
    const a = await createJob({ company: 'A', role: 'x' });
    const b = await createJob({ company: 'B', role: 'x' });
    const c = await createJob({ company: 'C', role: 'x' });
    await moveJob(c.id, 'wishlist', 0); // reorder only
    expect(await col('wishlist')).toEqual(['C', 'A', 'B']);
    expect((await listEvents(c.id)).length).toBe(1);
    await moveJob(a.id, 'applied');
    await moveJob(a.id, 'interview', 0);
    expect(await col('wishlist')).toEqual(['C', 'B']);
    expect((await db.jobs.get(b.id))!.order).toBe(1);
    expect((await listEvents(a.id)).map((e) => `${e.from ?? ''}>${e.to}`)).toEqual(['>wishlist', 'wishlist>applied', 'applied>interview']);
  });

  it('delete removes events', async () => {
    const a = await createJob({ company: 'A', role: 'x' });
    await deleteJob(a.id);
    expect(await listJobs()).toEqual([]);
    expect(await listEvents(a.id)).toEqual([]);
  });

  it('stale respects days and terminal stages', async () => {
    const a = await createJob({ company: 'A', role: 'x' });
    const later = Date.now() + 8 * 86_400_000;
    expect(isStale(a, await listEvents(a.id), 7, ['rejected'], later)).toBe(true);
    expect(isStale(a, await listEvents(a.id), 9, ['rejected'], later)).toBe(false);
    expect(isStale({ ...a, stage: 'rejected' }, [], 7, ['rejected'], later)).toBe(false);
  });
});
