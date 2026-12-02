import type { Job, JobEvent } from './types';

const DAY = 86_400_000;

/** Last activity: newest event or the job's own updatedAt. */
export const lastActivity = (job: Job, events: JobEvent[]): number =>
  Math.max(Date.parse(job.updatedAt), ...events.filter((e) => e.jobId === job.id).map((e) => Date.parse(e.at)));

/** No activity for `days` days. Jobs in a terminal stage are never stale. */
export function isStale(job: Job, events: JobEvent[], days: number, terminal: string[], at = Date.now()): boolean {
  if (terminal.includes(job.stage)) return false;
  return at - lastActivity(job, events) >= days * DAY;
}
