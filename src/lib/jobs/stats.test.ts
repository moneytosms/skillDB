import { describe, expect, it } from 'vitest';
import { useStore } from '../../store/useStore';
import { DEFAULT_STAGES, getReminderDays } from './stages';
import { jobStats, todayRows } from './stats';
import type { Job, JobEvent } from './types';

const DAY = 86_400_000;
const t0 = Date.parse('2026-11-02T09:00:00Z');
const NOW = Date.parse('2026-12-02T09:00:00Z');

const job = (id: string, over: Partial<Job> = {}): Job => ({
  id,
  company: id,
  role: 'Dev',
  stage: 'wishlist',
  order: 0,
  tags: [],
  notes: '',
  createdAt: new Date(t0).toISOString(),
  updatedAt: new Date(t0).toISOString(),
  ...over,
});

let seq = 0;
const stage = (jobId: string, to: string, at: number, from?: string): JobEvent => ({
  id: `e${seq++}`,
  jobId,
  type: 'stage',
  to,
  from,
  at: new Date(at).toISOString(),
});

describe('jobStats', () => {
  it('computes funnel, by-stage counts and response rate from events', () => {
    const jobs = [
      job('A', { stage: 'screen' }),
      job('B', { stage: 'applied' }),
      job('C', { stage: 'wishlist' }),
      job('D', { stage: 'rejected' }),
    ];
    const events = [
      stage('A', 'wishlist', t0),
      stage('A', 'applied', t0 + DAY, 'wishlist'),
      stage('A', 'screen', t0 + 2 * DAY, 'applied'),
      stage('B', 'wishlist', t0),
      stage('B', 'applied', t0 + DAY, 'wishlist'),
      stage('C', 'wishlist', t0),
      stage('D', 'wishlist', t0),
      stage('D', 'applied', t0 + DAY, 'wishlist'),
      stage('D', 'rejected', t0 + 3 * DAY, 'applied'),
    ];
    const s = jobStats(jobs, events, DEFAULT_STAGES, NOW);
    expect(s.total).toBe(4);
    expect(s.byStage.find((b) => b.stageId === 'wishlist')?.count).toBe(1);
    expect(s.funnel.find((f) => f.stageId === 'wishlist')?.count).toBe(4);
    expect(s.funnel.find((f) => f.stageId === 'applied')?.count).toBe(3);
    expect(s.funnel.find((f) => f.stageId === 'screen')?.count).toBe(1);
    expect(s.funnel.some((f) => f.stageId === 'rejected')).toBe(false);
    // applied: A, B, D; left applied: A, D
    expect(s.responseRate).toBeCloseTo(2 / 3);
  });

  it('computes median days per stage, open stays counting up to now', () => {
    const jobs = [job('A', { stage: 'applied' }), job('B', { stage: 'applied' })];
    const events = [
      stage('A', 'wishlist', t0),
      stage('A', 'applied', t0 + 2 * DAY, 'wishlist'),
      stage('B', 'wishlist', t0),
      stage('B', 'applied', t0 + 4 * DAY, 'wishlist'),
    ];
    const s = jobStats(jobs, events, DEFAULT_STAGES, t0 + 10 * DAY);
    expect(s.medianDaysPerStage.find((m) => m.stageId === 'wishlist')?.median).toBe(3);
    // applied stays: A 8 days, B 6 days -> median 7
    expect(s.medianDaysPerStage.find((m) => m.stageId === 'applied')?.median).toBe(7);
    expect(s.medianDaysPerStage.find((m) => m.stageId === 'offer')?.median).toBeNull();
  });

  it('groups by source, with missing source as Unknown', () => {
    const jobs = [
      job('A', { stage: 'applied', source: 'LinkedIn' }),
      job('B', { stage: 'screen', source: 'LinkedIn' }),
      job('C', { stage: 'wishlist' }),
    ];
    const events = [
      stage('A', 'applied', t0),
      stage('A', 'screen', t0 + DAY, 'applied'),
      stage('B', 'applied', t0),
      stage('C', 'wishlist', t0),
    ];
    const s = jobStats(jobs, events, DEFAULT_STAGES, NOW);
    expect(s.bySource).toEqual([
      { source: 'LinkedIn', count: 2, applied: 2, responded: 1 },
      { source: 'Unknown', count: 1, applied: 0, responded: 0 },
    ]);
  });

  it('counts applied arrivals per ISO week for the last 8 weeks', () => {
    // NOW is Wednesday 2026-12-02; this week starts Monday 2026-11-30.
    const jobs = [job('A', { stage: 'applied' }), job('B', { stage: 'applied' })];
    const events = [
      stage('A', 'applied', Date.parse('2026-11-25T10:00:00Z')),
      stage('B', 'applied', Date.parse('2026-11-30T10:00:00Z')),
      stage('B', 'applied', Date.parse('2026-11-30T11:00:00Z')),
      stage('A', 'applied', Date.parse('2026-09-01T10:00:00Z')),
    ];
    const s = jobStats(jobs, events, DEFAULT_STAGES, NOW);
    expect(s.appliedPerWeek).toHaveLength(8);
    expect(s.appliedPerWeek.at(-1)).toEqual({
      weekStart: '2026-11-30',
      count: 2,
    });
    expect(s.appliedPerWeek.at(-2)).toEqual({
      weekStart: '2026-11-23',
      count: 1,
    });
    expect(s.appliedPerWeek.reduce((n, w) => n + w.count, 0)).toBe(3);
  });

  it('returns null and empty applied metrics when the applied stage is deleted', () => {
    const stages = DEFAULT_STAGES.filter((st) => st.id !== 'applied');
    const jobs = [job('A', { stage: 'screen' })];
    const events = [stage('A', 'applied', t0), stage('A', 'screen', t0 + DAY, 'applied')];
    const s = jobStats(jobs, events, stages, NOW);
    expect(s.responseRate).toBeNull();
    expect(s.appliedPerWeek).toEqual([]);
    expect(s.bySource).toEqual([{ source: 'Unknown', count: 1, applied: 0, responded: 0 }]);
    expect(s.funnel.find((f) => f.stageId === 'screen')?.count).toBe(1);
  });

  it('has no response rate when nothing was applied', () => {
    const s = jobStats([job('A')], [stage('A', 'wishlist', t0)], DEFAULT_STAGES, NOW);
    expect(s.responseRate).toBeNull();
  });
});

