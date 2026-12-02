import { v4 as uuidv4 } from 'uuid';
import type { z } from 'zod';
import { coachTools, type CoachToolInput, type CoachToolName } from '../ai/coachTools';
import { useStore, type ProfileData } from '../../store/useStore';
import { createJob, deleteJob } from '../jobs/jobs';

export const MISSING_BULLET = 'That bullet no longer exists in your vault.';

export type ToolPreview = {
  title: string;
  rows: { label: string; before?: string; after: string }[];
  error?: string;
};

const schemaOf = (name: CoachToolName) => coachTools[name]?.inputSchema as z.ZodType | undefined;

function parseInput<N extends CoachToolName>(name: N, input: unknown): CoachToolInput<N> {
  const schema = schemaOf(name);
  if (!schema) throw new Error(`Unknown tool: ${String(name)}`);
  return schema.parse(input) as CoachToolInput<N>;
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function findBullet(profile: ProfileData, experienceId: string, bulletId: string) {
  const exp = profile.experience.find((e) => e.id === experienceId);
  const bullet = exp?.bullets.find((b) => b.id === bulletId);
  return exp && bullet ? { exp, bullet } : null;
}

/** Prefix of undo ids for jobs: jobs live in Dexie, not in the vault backups. */
const JOB_UNDO = 'job:';

/**
 * Applies a Coach tool call. Vault tools take a backup first and return its id for undo.
 * createJob writes to Dexie and resolves to a job undo id.
 */
export function applyTool(name: Exclude<CoachToolName, 'createJob'>, input: unknown): string;
export function applyTool(name: 'createJob', input: unknown): Promise<string>;
export function applyTool(name: CoachToolName, input: unknown): string | Promise<string>;
export function applyTool(name: CoachToolName, input: unknown): string | Promise<string> {
  const store = useStore.getState();
  switch (name) {
    case 'createJob': {
      const { company, role, ...rest } = parseInput('createJob', input);
      return createJob({ company, role, ...rest }).then((job) => `${JOB_UNDO}${job.id}`);
    }
    case 'addProject': {
      const { name: projectName, description, technologies, link } = parseInput('addProject', input);
      const backupId = store.createBackup();
      store.addProject({ name: projectName, description, technologies, link });
      return backupId;
    }
    case 'addExperience': {
      const { company, role, startDate, endDate, current, bullets } = parseInput('addExperience', input);
      const backupId = store.createBackup();
      store.addExperience({
        company,
        role,
        startDate,
        endDate,
        current,
        bullets: bullets.map((text) => ({ id: uuidv4(), text, skills: [] })),
      });
      return backupId;
    }
    case 'updateBullet': {
      const { experienceId, bulletId, text } = parseInput('updateBullet', input);
      const found = findBullet(store.profile, experienceId, bulletId);
      if (!found) throw new Error(MISSING_BULLET);
      const backupId = store.createBackup();
      store.updateExperience(experienceId, {
        bullets: found.exp.bullets.map((b) => (b.id === bulletId ? { ...b, text } : b)),
      });
      return backupId;
    }
    case 'addSkill': {
      const { category, items } = parseInput('addSkill', input);
      const backupId = store.createBackup();
      const existing = store.profile.skills.find((s) => sameText(s.category, category));
      if (existing) {
        const added = newSkillItems(existing.items, items);
        if (added.length) store.updateSkill(existing.id, { items: [...existing.items, ...added] });
      } else {
        store.addSkill({ category, items: newSkillItems([], items) });
      }
      return backupId;
    }
    default:
      throw new Error(`Unknown tool: ${String(name)}`);
  }
}

/** Items not already present (case-insensitive), deduplicated among themselves. */
function newSkillItems(current: string[], items: string[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (!item.trim()) continue;
    if ([...current, ...out].some((c) => sameText(c, item))) continue;
    out.push(item);
  }
  return out;
}

export function undoApply(undoId: string): void | Promise<void> {
  if (undoId.startsWith(JOB_UNDO)) return deleteJob(undoId.slice(JOB_UNDO.length));
  useStore.getState().restoreBackup(undoId);
}

const TITLES: Record<CoachToolName, string> = {
  addProject: 'Add project',
  updateBullet: 'Reword bullet',
  addExperience: 'Add experience',
  addSkill: 'Add skills',
  createJob: 'New job',
};

/** What the diff card shows. Pure: never writes to the store. */
export function previewTool(name: CoachToolName, input: unknown, profile: ProfileData): ToolPreview {
  const parsed = schemaOf(name)?.safeParse(input);
  if (!parsed || !parsed.success) {
    return { title: TITLES[name] ?? 'Proposed change', rows: [], error: 'The proposed change is incomplete or malformed.' };
  }
  switch (name) {
    case 'addProject': {
      const p = parsed.data as CoachToolInput<'addProject'>;
      const rows: ToolPreview['rows'] = [
        { label: 'Name', after: p.name },
        { label: 'Description', after: p.description },
      ];
      if (p.technologies.length) rows.push({ label: 'Technologies', after: p.technologies.join(', ') });
      if (p.link) rows.push({ label: 'Link', after: p.link });
      return { title: TITLES.addProject, rows };
    }
    case 'addExperience': {
      const e = parsed.data as CoachToolInput<'addExperience'>;
      const rows: ToolPreview['rows'] = [
        { label: 'Role', after: e.role },
        { label: 'Company', after: e.company },
        { label: 'Dates', after: `${e.startDate} - ${e.current ? 'Present' : e.endDate}` },
      ];
      e.bullets.forEach((text, i) => rows.push({ label: `Bullet ${i + 1}`, after: text }));
      return { title: `${TITLES.addExperience} at ${e.company}`, rows };
    }
    case 'updateBullet': {
      const u = parsed.data as CoachToolInput<'updateBullet'>;
      const found = findBullet(profile, u.experienceId, u.bulletId);
      if (!found) return { title: TITLES.updateBullet, rows: [{ label: 'Bullet', after: u.text }], error: MISSING_BULLET };
      return {
        title: `${TITLES.updateBullet} at ${found.exp.company || 'this role'}`,
        rows: [{ label: 'Bullet', before: found.bullet.text, after: u.text }],
      };
    }
    case 'addSkill': {
      const s = parsed.data as CoachToolInput<'addSkill'>;
      const existing = profile.skills.find((k) => sameText(k.category, s.category));
      const added = newSkillItems(existing?.items ?? [], s.items);
      return {
        title: `${TITLES.addSkill} to ${existing?.category ?? s.category}`,
        rows: [
          {
            label: existing ? 'Skills' : 'New category',
            ...(existing ? { before: existing.items.join(', ') } : {}),
            after: added.length ? [...(existing?.items ?? []), ...added].join(', ') : 'Already in your vault',
          },
        ],
      };
    }
    case 'createJob': {
      const j = parsed.data as CoachToolInput<'createJob'>;
      const rows: ToolPreview['rows'] = [
        { label: 'Company', after: j.company },
        { label: 'Role', after: j.role },
      ];
      if (j.location) rows.push({ label: 'Location', after: j.location });
      if (j.url) rows.push({ label: 'Link', after: j.url });
      if (j.jd) rows.push({ label: 'Job description', after: `${j.jd.length} characters` });
      return { title: TITLES.createJob, rows };
    }
    default:
      return { title: 'Proposed change', rows: [], error: 'This change type is not supported.' };
  }
}
