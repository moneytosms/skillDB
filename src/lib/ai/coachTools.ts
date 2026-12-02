import { tool, type InferToolInput, type InferUITools, type UIMessage } from 'ai';
import { z } from 'zod';

/**
 * Tools the Coach may call to PROPOSE vault edits. None has `execute`: the agent loop stops on a
 * call, the UI shows it as a diff card, and only the user's Apply writes to the store
 * (src/lib/chat/applyTool.ts), then answers with addToolOutput.
 */
export const coachTools = {
  addProject: tool({
    description: 'Propose adding a project to the user\'s vault.',
    inputSchema: z.object({
      name: z.string(),
      description: z.string(),
      technologies: z.array(z.string()).default([]),
      link: z.string().optional(),
    }),
  }),
  updateBullet: tool({
    description: 'Propose rewording one existing experience bullet. Use ids from the attached profile.',
    inputSchema: z.object({
      experienceId: z.string(),
      bulletId: z.string(),
      text: z.string(),
    }),
  }),
  addExperience: tool({
    description: 'Propose adding a role (job or internship) to the vault.',
    inputSchema: z.object({
      company: z.string(),
      role: z.string(),
      startDate: z.string().describe('YYYY-MM'),
      endDate: z.string().describe('YYYY-MM, empty when current'),
      current: z.boolean(),
      bullets: z.array(z.string()).default([]),
    }),
  }),
  addSkill: tool({
    description: 'Propose adding skills to a category (created if missing).',
    inputSchema: z.object({
      category: z.string(),
      items: z.array(z.string()).min(1),
    }),
  }),
  createJob: tool({
    description: 'Propose tracking a job the user wants to apply to. Use it when the user describes a job or pastes a posting.',
    inputSchema: z.object({
      company: z.string().min(1),
      role: z.string().min(1),
      url: z.string().optional(),
      location: z.string().optional(),
      jd: z.string().optional().describe('Full job description text'),
      notes: z.string().optional(),
    }),
  }),
};

export type CoachToolName = keyof typeof coachTools;
export type CoachToolInput<N extends CoachToolName> = InferToolInput<(typeof coachTools)[N]>;
/** Tool output sent back to the model after the user decides. */
export type CoachToolOutput = { status: 'applied' | 'discarded' };
export type CoachUIMessage = UIMessage<unknown, never, InferUITools<typeof coachTools>>;