describe('todayRows', () => {
  // Local noon so the local day key is 2026-12-02 in any timezone.
  const now = new Date(2026, 11, 2, 12, 0, 0).getTime();
  const terminal = ['rejected', 'ghosted', 'withdrawn'];
  const old = '2026-11-01T00:00:00Z';
  const fresh = '2026-12-01T00:00:00Z';

  it('lists overdue and due-today next actions, and stale jobs with the reminder window', () => {
    const jobs = [
      job('overdue', { stage: 'applied', updatedAt: fresh, nextAction: { text: 'Chase', due: '2026-12-01' } }),
      job('today', { stage: 'applied', updatedAt: fresh, nextAction: { text: 'Reply', due: '2026-12-02' } }),
      job('future', { stage: 'applied', updatedAt: fresh, nextAction: { text: 'Later', due: '2026-12-09' } }),
      job('stale', { stage: 'screen', updatedAt: old }),
      job('closed', { stage: 'rejected', updatedAt: old }),
    ];
    const rows = todayRows(jobs, [], { terminal, reminderDays: 7, now });
    expect(rows.map((r) => [r.job.id, r.reason])).toEqual([
      ['overdue', 'Overdue: Chase'],
      ['today', 'Due today: Reply'],
      ['stale', 'No activity for 7 days'],
    ]);
  });

  it('uses the reminder days from preferences', () => {
    const prev = useStore.getState().preferences;
    const jobs = [job('A', { stage: 'applied', updatedAt: fresh })];
    try {
      useStore.setState({ preferences: { ...prev, reminderDays: 3 } });
      // Last activity 2026-12-01 00:00Z: stale after 3 days, not yet after 30.
      expect(
        todayRows(jobs, [], { terminal, reminderDays: getReminderDays(), now: Date.parse('2026-12-04T12:00:00Z') }),
      ).toHaveLength(1);
      expect(todayRows(jobs, [], { terminal, reminderDays: getReminderDays(), now })).toHaveLength(0);
      useStore.setState({ preferences: { ...prev, reminderDays: 30 } });
      expect(
        todayRows(jobs, [], { terminal, reminderDays: getReminderDays(), now: Date.parse('2026-12-04T12:00:00Z') }),
      ).toHaveLength(0);
    } finally {
      useStore.setState({ preferences: prev });
    }
  });
});
