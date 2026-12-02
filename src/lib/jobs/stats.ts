import { format } from 'date-fns';
import { dueDateKey } from './ics';
import { isStale } from './stale';
import type { Job, JobEvent, Stage } from './types';

const DAY = 86_400_000;
const APPLIED = 'applied';

export type JobStatsResult = {
  total: number;
  byStage: { stageId: string; label: string; count: number }[];
  /** Jobs that ever reached each non-terminal stage. */
  funnel: { stageId: string; label: string; count: number }[];
  /** Share of jobs that ever reached 'applied' and later left it. Null when none applied. */
  responseRate: number | null;
  /** Median days jobs spent in each stage. Null when no job has spent time there. */
  medianDaysPerStage: {
    stageId: string;
    label: string;
    median: number | null;
  }[];
  bySource: {
    source: string;
    count: number;
    applied: number;
    responded: number;
  }[];
  /** Last 8 ISO weeks (oldest first), counting jobs that arrived in 'applied'. */
  appliedPerWeek: { weekStart: string; count: number }[];
};

type Stay = { stageId: string; days: number };

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Monday (UTC) of the ISO week containing `at`, as YYYY-MM-DD. */
const weekStartOf = (at: number): Date => {
  const d = new Date(at);
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
};

/**
 * Pure stats over jobs and their events. Stage history comes from 'stage' events;
 * the current stage of each job always counts as reached. `now` closes open stays.
 */
export function jobStats(jobs: Job[], events: JobEvent[], stages: Stage[], now = Date.now()): JobStatsResult {
  const labelOf = (id: string) => stages.find((s) => s.id === id)?.label ?? id;
  const appliedId = stages.some((s) => s.id === APPLIED) ? APPLIED : null;

  const byJob = new Map<string, JobEvent[]>();
  for (const e of events) {
    if (e.type !== 'stage' || !e.to) continue;
    const list = byJob.get(e.jobId) ?? [];
    list.push(e);
    byJob.set(e.jobId, list);
  }
  for (const list of byJob.values()) list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const reached = (job: Job): Set<string> => {
    const set = new Set<string>([job.stage]);
    for (const e of byJob.get(job.id) ?? []) set.add(e.to!);
    return set;
  };
  const leftApplied = (job: Job): boolean =>
    appliedId !== null && (byJob.get(job.id) ?? []).some((e) => e.from === appliedId);
  const stays = (job: Job): Stay[] => {
    const list = byJob.get(job.id) ?? [];
    return list.map((e, i) => {
      const start = Date.parse(e.at);
      const end = i + 1 < list.length ? Date.parse(list[i + 1].at) : now;
      return { stageId: e.to!, days: Math.max(0, end - start) / DAY };
    });
  };

  const reachedBy = jobs.map((j) => ({ job: j, reached: reached(j) }));
  const appliedJobs = appliedId ? reachedBy.filter((r) => r.reached.has(appliedId)).length : 0;
  const respondedJobs = appliedId ? jobs.filter(leftApplied).length : 0;

  const allStays = new Map<string, number[]>();
  for (const job of jobs) {
    for (const s of stays(job)) {
      const list = allStays.get(s.stageId) ?? [];
      list.push(s.days);
      allStays.set(s.stageId, list);
    }
  }

  const sources = new Map<string, { source: string; count: number; applied: number; responded: number }>();
  for (const { job, reached: r } of reachedBy) {
    const source = job.source || 'Unknown';
    const row = sources.get(source) ?? {
      source,
      count: 0,
      applied: 0,
      responded: 0,
    };
    row.count += 1;
    if (appliedId && r.has(appliedId)) row.applied += 1;
    if (appliedId && leftApplied(job)) row.responded += 1;
    sources.set(source, row);
  }

  const thisWeek = weekStartOf(now).getTime();
  const weeks = Array.from({ length: 8 }, (_, i) => thisWeek - (7 - i) * 7 * DAY);
  const appliedPerWeek = appliedId
    ? weeks.map((start) => {
        const count = events.filter((e) => {
          if (e.type !== 'stage' || e.to !== appliedId) return false;
          const t = Date.parse(e.at);
          return t >= start && t < start + 7 * DAY;
        }).length;
        return { weekStart: new Date(start).toISOString().slice(0, 10), count };
      })
    : [];

  const nonTerminal = stages.filter((s) => !s.terminal);

  return {
    total: jobs.length,
    byStage: stages.map((s) => ({
      stageId: s.id,
      label: s.label,
      count: jobs.filter((j) => j.stage === s.id).length,
    })),
    funnel: nonTerminal.map((s) => ({
      stageId: s.id,
      label: s.label,
      count: reachedBy.filter((r) => r.reached.has(s.id)).length,
    })),
    responseRate: appliedId && appliedJobs > 0 ? respondedJobs / appliedJobs : null,
    medianDaysPerStage: stages.map((s) => ({
      stageId: s.id,
      label: s.label,
      median: median(allStays.get(s.id) ?? []),
    })),
    bySource: [...sources.values()].sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)),
    appliedPerWeek,
  };
}

export type TodayRow = { job: Job; reason: string };

/**
 * Home "Today": next actions due today or earlier, then open jobs with no activity for `reminderDays`.
 * Terminal ids are never stale.
 */
export function todayRows(
  jobs: Job[],
  events: JobEvent[],
  opts: { terminal: string[]; reminderDays: number; now?: number },
): TodayRow[] {
  const now = opts.now ?? Date.now();
  const today = format(new Date(now), 'yyyy-MM-dd');
  const rows: TodayRow[] = [];
  for (const job of jobs) {
    const text = job.nextAction?.text ?? '';
    const key = job.nextAction?.due ? dueDateKey(job.nextAction.due) : null;
    if (key && key <= today) {
      rows.push({ job, reason: key < today ? `Overdue: ${text}` : `Due today: ${text}` });
    } else if (isStale(job, events, opts.reminderDays, opts.terminal, now)) {
      rows.push({ job, reason: `No activity for ${opts.reminderDays} days` });
    }
  }
  return rows;
}
