import { afterEach, describe, expect, it } from 'vitest';
import { USAGE_STORAGE_KEY, readUsage, recordUsage } from './usage';

afterEach(() => {
  localStorage.clear();
});

describe('recordUsage', () => {
  it('adds token totals per provider and model', () => {
    recordUsage('openai', 'gpt-x', { inputTokens: 10, outputTokens: 5 });
    recordUsage('openai', 'gpt-x', { inputTokens: 3, outputTokens: undefined });
    recordUsage('groq', 'llama', { inputTokens: 1, outputTokens: 2 });

    expect(readUsage()).toEqual({
      'openai:gpt-x': { inputTokens: 13, outputTokens: 5 },
      'groq:llama': { inputTokens: 1, outputTokens: 2 },
    });
  });

  it('does not throw on corrupt storage', () => {
    localStorage.setItem(USAGE_STORAGE_KEY, '{not json');
    expect(() => recordUsage('gemini', 'm', { inputTokens: 1, outputTokens: 1 })).not.toThrow();
  });
});
