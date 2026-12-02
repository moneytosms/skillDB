import { v4 as uuidv4 } from 'uuid';
import type { Bullet, Education, Experience, MiscItem, PersonalInfo, ProfileData, Project, Skill } from '../store/useStore';

export type DiffStatus = 'new' | 'changed' | 'same';

export type SectionKey = 'experience' | 'projects' | 'education' | 'skills' | 'miscellaneous';

export const SECTIONS: SectionKey[] = ['experience', 'projects', 'education', 'skills', 'miscellaneous'];

type SectionItem = { experience: Experience; projects: Project; education: Education; skills: Skill; miscellaneous: MiscItem };

/** `id` identifies the incoming item for decisions (`section:index`); `key` is the match key. */
export type DiffItem<T> = { id: string; key: string; status: DiffStatus; current?: T; incoming: T };

export type PersonalInfoChange = { id: string; field: keyof PersonalInfo; current: string; incoming: string };

export type ProfileDiff = {
  personalInfo: PersonalInfoChange[];
  sections: { [S in SectionKey]: DiffItem<SectionItem[S]>[] };
};

/** Accepted ids (items and personalInfo fields). Missing means rejected. */
export type ImportDecisions = Record<string, boolean>;

export type ImportMode = 'merge' | 'replace';

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Normalized parts joined; blank when every part is blank, so blank items never match. */
const joinKey = (...parts: unknown[]) => (parts.some((p) => norm(p)) ? parts.map(norm).join('|') : '');

const keyOf: { [S in SectionKey]: (x: SectionItem[S]) => string } = {
  experience: (x) => joinKey(x.company, x.role),
  projects: (x) => joinKey(x.name),
  education: (x) => joinKey(x.institution, x.degree),
  skills: (x) => joinKey(x.category),
  miscellaneous: (x) => joinKey(x.type, x.title),
};

const unionStrings = (a: string[], b: string[]) => {
  const out = [...a];
  for (const s of b) if (s.trim() && !out.some((x) => norm(x) === norm(s))) out.push(s);
  return out;
};

const unionBullets = (a: Bullet[], b: Bullet[]) => {
  const out = [...a];
  const ids = new Set(a.map((x) => x.id));
  for (const bullet of b) {
    if (!bullet.text.trim() || out.some((x) => norm(x.text) === norm(bullet.text))) continue;
    out.push(ids.has(bullet.id) ? { ...bullet, id: uuidv4() } : bullet);
    ids.add(bullet.id);
  }
  return out;
};

/** Incoming non-empty fields win; bullets and string lists are unioned; ids stay the existing ones. */
export function mergeItem<T extends { id: string }>(existing: T, incoming: T): T {
  const merged: Record<string, unknown> = { ...existing };
  const inc = incoming as Record<string, unknown>;
  for (const [field, value] of Object.entries(inc)) {
    if (field === 'id' || field === 'current') continue;
    const old = merged[field];
    if (field === 'bullets' && Array.isArray(value)) merged[field] = unionBullets((old as Bullet[]) ?? [], value as Bullet[]);
    else if (Array.isArray(value)) merged[field] = unionStrings(Array.isArray(old) ? (old as string[]) : [], value as string[]);
    else if (typeof value === 'string') {
      if (value.trim()) merged[field] = value;
    } else if (value !== undefined && value !== null && value !== false && (old === undefined || old === '')) merged[field] = value;
  }
  if ('current' in inc) {
    // A filled end date in the file is the source of truth; otherwise either side saying "current" keeps it.
    merged.current = typeof inc.endDate === 'string' && inc.endDate.trim() ? !!inc.current : !!merged.current || !!inc.current;
  }
  return merged as T;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function diffSection<S extends SectionKey>(section: S, current: SectionItem[S][], incoming: SectionItem[S][]): DiffItem<SectionItem[S]>[] {
  const used = new Set<number>();
  return incoming.map((item, index) => {
    const key = keyOf[section](item);
    const id = `${section}:${index}`;
    const match = key ? current.findIndex((c, i) => !used.has(i) && keyOf[section](c) === key) : -1;
    if (match < 0) return { id, key, status: 'new' as const, incoming: item };
    used.add(match);
    const existing = current[match];
    const status: DiffStatus = sameJson(mergeItem(existing, item), existing) ? 'same' : 'changed';
    return { id, key, status, current: existing, incoming: item };
  });
}

export function diffProfiles(current: ProfileData, incoming: ProfileData): ProfileDiff {
  const personalInfo: PersonalInfoChange[] = [];
  for (const field of Object.keys(incoming.personalInfo) as (keyof PersonalInfo)[]) {
    const next = String(incoming.personalInfo[field] ?? '');
    const prev = String(current.personalInfo[field] ?? '');
    if (next.trim() && next !== prev) personalInfo.push({ id: `personalInfo:${field}`, field, current: prev, incoming: next });
  }
  return {
    personalInfo,
    sections: {
      experience: diffSection('experience', current.experience, incoming.experience),
      projects: diffSection('projects', current.projects, incoming.projects),
      education: diffSection('education', current.education, incoming.education),
      skills: diffSection('skills', current.skills, incoming.skills),
      miscellaneous: diffSection('miscellaneous', current.miscellaneous, incoming.miscellaneous),
    },
  };
}

/** New and changed items and every personalInfo change accepted; unchanged items left out. */
export function defaultDecisions(diff: ProfileDiff): ImportDecisions {
  const decisions: ImportDecisions = {};
  for (const change of diff.personalInfo) decisions[change.id] = true;
  for (const section of SECTIONS) for (const item of diff.sections[section]) decisions[item.id] = item.status !== 'same';
  return decisions;
}

export function applyImport(current: ProfileData, incoming: ProfileData, diff: ProfileDiff, decisions: ImportDecisions, mode: ImportMode): ProfileData {
  if (mode === 'replace') return incoming;

  const personalInfo = { ...current.personalInfo };
  for (const change of diff.personalInfo) if (decisions[change.id]) personalInfo[change.field] = change.incoming;

  const merge = <S extends SectionKey>(section: S): SectionItem[S][] => {
    const items = [...(current[section] as SectionItem[S][])];
    const ids = new Set(items.map((x) => x.id));
    for (const item of diff.sections[section] as DiffItem<SectionItem[S]>[]) {
      if (!decisions[item.id] || item.status === 'same') continue;
      if (item.status === 'changed' && item.current) {
        const at = items.indexOf(item.current);
        if (at >= 0) items[at] = mergeItem(item.current, item.incoming);
      } else {
        const fresh = ids.has(item.incoming.id) ? { ...item.incoming, id: uuidv4() } : item.incoming;
        ids.add(fresh.id);
        items.push(fresh);
      }
    }
    return items;
  };

  return {
    personalInfo,
    experience: merge('experience'),
    projects: merge('projects'),
    education: merge('education'),
    skills: merge('skills'),
    miscellaneous: merge('miscellaneous'),
  };
}

export type FieldChange = { field: string; current: string; incoming: string };

const show = (value: unknown): string => {
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' && v && 'text' in v ? String((v as Bullet).text) : String(v))).join('\n');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value === undefined || value === null ? '' : String(value);
};

/** Fields an accepted merge would change, as text for a side-by-side view. */
export function fieldChanges<T extends { id: string }>(existing: T, incoming: T): FieldChange[] {
  const merged = mergeItem(existing, incoming) as Record<string, unknown>;
  const old = existing as Record<string, unknown>;
  return Object.keys(merged)
    .filter((field) => field !== 'id' && show(merged[field]) !== show(old[field]))
    .map((field) => ({ field, current: show(old[field]), incoming: show(merged[field]) }));
}
