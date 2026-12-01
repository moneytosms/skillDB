import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../../store/useStore';
import { reviewResumeForAts } from './tasks';
import { getModel } from './providers';
import { atsReviewSchema } from './schemas';

vi.mock('ai', async (orig) => ({ ...(await orig<typeof import('ai')>()), generateText: vi.fn() }));
vi.mock('./providers', async (orig) => ({ ...(await orig<typeof import('./providers')>()), getModel: vi.fn(() => ({})) }));
vi.mock('./usage', () => ({ recordUsage: vi.fn(), recordKeyUsage: vi.fn() }));

const gen = vi.mocked(generateText);
const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };

const review = {
  semanticMatch: { score: 72, summary: 'Strong backend fit.', gaps: ['Kubernetes'] },
  suggestions: [{ target: '', original: 'helped with billing', rewrite: 'Built billing pipeline for [X] users', why: 'Weak verb' }],
  recruiterView: {
    applies: true,
    categories: [
      { name: 'Open source', rating: 2, note: 'None listed.' },
      { name: 'Projects', rating: 3, note: 'One project.' },
      { name: 'Production experience', rating: 4, note: 'Shipped billing.' },
      { name: 'Skills', rating: 4, note: 'Relevant stack.' },
    ],
  },
};

describe('atsReviewSchema', () => {
  it('parses a valid review', () => {
    expect(atsReviewSchema.parse(review)).toEqual(review);
  });

  it('rejects a review with a missing field', () => {
    const { recruiterView: _, ...missing } = review;
    expect(atsReviewSchema.safeParse(missing).success).toBe(false);
    expect(atsReviewSchema.safeParse({ ...review, semanticMatch: { score: 50, summary: '' } }).success).toBe(false);
  });
});

describe('reviewResumeForAts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({
      apiKeys: { ...emptyApiKeys(), gemini: [{ id: 'k1', name: 'K', key: 'secret' }] },
      preferences: { ...DEFAULT_PREFERENCES, aiProvider: 'gemini', aiModel: 'm', routes: { 'ats-review': { models: [{ provider: 'gemini', model: 'reviewer' }] } } },
    });
  });

  it('runs on the ats-review route and sends the resume and job description', async () => {
    gen.mockResolvedValueOnce({ output: review, totalUsage: usage } as never);
    const result = await reviewResumeForAts({ resumeText: 'Jane Doe\nBuilt billing', jd: 'Backend engineer, Go' });
    expect(result).toEqual(review);
    expect(getModel).toHaveBeenCalledWith('gemini', 'reviewer', 'secret', expect.any(String));
    expect(gen.mock.calls[0][0].prompt).toContain('Built billing');
    expect(gen.mock.calls[0][0].prompt).toContain('Backend engineer, Go');
  });

  it('asks for an empty semantic match without a job description', async () => {
    gen.mockResolvedValueOnce({ output: review, totalUsage: usage } as never);
    await reviewResumeForAts({ resumeText: 'Jane Doe' });
    expect(gen.mock.calls[0][0].prompt).toContain('No job description was given.');
  });
});
