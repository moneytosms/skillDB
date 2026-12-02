import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { manager } from './manager';
import { onDeviceModel } from './models';

const transformersJS = vi.fn();
const browserAI = vi.fn();

vi.mock('@browser-ai/transformers-js', () => ({
  transformersJS: (...args: unknown[]) => transformersJS(...args),
}));
vi.mock('@browser-ai/core', () => ({
  browserAI: (...args: unknown[]) => browserAI(...args),
}));

const bonsai = onDeviceModel('bonsai-1.7b')!;
const nano = onDeviceModel('gemini-nano')!;
const BONSAI_URL = 'https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/main/onnx/model_q1.onnx';
const OTHER_URL = 'https://huggingface.co/someone/else/resolve/main/model.onnx';

class FakeCache {
  entries = new Map<string, number>();
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
  async match(req: { url: string }) {
    const size = this.entries.get(req.url);
    if (size === undefined) return undefined;
    return { headers: { get: (name: string) => (name === 'content-length' ? String(size) : null) } };
  }
  async delete(req: { url: string }) {
    return this.entries.delete(req.url);
  }
}

class FakeCacheStorage {
  caches = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.caches.has(name)) this.caches.set(name, new FakeCache());
    return this.caches.get(name)!;
  }
}

class FakeWorker {
  static instances: FakeWorker[] = [];
  terminate = vi.fn();
  constructor() {
    FakeWorker.instances.push(this);
  }
}

let storage: FakeCacheStorage;

beforeEach(() => {
  storage = new FakeCacheStorage();
  vi.stubGlobal('caches', storage);
  vi.stubGlobal('Worker', FakeWorker);
  FakeWorker.instances = [];
  transformersJS.mockReset();
  browserAI.mockReset();
  delete (globalThis as { LanguageModel?: unknown }).LanguageModel;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('manager (transformers runtime)', () => {
  it('is not downloaded while the cache is empty', async () => {
    expect(await manager.state(bonsai)).toBe('not-downloaded');
  });

  it('is ready once a file for the repo is cached', async () => {
    (await storage.open('transformers-cache')).entries.set(BONSAI_URL, 10);
    expect(await manager.state(bonsai)).toBe('ready');
  });

  it('ignores cached files from other repos', async () => {
    (await storage.open('transformers-cache')).entries.set(OTHER_URL, 10);
    expect(await manager.state(bonsai)).toBe('not-downloaded');
  });

  it('is unavailable when Cache Storage is missing', async () => {
    vi.stubGlobal('caches', undefined);
    expect(await manager.state(bonsai)).toBe('unavailable');
    expect(await manager.cacheBytes()).toBe(0);
  });

  it('reports progress and resolves, terminating the worker afterwards', async () => {
    const createSessionWithProgress = vi.fn(async (cb: (p: number) => void) => {
      cb(0.5);
      cb(1);
      return {};
    });
    transformersJS.mockReturnValue({ createSessionWithProgress });
    const onProgress = vi.fn();

    await manager.download(bonsai, onProgress);

    expect(transformersJS).toHaveBeenCalledWith(bonsai.repo, expect.objectContaining({ device: 'webgpu', dtype: 'q1' }));
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([0.5, 1]);
    expect(FakeWorker.instances).toHaveLength(1);
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalled();
  });

  it('rejects with AbortError and terminates the worker on cancel', async () => {
    transformersJS.mockReturnValue({ createSessionWithProgress: () => new Promise(() => {}) });
    const controller = new AbortController();
    const done = manager.download(bonsai, () => {}, controller.signal);
    await vi.waitFor(() => expect(FakeWorker.instances).toHaveLength(1));
    controller.abort();

    const err = await done.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DOMException);
    expect((err as DOMException).name).toBe('AbortError');
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalled();
  });

  it('reports downloading while a download is in flight', async () => {
    let finish!: () => void;
    transformersJS.mockReturnValue({
      createSessionWithProgress: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    });
    const done = manager.download(bonsai, () => {});
    await vi.waitFor(() => expect(FakeWorker.instances).toHaveLength(1));
    expect(await manager.state(bonsai)).toBe('downloading');
    finish();
    await done;
    expect(await manager.state(bonsai)).toBe('not-downloaded');
  });

  it('removes only this repo from the cache', async () => {
    const cache = await storage.open('transformers-cache');
    cache.entries.set(BONSAI_URL, 10);
    cache.entries.set(OTHER_URL, 10);
    await manager.remove(bonsai);
    expect([...cache.entries.keys()]).toEqual([OTHER_URL]);
  });

  it('sums content-length of every cached entry', async () => {
    const cache = await storage.open('transformers-cache');
    cache.entries.set(BONSAI_URL, 1000);
    cache.entries.set(OTHER_URL, 234);
    expect(await manager.cacheBytes()).toBe(1234);
  });
});

describe('manager (prompt-api runtime)', () => {
  it('maps Chrome availability to download states', async () => {
    const cases: [string, string][] = [
      ['available', 'ready'],
      ['downloadable', 'not-downloaded'],
      ['downloading', 'downloading'],
      ['unavailable', 'unavailable'],
    ];
    for (const [status, expected] of cases) {
      vi.stubGlobal('LanguageModel', { availability: async () => status });
      expect(await manager.state(nano)).toBe(expected);
    }
  });

  it('is unavailable when the Prompt API is missing', async () => {
    expect(await manager.state(nano)).toBe('unavailable');
  });

  it('starts the Chrome download through browserAI and reports progress', async () => {
    const createSessionWithProgress = vi.fn(async (cb: (p: number) => void) => {
      cb(0.25);
      return {};
    });
    browserAI.mockReturnValue({ createSessionWithProgress });
    const onProgress = vi.fn();

    await manager.download(nano, onProgress);

    expect(createSessionWithProgress).toHaveBeenCalledWith(onProgress);
    expect(onProgress).toHaveBeenCalledWith(0.25);
  });

  it('refuses to remove a Chrome-managed model', async () => {
    await expect(manager.remove(nano)).rejects.toThrow('Chrome manages this model. Remove it at chrome://on-device-internals');
  });
});
