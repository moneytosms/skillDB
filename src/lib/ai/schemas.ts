import { z } from 'zod';

// Every field is required so the schemas stay valid for strict structured output
// (OpenAI). Missing values are returned as "" or [].

export const extractedProfileSchema = z.object({
  personalInfo: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    website: z.string(),
    linkedin: z.string(),
    github: z.string(),
    leetcode: z.string(),
    codeforces: z.string(),
    summary: z.string(),
  }),
  experience: z.array(
    z.object({
      company: z.string(),
      role: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      current: z.boolean(),
      bullets: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      technologies: z.array(z.string()),
      link: z.string(),
    }),
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      current: z.boolean(),
      cgpa: z.string(),
      percentage: z.string(),
    }),
  ),
  skills: z.array(
    z.object({
      category: z.string(),
      items: z.array(z.string()),
    }),
  ),
  miscellaneous: z.array(
    z.object({
      type: z.string(),
      title: z.string(),
      subtitle: z.string(),
      date: z.string(),
      description: z.string(),
    }),
  ),
});

export type ExtractedProfile = z.infer<typeof extractedProfileSchema>;

export const tailoredResumeSchema = z.object({
  personalInfo: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    linkedin: z.string(),
    github: z.string(),
    leetcode: z.string(),
    codeforces: z.string(),
    website: z.string(),
  }),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      details: z.string(),
    }),
  ),
  experience: z.array(
    z.object({
      company: z.string(),
      role: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      description: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      link: z.string(),
      description: z.string(),
      technologies: z.array(z.string()),
    }),
  ),
  // An array keeps the schema strict-mode friendly; it is turned into the
  // { category: value } object the resume template reads.
  skills: z.array(
    z.object({
      category: z.string(),
      value: z.string(),
    }),
  ),
  certifications: z.array(
    z.object({
      name: z.string(),
      issuer: z.string(),
      link: z.string(),
    }),
  ),
  awards: z.array(z.string()),
  coverLetter: z.string(),
});

export type TailoredResume = z.infer<typeof tailoredResumeSchema>;

export function tailoredResumeToJSON(resume: TailoredResume) {
  const skills: Record<string, string> = {};
  for (const s of resume.skills) {
    if (s.category) skills[s.category] = s.value;
  }
  return { ...resume, skills };
}

export const bulletVariantsSchema = z.object({ variants: z.array(z.string()) });
