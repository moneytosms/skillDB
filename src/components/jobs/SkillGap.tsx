import { useMemo } from 'react';
import type { ProfileData } from '../../store/useStore';
import { skillGap } from '../../lib/jobs/skillGap';
import type { Job } from '../../lib/jobs/types';

const TOP = 15;

/** Top skills asked for across saved job descriptions, flagged when the vault lacks them. */
export function SkillGap({ jobs, profile }: { jobs: Job[]; profile: ProfileData }) {
  const rows = useMemo(() => skillGap(jobs, profile), [jobs, profile]);
  const withJd = useMemo(() => jobs.filter((j) => j.jd?.trim()).length, [jobs]);

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Add job descriptions to see skill gaps</p>;
  }

  return (
    <ul className="divide-y divide-border">
      {rows.slice(0, TOP).map((r) => (
        <li key={r.skill} className="flex items-center justify-between gap-4 py-2 text-sm">
          <span className="truncate">{r.skill}</span>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <span className="text-muted-foreground">
              {r.count} of {withJd} jobs ({Math.round(r.pct * 100)}%)
            </span>
            <span
              className={
                r.inVault
                  ? 'rounded-full border border-border px-2 py-0.5 text-xs'
                  : 'rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-xs font-medium'
              }
            >
              {r.inVault ? 'In vault' : 'Missing'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
