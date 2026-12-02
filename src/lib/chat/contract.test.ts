import { describe, expect, it, vi, beforeEach } from 'vitest';
import { simulateReadableStream, streamText } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

const usage = { inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 2, text: 2, reasoning: 0 } };
const mock = new MockLanguageModelV4({
  doStream: async () => ({
    stream: simulateReadableStream({
      chunks: [
        { type: 'text-start', id: '1' },
        { type: 'text-delta', id: '1', delta: 'Hi ' },
        { type: 'text-delta', id: '1', delta: 'there' },
        { type: 'text-end', id: '1' },
        { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage },
      ],
    }),
  }),
} as never);

vi.mock('../ai/tasks', () => ({
  runTask: (_task: string, call: (ctx: object) => unknown) =>
    call({ provider: 'openai', model: 'm', apiKey: 'k', keyId: 'key1', baseURL: 'u', budget: undefined }),
}));
vi.mock('../ai/providers', () => ({ getModel: () => mock }));
vi.mock('../ai/usage', () => ({ recordUsage: vi.fn(), recordKeyUsage: vi.fn() }));

import { taskModel } from '../ai/taskModel';
import { recordUsage } from '../ai/usage';
import { createThread, updateThread, listThreads, branchThread } from './threads';
import { db } from '../db';

describe('taskModel', () => {
  it('streams through the routed model and records usage', async () => {
    const result = streamText({ model: taskModel('chat'), prompt: 'x' });
    expect(await result.text).toBe('Hi there');
    expect(recordUsage).toHaveBeenCalledWith('openai', 'm', { inputTokens: 3, outputTokens: 2 });
  });
});

describe('threads', () => {
  beforeEach(() => db.threads.clear());

  it('lists pinned first and searches title and message text', async () => {
    const a = await createThread('coach', 'Salary talk');
    const b = await createThread('coach', 'Other');
    await updateThread(b.id, { messages: [{ id: 'm1', role: 'user', parts: [{ type: 'text', text: 'Kubernetes question' }] }] });
    await updateThread(a.id, { pinned: true });
    expect((await listThreads()).map((t) => t.id)[0]).toBe(a.id);
    expect((await listThreads('kubernetes')).map((t) => t.id)).toEqual([b.id]);
    expect((await listThreads('salary')).map((t) => t.id)).toEqual([a.id]);
  });

  it('branches up to a message', async () => {
    const t = await createThread();
    t.messages = [
      { id: 'm1', role: 'user', parts: [{ type: 'text', text: 'a' }] },
      { id: 'm2', role: 'assistant', parts: [{ type: 'text', text: 'b' }] },
    ];
    const branch = await branchThread(t, 'm1');
    expect(branch.messages.map((m) => m.id)).toEqual(['m1']);
    expect(branch.id).not.toBe(t.id);
  });
});
