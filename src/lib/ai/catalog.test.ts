import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { CATALOG_TTL_MS, mergeLive, useCatalog } from './catalog';
import fallback from './catalog-fallback.json';
import { slimModelsDev } from './modelsDev';

const api = {
  groq: {
    models: {
      old: { id: 'old', name: 'Old', status: 'deprecated', release_date: '2024-01-01' },
      tts: { id: 'tts', type: 'speech', release_date: '2026-01-01' },
      new: {
        id: 'new', name: 'New', structured_output: true, reasoning: true, release_date: '2026-06-01',
        modalities: { input: ['text', 'image'], output: ['text'] }, limit: { context: 128000 }, cost: { input: 0.1, output: 0.2 },
      },
    },
  },
};

beforeEach(async () => {
  await db.settings.clear();
  useCatalog.setState({ fetchedAt: '', models: fallback as never, live: {}, loading: false, error: undefined });
});
afterEach(() => vi.unstubAllGlobals());

describe('slimModelsDev', () => {
  it('keeps current text chat models with their flags', () => {
    expect(slimModelsDev(api)).toEqual([
      { provider: 'groq', id: 'new', name: 'New', reasoning: true, vision: true, structured: true, context: 128000, costIn: 0.1, costOut: 0.2, released: '2026-06-01' },
    ]);
  });
});

describe('mergeLive', () => {
  it('narrows to live ids and adds unknown live ids', () => {
    const models = [
      { provider: 'groq' as const, id: 'a', name: 'A' },
      { provider: 'groq' as const, id: 'b', name: 'B' },
      { provider: 'openai' as const, id: 'c', name: 'C' },
    ];
    expect(mergeLive(models, { groq: ['b', 'z'] }).map((m) => m.id)).toEqual(['b', 'c', 'z']);
  });
});

describe('useCatalog', () => {
  it('refreshes when stale, then serves the cache inside 24 h', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(api)));
    vi.stubGlobal('fetch', fetchMock);
    await useCatalog.getState().ensure();
    expect(useCatalog.getState().models.map((m) => m.id)).toEqual(['new']);
    // No keys and no local servers set up: models.dev is the only request.
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual(['https://models.dev/api.json']);
    await useCatalog.getState().ensure();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    useCatalog.setState({ fetchedAt: new Date(Date.now() - CATALOG_TTL_MS - 1000).toISOString() });
    await useCatalog.getState().ensure();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the offline fallback when models.dev is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await useCatalog.getState().refresh();
    expect(useCatalog.getState().models.length).toBe(fallback.length);
    expect(useCatalog.getState().error).toMatch(/saved list/);
    expect(useCatalog.getState().fetchedAt).toBe('');
  });
});
