import { describe, expect, it, vi } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';

const usage = { inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 2, text: 2, reasoning: 0 } };
let reply = '';
const mock = new MockLanguageModelV4({
  doGenerate: async () => ({
    content: [{ type: 'text', text: reply }],
    finishReason: { unified: 'stop', raw: 'stop' },
    usage,
    warnings: [],
  }),
} as never);

vi.mock('./taskModel', () => ({ taskModel: () => mock }));

import { gradeAnswer, nextQuestion } from './mockInterview';

const rubric = {
  scores: { situation: 4, task: 3, action: 5, result: 2, clarity: 4 },
  feedback: 'Good actions, weak result.',
  stronger: 'Quantify the outcome.',
};

describe('mockInterview', () => {
  it('returns the parsed rubric', async () => {
    reply = JSON.stringify(rubric);
    const result = await gradeAnswer({ question: 'Q', answer: 'A', seconds: 30, includeProfile: false });
    expect(result).toEqual(rubric);
  });

  it('rejects out-of-range scores', async () => {
    reply = JSON.stringify({ ...rubric, scores: { ...rubric.scores, result: 9 } });
    await expect(gradeAnswer({ question: 'Q', answer: 'A', seconds: 30, includeProfile: false })).rejects.toThrow();
  });

  it('returns the next question', async () => {
    reply = JSON.stringify({ question: 'Tell me about a conflict.' });
    expect(await nextQuestion({ target: 'Acme', asked: [], includeProfile: true })).toBe('Tell me about a conflict.');
  });
});
