import { FIXTURE_PROFILES } from '../../parse/fixtures/profiles';
import type { ExtractedProfile } from '../../ai/schemas';
import type { ProfileData } from '../../../store/useStore';

export type EvalCase = { id: string; text: string; expected: ProfileData };

const line = (...parts: (string | undefined)[]) => parts.filter((p) => p && p.trim()).join(' | ');

/** Plain-text resume rendering of a profile, the way a user would paste it. */
function toText(p: ProfileData): string {
  const i = p.personalInfo;
  const out: string[] = [
    i.name,
    line(i.email, i.phone, i.location),
    line(i.linkedin, i.github, i.website),
    '',
    'Summary',
    i.summary,
    '',
    'Experience',
  ];
  for (const e of p.experience) {
    out.push(line(e.role, e.company, `${e.startDate} - ${e.current ? 'Present' : e.endDate}`));
    for (const b of e.bullets) out.push(`- ${b.text}`);
  }
  out.push('', 'Education');
  for (const e of p.education) out.push(line(e.degree, e.institution, `${e.startDate} - ${e.endDate}`, e.cgpa && `CGPA ${e.cgpa}`));
  out.push('', 'Projects');
  for (const pr of p.projects) out.push(line(pr.name, pr.description, pr.technologies.join(', ')));
  out.push('', 'Skills');
  for (const s of p.skills) out.push(`${s.category}: ${s.items.join(', ')}`);
  return out.join('\n');
}

/** One eval case per fixture profile. Ids are the template names. */
export function evalCases(): EvalCase[] {
  return FIXTURE_PROFILES.map(({ template, profile }) => ({ id: template, text: toText(profile), expected: profile }));
}

/** The ExtractedProfile a perfect model would return for this profile. */
export function toExtracted(profile: ProfileData): ExtractedProfile {
  const { personalInfo: i } = profile;
  return {
    personalInfo: {
      name: i.name,
      email: i.email,
      phone: i.phone,
      location: i.location,
      website: i.website,
      linkedin: i.linkedin,
      github: i.github,
      leetcode: i.leetcode,
      codeforces: i.codeforces,
      summary: i.summary,
    },
    experience: profile.experience.map((e) => ({
      company: e.company,
      role: e.role,
      startDate: e.startDate,
      endDate: e.endDate,
      current: e.current,
      bullets: e.bullets.map((b) => b.text),
    })),
    projects: profile.projects.map((p) => ({
      name: p.name,
      description: p.description,
      technologies: p.technologies,
      link: p.link ?? '',
    })),
    education: profile.education.map((e) => ({
      institution: e.institution,
      degree: e.degree,
      startDate: e.startDate,
      endDate: e.endDate,
      current: e.current,
      cgpa: e.cgpa ?? '',
      percentage: e.percentage ?? '',
    })),
    skills: profile.skills.map((s) => ({ category: s.category, items: s.items })),
    miscellaneous: profile.miscellaneous.map((m) => ({
      type: m.type,
      title: m.title,
      subtitle: m.subtitle,
      date: m.date,
      description: m.description,
    })),
  };
}
