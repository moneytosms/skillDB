import type { ProfileData } from '../../store/useStore';
import { matchSkills } from '../jobs/keywords';
import type { Job } from '../jobs/types';

export const MERGE_FIELDS = ['name', 'email', 'phone', 'location', 'company', 'role', 'date', 'skills'] as const;
export type MergeField = (typeof MERGE_FIELDS)[number];

export const DEFAULT_BODY = `Dear Hiring Manager,

I am excited to apply for the {{role}} role at {{company}}. My recent work centers on {{skills}}, and I would bring that experience to your team from the start.

In my projects I have shipped features end to end, worked closely with the people who use them, and kept quality high while moving quickly. I want to bring the same focus to {{company}}.

Thank you for considering my application. I would welcome the chance to talk about how I can help. You can reach me at {{email}}.`;

const TOKEN = /\{\{\s*(\w+)\s*\}\}/g;

/** Replaces known {{field}} tokens. Unknown fields and fields missing from ctx stay as written. */
export function mergeFields(body: string, ctx: Partial<Record<MergeField, string>>): string {
  return body.replace(TOKEN, (token, key: string) => {
    if (!(MERGE_FIELDS as readonly string[]).includes(key)) return token;
    const value = ctx[key as MergeField];
    return value === undefined ? token : value;
  });
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
};

export function buildContext(profile: ProfileData, job: Job, now = new Date()): Record<MergeField, string> {
  const info = profile.personalInfo;
  return {
    name: info.name,
    email: info.email,
    phone: info.phone,
    location: info.location,
    company: job.company,
    role: job.role,
    date: now.toLocaleDateString('en-GB', DATE_FORMAT),
    skills: matchSkills(job.jd ?? '', profile)
      .matched.slice(0, 3)
      .join(', '),
  };
}
