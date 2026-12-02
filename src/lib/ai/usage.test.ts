import { afterEach, describe, expect, it } from 'vitest';
import { USAGE_STORAGE_KEY, readKeyUsage, readUsage, recordKeyUsage, recordUsage } from './usage';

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

describe('recordKeyUsage', () => {
  it('counts per key per month and flags crossing the budget once', () => {
    const dec = new Date('2026-12-05T00:00:00Z');
    expect(recordKeyUsage('k1', { inputTokens: 60, outputTokens: 30 }, 100, dec)).toBe(false);
    expect(recordKeyUsage('k1', { inputTokens: 10, outputTokens: 0 }, 100, dec)).toBe(true);
    expect(recordKeyUsage('k1', { inputTokens: 10, outputTokens: 0 }, 100, dec)).toBe(false);
    expect(readKeyUsage(dec).k1).toMatchObject({ requests: 3, inputTokens: 80, outputTokens: 30 });
    expect(readKeyUsage(new Date('2027-01-02T00:00:00Z'))).toEqual({});
  });
});

describe('recordKeyUsage', () => {
  it('counts per key per month and flags crossing the budget once', () => {
    const dec = new Date('2026-12-05T00:00:00Z');
    expect(recordKeyUsage('k1', { inputTokens: 60, outputTokens: 30 }, 100, dec)).toBe(false);
    expect(recordKeyUsage('k1', { inputTokens: 10, outputTokens: 0 }, 100, dec)).toBe(true);
    expect(recordKeyUsage('k1', { inputTokens: 10, outputTokens: 0 }, 100, dec)).toBe(false);
    expect(readKeyUsage(dec).k1).toMatchObject({ requests: 3, inputTokens: 80, outputTokens: 30 });
    expect(readKeyUsage(new Date('2027-01-02T00:00:00Z'))).toEqual({});
  });
});
