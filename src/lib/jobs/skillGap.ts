import type { ProfileData } from '../../store/useStore';
import { extractJdTerms } from '../ats/jd';
import { matchSkills } from './keywords';
import type { Job } from './types';

export type GapRow = {
  skill: string;
  count: number;
  pct: number;
  inVault: boolean;
};

/** Skills across all saved job descriptions: how many jobs ask for each, and whether the vault shows it. */
export function skillGap(jobs: Job[], profile: ProfileData): GapRow[] {
  const withJd = jobs.filter((j) => j.jd?.trim());
  const rows = new Map<string, { count: number; inVault: boolean }>();

  for (const job of withJd) {
    const jd = job.jd as string;
    const missing = new Set(matchSkills(jd, profile).missing);
    const skills = new Set(extractJdTerms(jd).terms.map((t) => t.term));
    for (const skill of skills) {
      const row = rows.get(skill) ?? { count: 0, inVault: false };
      row.count += 1;
      row.inVault ||= !missing.has(skill);
      rows.set(skill, row);
    }
  }

  return [...rows.entries()]
    .map(([skill, r]) => ({
      skill,
      count: r.count,
      pct: r.count / withJd.length,
      inVault: r.inVault,
    }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));
}
