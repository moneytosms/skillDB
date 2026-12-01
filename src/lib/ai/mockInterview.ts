import { generateText, Output } from 'ai';
import { z } from 'zod';
import { useStore } from '../../store/useStore';
import { getPrompt } from './prompts';
import { taskModel } from './taskModel';

const score = z.number().int().min(1).max(5);

const rubricSchema = z.object({
  scores: z.object({ situation: score, task: score, action: score, result: score, clarity: score }),
  feedback: z.string(),
  stronger: z.string(),
});

export type Rubric = z.infer<typeof rubricSchema>;
export type Turn = { question: string; answer: string; seconds: number; rubric: Rubric };

function instructions(includeProfile: boolean): string {
  const base = getPrompt('coach-mock-interview');
  return includeProfile ? `${base}\n\nUser profile (JSON):\n${JSON.stringify(useStore.getState().profile)}` : base;
}

async function ask<SCHEMA extends z.ZodType>(includeProfile: boolean, prompt: string, schema: SCHEMA, signal?: AbortSignal): Promise<z.infer<SCHEMA>> {
  const result = await generateText({
    model: taskModel('chat'),
    instructions: instructions(includeProfile),
    prompt,
    output: Output.object({ schema }),
    abortSignal: signal,
  });
  return result.output as z.infer<SCHEMA>;
}

export async function nextQuestion(opts: { target: string; asked: string[]; includeProfile: boolean; signal?: AbortSignal }): Promise<string> {
  const target = opts.target.trim() ? `The candidate is preparing for: ${opts.target.trim()}.` : 'The candidate did not name a role or company.';
  const asked = opts.asked.length ? `Questions already asked (never repeat or rephrase these):\n${opts.asked.map((q) => `- ${q}`).join('\n')}` : 'No questions asked yet.';
  const prompt = `${target}\n${asked}\n\nAsk the next behavioral interview question. Return JSON with a single "question" key holding only the question.`;
  const { question } = await ask(opts.includeProfile, prompt, z.object({ question: z.string() }), opts.signal);
  return question;
}

export async function gradeAnswer(opts: { question: string; answer: string; seconds: number; includeProfile: boolean; signal?: AbortSignal }): Promise<Rubric> {
  const prompt = `Question: ${opts.question}
Answer (took ${opts.seconds} seconds; aim for under 120):
${opts.answer}

Grade the answer with the STAR method. Return JSON with:
- "scores": integers 1-5 for "situation", "task", "action", "result" and "clarity"
- "feedback": two or three sentences of specific feedback
- "stronger": one concrete change that would make this answer stronger`;
  return ask(opts.includeProfile, prompt, rubricSchema, opts.signal);
}

export async function summarize(opts: { target: string; turns: Turn[]; includeProfile: boolean; signal?: AbortSignal }): Promise<string> {
  const turns = opts.turns
    .map(
      (t, i) =>
        `Q${i + 1}: ${t.question}\nAnswer (${t.seconds}s): ${t.answer}\nScores: ${JSON.stringify(t.rubric.scores)}\nFeedback: ${t.rubric.feedback}`,
    )
    .join('\n\n');
  const prompt = `Mock interview${opts.target.trim() ? ` for ${opts.target.trim()}` : ''} is over. Turns:

${turns}

Write a session summary in markdown: overall impression, average scores per STAR dimension and clarity, top 2 strengths, top 2 fixes. Return JSON with a single "summary" key.`;
  const { summary } = await ask(opts.includeProfile, prompt, z.object({ summary: z.string() }), opts.signal);
  return summary;
}
