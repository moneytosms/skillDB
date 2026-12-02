import { useMemo } from 'react';
import { useStore } from '../../store/useStore';
import { useAllJobEvents } from '../../lib/jobs/useJobs';
import { getStages } from '../../lib/jobs/stages';
import { jobStats } from '../../lib/jobs/stats';
import type { JobViewProps } from '../../lib/jobs/types';
import { SkillGap } from './SkillGap';

export function JobStats({ jobs }: JobViewProps) {
  const events = useAllJobEvents();
  const profile = useStore((s) => s.profile);
  const stages = getStages();
  const stats = useMemo(() => jobStats(jobs, events, stages), [jobs, events]);

  if (jobs.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <p className="text-sm text-muted-foreground">No jobs yet. Add a job on the board to see stats here.</p>
      </div>
    );
  }

  const terminal = new Set(stages.filter((s) => s.terminal).map((s) => s.id));
  const active = jobs.filter((j) => !terminal.has(j.stage)).length;
  const offers = stats.funnel.find((f) => f.stageId === 'offer')?.count ?? 0;
  const maxFunnel = Math.max(0, ...stats.funnel.map((f) => f.count));
  const maxSource = Math.max(0, ...stats.bySource.map((s) => s.count));
  const maxWeek = Math.max(0, ...stats.appliedPerWeek.map((w) => w.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Tile label="Total" value={String(stats.total)} />
        <Tile label="Active" value={String(active)} />
        <Tile
          label="Response rate"
          value={stats.responseRate === null ? '-' : `${Math.round(stats.responseRate * 100)}%`}
        />
        <Tile label="Offers" value={String(offers)} />
      </div>

      <Section title="Funnel" hint="Jobs that ever reached each stage.">
        <Bars
          rows={stats.funnel.map((f) => ({
            key: f.stageId,
            label: f.label,
            count: f.count,
          }))}
          max={maxFunnel}
        />
      </Section>

      <Section title="Sources" hint="Applied and responded counts per source.">
        <Bars
          rows={stats.bySource.map((s) => ({
            key: s.source,
            label: s.source,
            count: s.count,
            note: `${s.applied} applied, ${s.responded} responded`,
          }))}
          max={maxSource}
        />
      </Section>

      <Section title="Applied per week" hint="Jobs that arrived in Applied, last 8 weeks.">
        {stats.appliedPerWeek.length ? (
          <Bars
            rows={stats.appliedPerWeek.map((w) => ({
              key: w.weekStart,
              label: `Week of ${w.weekStart}`,
              count: w.count,
            }))}
            max={maxWeek}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No Applied stage in your job tracker.</p>
        )}
      </Section>

      <Section title="Median days per stage" hint="Open stays count up to today.">
        <ul className="divide-y divide-border">
          {stats.medianDaysPerStage.map((m) => (
            <li key={m.stageId} className="flex items-center justify-between py-2 text-sm">
              <span>{m.label}</span>
              <span className="text-muted-foreground">
                {m.median === null ? 'No data' : `${formatDays(m.median)} days`}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Skill gap" hint="Skills asked for across your saved job descriptions.">
        <SkillGap jobs={jobs} profile={profile} />
      </Section>
    </div>
  );
}

const formatDays = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
      <div className="text-sm font-medium text-muted-foreground mb-1">{label}</div>
      <div className="text-3xl font-light">{value}</div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground mb-4">{hint}</p>
      {children}
    </section>
  );
}

type BarRow = { key: string; label: string; count: number; note?: string };

function Bars({ rows, max }: { rows: BarRow[]; max: number }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex items-center justify-between gap-4 mb-1">
            <span className="truncate">{r.label}</span>
            <span className="text-muted-foreground whitespace-nowrap">
              {r.count}
              {r.note ? ` · ${r.note}` : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-secondary overflow-hidden">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${max > 0 ? (r.count / max) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
