import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, emptyApiKeys, type AppPreferences } from '../../store/useStore';
import type { CatalogModel } from './modelsDev';
import { cheapestStructured, isUsable, resolveRoute, runWithFallback } from './routing';
import { isTaskEnabled } from '../ondevice/models';

vi.mock('../ondevice/models', async (orig) => ({ ...(await orig<typeof import('../ondevice/models')>()), isTaskEnabled: vi.fn(() => false) }));

const catalog: CatalogModel[] = [
  { provider: 'openai', id: 'big', name: 'Big', structured: true, costIn: 5, costOut: 15 },
  { provider: 'groq', id: 'small', name: 'Small', structured: true, costIn: 0.1, costOut: 0.2 },
  { provider: 'groq', id: 'nojson', name: 'No JSON', costIn: 0, costOut: 0 },
  { provider: 'mistral', id: 'cheapest', name: 'Cheapest', structured: true, costIn: 0, costOut: 0 },
];
const keys = { ...emptyApiKeys(), openai: [{ id: 'o', name: 'O', key: 'k' }], groq: [{ id: 'g', name: 'G', key: 'k' }] };
const prefs: AppPreferences = { ...DEFAULT_PREFERENCES, aiProvider: 'openai', aiModel: 'big' };

describe('resolveRoute', () => {
  it('uses the default model when a task has no route', () => {
    expect(resolveRoute('chat', prefs, keys, catalog).models).toEqual([{ provider: 'openai', model: 'big' }]);
  });

  it('extract defaults to the cheapest structured model among keyed providers, then the default', () => {
    expect(resolveRoute('extract', prefs, keys, catalog).models).toEqual([
      { provider: 'groq', model: 'small' },
      { provider: 'openai', model: 'big' },
    ]);
  });

  it('a task route wins and keeps its settings', () => {
    const own = { models: [{ provider: 'groq' as const, model: 'small' }], temperature: 0.2 };
    expect(resolveRoute('extract', { ...prefs, routes: { extract: own } }, keys, catalog)).toEqual(own);
  });

  it('an emptied route falls back to the default but keeps temperature', () => {
    const r = resolveRoute('chat', { ...prefs, routes: { chat: { models: [], temperature: 1 } } }, keys, catalog);
    expect(r).toEqual({ models: [{ provider: 'openai', model: 'big' }], temperature: 1 });
  });

  it('drops an on-device model whose eval has not passed for the task', () => {
    const route = { models: [{ provider: 'ondevice' as const, model: 'bonsai-1.7b' }, { provider: 'openai' as const, model: 'big' }] };
    expect(resolveRoute('chat', { ...prefs, routes: { chat: route } }, keys, catalog).models).toEqual([{ provider: 'openai', model: 'big' }]);
  });

  it('keeps an on-device model whose eval passed for the task', () => {
    vi.mocked(isTaskEnabled).mockImplementation((id, task) => id === 'bonsai-1.7b' && task === 'chat');
    const route = { models: [{ provider: 'ondevice' as const, model: 'bonsai-1.7b' }] };
    expect(resolveRoute('chat', { ...prefs, routes: { chat: route } }, keys, catalog).models).toEqual(route.models);
    vi.mocked(isTaskEnabled).mockReturnValue(false);
  });

  it('an on-device default that is not enabled leaves the route empty', () => {
    const r = resolveRoute('rewrite', { ...prefs, aiProvider: 'ondevice', aiModel: 'bonsai-1.7b' }, keys, catalog);
    expect(r.models).toEqual([]);
  });
});

describe('cheapestStructured', () => {
  it('returns undefined when no keyed provider has a structured model', () => {
    expect(cheapestStructured(catalog, () => false)).toBeUndefined();
  });
});

describe('runWithFallback', () => {
  const route = { models: [{ provider: 'openai' as const, model: 'a' }, { provider: 'groq' as const, model: 'b' }] };

  it('moves to the next model when one fails', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    expect(await runWithFallback(route, run)).toBe('ok');
    expect(run.mock.calls.map((c) => c[0].model)).toEqual(['a', 'b']);
  });

  it('stops at once when the user aborts', async () => {
    const abort = Object.assign(new Error('stop'), { name: 'AbortError' });
    const run = vi.fn().mockRejectedValue(abort);
    await expect(runWithFallback(route, run)).rejects.toBe(abort);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('throws the last error when every model fails', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('one')).mockRejectedValueOnce(new Error('two'));
    await expect(runWithFallback(route, run)).rejects.toThrow('two');
  });
});

describe('isUsable', () => {
  it('counts vault-sealed keys so a locked vault prompts instead of showing no model', () => {
    const sealed = { ...emptyApiKeys(), groq: [{ id: 's', name: 'S', key: 'enc:v1:aaa:bbb' }] };
    expect(isUsable('groq', sealed, prefs)).toBe(true);
    expect(isUsable('openai', sealed, prefs)).toBe(false);
    expect(isUsable('ollama', sealed, prefs)).toBe(true);
  });
});
