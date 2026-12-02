import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db } from '../db';
import type { Job, JobEvent } from './types';

/** Live view of a Dexie query: re-renders on every write to the tables it reads. */
function useLive<T>(query: () => Promise<T>, initial: T): T {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: () => {} });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

export const useJobs = () => useLive<Job[]>(() => db.jobs.orderBy('updatedAt').reverse().toArray(), []);
export const useAllJobEvents = () => useLive<JobEvent[]>(() => db.jobEvents.toArray(), []);
