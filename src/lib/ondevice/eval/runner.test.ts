import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModel } from 'ai';
import { evalCases, toExtracted } from './fixtures';
import { runEval } from './runner';
import OnDeviceEval from '../../../pages/OnDeviceEval';

const transformersJS = vi.fn();
vi.mock('@browser-ai/transformers-js', () => ({
  transformersJS: (...args: unknown[]) => transformersJS(...args),
  doesBrowserSupportTransformersJS: () => true,
}));
vi.mock('@browser-ai/core', () => ({
  browserAI: { chat: vi.fn() },
  doesBrowserSupportBrowserAI: () => true,
}));

const usage = { inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 20, text: 20, reasoning: 0 } };

function modelReplying(...replies: (string | Error)[]): LanguageModel {
  let i = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const next = replies[Math.min(i++, replies.length - 1)];
      if (next instanceof Error) throw next;
      return {
        content: [{ type: 'text', text: next }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage,
        warnings: [],
      };
    },
  } as never) as unknown as LanguageModel;
}

const [first] = evalCases();
const one = [first];
const good = JSON.stringify(toExtracted(first.expected));

describe('runEval', () => {
  it('scores valid JSON output', async () => {
    const run = await runEval({ model: 'm', modelFactory: async () => modelReplying(good), cases: one });
    const [r] = run.results;
    expect(run.loaded).toBe(true);
    expect(r.validJson).toBe(true);
    expect(r.schemaValid).toBe(true);
    expect(r.accuracy).toBe(1);
    expect(r.attempts).toBe(1);
    expect(r.outputTokens).toBe(20);
    expect(run.summary.schemaValidRate).toBe(1);
    expect(run.proposed.extract).toBe(true);
  });

  it('accepts JSON wrapped in prose and a code fence', async () => {
    const wrapped = `Here is the profile:\n\`\`\`json\n${good}\n\`\`\`\nHope this helps.`;
    const run = await runEval({ model: 'm', modelFactory: async () => modelReplying(wrapped), cases: one });
    expect(run.results[0].validJson).toBe(true);
    expect(run.results[0].schemaValid).toBe(true);
  });

  it('retries after invalid output and keeps the successful attempt', async () => {
    const run = await runEval({ model: 'm', modelFactory: async () => modelReplying('not json at all', good), cases: one });
    const [r] = run.results;
    expect(r.attempts).toBe(2);
    expect(r.schemaValid).toBe(true);
    expect(r.error).toBeUndefined();
  });

  it('scores invalid output as 0 after the retry also fails', async () => {
    const run = await runEval({ model: 'm', modelFactory: async () => modelReplying('{"personalInfo": 3}'), cases: one });
    const [r] = run.results;
    expect(r.attempts).toBe(2);
    expect(r.validJson).toBe(true);
    expect(r.schemaValid).toBe(false);
    expect(r.accuracy).toBe(0);
    expect(r.error).toBe('output failed schema');
    expect(run.proposed.extract).toBe(false);
  });

  it('records a generation error on the case without throwing', async () => {
    const run = await runEval({ model: 'm', modelFactory: async () => modelReplying(new Error('GPU lost')), cases: one });
    const [r] = run.results;
    expect(r.error).toBe('GPU lost');
    expect(r.schemaValid).toBe(false);
    expect(r.attempts).toBe(2);
    expect(run.loaded).toBe(true);
  });

  it('marks every case failed when the model does not load', async () => {
    const onProgress = vi.fn();
    const factory = vi.fn(async () => {
      throw new Error('no weights');
    });
    const cases = evalCases();
    const run = await runEval({ model: 'm', modelFactory: factory, cases, onProgress });
    expect(run.loaded).toBe(false);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(run.results.every((r) => r.error?.startsWith('model failed to load'))).toBe(true);
    expect(run.summary.loaded).toBe(false);
    expect(run.proposed.chat).toBe(false);
    expect(onProgress).toHaveBeenLastCalledWith(cases.length, cases.length);
  });
});

describe('OnDeviceEval page', () => {
  afterEach(cleanup);

  it('keeps the run button disabled until the download checkbox is ticked, and loads nothing', async () => {
    render(createElement(OnDeviceEval));
    const run = await screen.findByRole('button', { name: 'Run eval' });
    await vi.waitFor(() => expect((run as HTMLButtonElement).disabled).toBe(true));
    const box = screen.getByRole('checkbox');
    await userEvent.click(box);
    expect((run as HTMLButtonElement).disabled).toBe(false);
    expect(transformersJS).not.toHaveBeenCalled();
  });
});
