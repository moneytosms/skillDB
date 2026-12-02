import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { classifyError } from './errors';
import { executeWithRotation } from './rotation';
import { detectProvider, getModel, probeEndpoint, PROVIDER_IDS, testKey } from './providers';

afterEach(() => vi.unstubAllGlobals());

describe('custom endpoints', () => {
  it('turns a blocked fetch into cors_blocked, through the AI SDK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await generateText({ model: getModel('custom', 'm', '', 'https://llm.example.com/v1'), prompt: 'hi', maxRetries: 0 }).catch((e) => e);
    expect(classifyError(err)).toBe('cors_blocked');
  });

  it('probeEndpoint lists model ids and sends the key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'a' }, { id: 'b' }] })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await probeEndpoint('http://localhost:11434/v1/', 'k')).toEqual(['a', 'b']);
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/v1/models');
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer k' });
  });

  it('probeEndpoint reports 401 as auth', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 401 })));
    expect(classifyError(await probeEndpoint('https://x.example/v1').catch((e) => e))).toBe('auth');
  });
});

describe('registry', () => {
  it('builds a model for every provider', () => {
    for (const id of PROVIDER_IDS) expect(getModel(id, 'm', 'k', 'https://x.example/v1')).toBeTruthy();
  });

  it('builds on-device models lazily, with no key or endpoint', () => {
    expect(getModel('ondevice', 'bonsai-1.7b', '', '')).toMatchObject({ specificationVersion: 'v4', provider: 'ondevice', modelId: 'bonsai-1.7b' });
  });

  it('runs keyless providers once with an empty key', async () => {
    const op = vi.fn().mockResolvedValue('ok');
    expect(await executeWithRotation('ollama', '', op, { keyOptional: true })).toBe('ok');
    expect(op).toHaveBeenCalledWith('', '');
    await expect(executeWithRotation('openai', '', op)).rejects.toThrow(/No OPENAI API key/);
  });
});

describe('detectProvider', () => {
  it.each([
    ['sk-ant-api03-x', 'anthropic'],
    ['sk-or-v1-x', 'openrouter'],
    ['gsk_x', 'groq'],
    ['AIzaSyX', 'gemini'],
    ['nvapi-x', 'nvidia'],
    ['xai-x', 'xai'],
    ['  sk-ant-x  ', 'anthropic'],
    ['sk-proj-x', null],
    ['sk-abc', null],
    ['random', null],
  ])('%s -> %s', (input, expected) => {
    expect(detectProvider(input)).toBe(expected);
  });
});

describe('testKey', () => {
  it('uses provider auth headers and reads Gemini model lists', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [{ name: 'models/x' }] })));
    vi.stubGlobal('fetch', fetchMock);
    expect((await testKey('gemini', 'AIzaK')).count).toBe(1);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ 'x-goog-api-key': 'AIzaK' });
  });

  it('classifies Gemini 400 bad key as auth', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":{"message":"API key not valid"}}', { status: 400 })));
    expect(classifyError(await testKey('gemini', 'bad').catch((e) => e))).toBe('auth');
  });
});
