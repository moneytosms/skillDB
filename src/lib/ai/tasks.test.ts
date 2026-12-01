import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateText, TypeValidationError } from 'ai';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../../store/useStore';
import { recordKeyUsage, recordUsage } from './usage';
import { generateJSONResume, rewriteBullet } from './tasks';
import { getModel } from './providers';

vi.mock('ai', async (orig) => ({ ...(await orig<typeof import('ai')>()), generateText: vi.fn() }));
vi.mock('./providers', async (orig) => ({ ...(await orig<typeof import('./providers')>()), getModel: vi.fn(() => ({})) }));
vi.mock('./usage', () => ({ recordUsage: vi.fn(), recordKeyUsage: vi.fn() }));

const gen = vi.mocked(generateText);
const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };
const resume = {
  personalInfo: { name: 'Ada', email: '', phone: '', location: '', linkedin: '', github: '', leetcode: '', codeforces: '', website: '' },
  education: [], experience: [], projects: [], certifications: [], awards: [], coverLetter: '',
  skills: [{ category: 'Languages', value: 'TS' }],
};

const useProvider = (provider: 'gemini' | 'anthropic') =>
  useStore.setState({
    apiKeys: { ...emptyApiKeys(), [provider]: [{ id: 'k1', name: 'K', key: 'secret' }] },
    preferences: { ...DEFAULT_PREFERENCES, aiProvider: provider, aiModel: 'm' },
  });

describe('generateStructured via generateJSONResume', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProvider('gemini');
  });

  it('retries once with the validation error when the output misses the schema', async () => {
    gen
      .mockRejectedValueOnce(new TypeValidationError({ value: {}, cause: new Error('skills missing') }))
      .mockResolvedValueOnce({ output: resume, totalUsage: usage } as never);
    const json = JSON.parse(await generateJSONResume('Backend role', '{}'));
    expect(gen).toHaveBeenCalledTimes(2);
    expect(gen.mock.calls[1][0].prompt).toContain('did not match the required JSON schema');
    expect(gen.mock.calls[1][0].prompt).toContain('skills missing');
    expect(json.skills).toEqual({ Languages: 'TS' });
    expect(recordUsage).toHaveBeenCalledWith('gemini', 'm', usage);
    expect(recordKeyUsage).toHaveBeenCalledWith('k1', usage, undefined);
  });

  it('does not retry errors that are not schema failures', async () => {
    gen.mockRejectedValue(new Error('network down'));
    await expect(generateJSONResume('Backend role', '{}')).rejects.toThrow('network down');
    expect(gen).toHaveBeenCalledTimes(1);
  });

  it('caps Anthropic output tokens by default', async () => {
    useProvider('anthropic');
    gen.mockResolvedValueOnce({ output: resume, totalUsage: usage } as never);
    await generateJSONResume('Backend role', '{}');
    expect(gen.mock.calls[0][0].maxOutputTokens).toBe(4096);
  });
});

describe('rewriteBullet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProvider('gemini');
  });

  it('returns 3 variants using the rewrite route', async () => {
    const prefs = useStore.getState().preferences;
    useStore.setState({ preferences: { ...prefs, routes: { rewrite: { models: [{ provider: 'gemini', model: 'rewriter' }] } } } });
    gen.mockResolvedValueOnce({ output: { variants: ['Led A', ' ', 'Built B', 'Cut C', 'Shipped D'] }, totalUsage: usage } as never);
    const variants = await rewriteBullet('helped with stuff', { role: 'Engineer', company: 'Acme' });
    expect(variants).toEqual(['Led A', 'Built B', 'Cut C']);
    expect(getModel).toHaveBeenCalledWith('gemini', 'rewriter', 'secret', expect.any(String));
    expect(gen.mock.calls[0][0].prompt).toContain('exactly 3');
    expect(gen.mock.calls[0][0].prompt).toContain('[X]');
    expect(gen.mock.calls[0][0].prompt).toContain('Acme');
  });
});

describe('prompt overrides', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProvider('gemini');
  });

  it('sends the default system prompt when nothing is overridden', async () => {
    gen.mockResolvedValueOnce({ output: { variants: ['Led A'] }, totalUsage: usage } as never);
    await rewriteBullet('helped', { role: '', company: '' });
    expect(gen.mock.calls[0][0].instructions).toBe('You are an expert resume editor. Output only strict JSON.');
  });

  it('sends the user override as instructions', async () => {
    useStore.getState().updatePreferences({ prompts: { rewrite: 'X' } });
    gen.mockResolvedValueOnce({ output: { variants: ['Led A'] }, totalUsage: usage } as never);
    await rewriteBullet('helped', { role: '', company: '' });
    expect(gen.mock.calls[0][0].instructions).toBe('X');
  });
});
