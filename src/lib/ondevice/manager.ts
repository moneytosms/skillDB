import type { OnDeviceModel } from './models';
import { promptApiAvailability, type PromptApiStatus } from './capability';

export type DownloadState = 'not-downloaded' | 'downloading' | 'ready' | 'unavailable';

/** Contract of the download manager. Every download needs an explicit user opt-in in the UI before `download` is called. */
export type OnDeviceManager = {
  state(model: OnDeviceModel): Promise<DownloadState>;
  /** Resolves when the weights are cached. Rejects with an AbortError when cancelled. progress is 0..1. */
  download(model: OnDeviceModel, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void>;
  /** Removes cached weights. */
  remove(model: OnDeviceModel): Promise<void>;
  /** Bytes of cached on-device weights (Cache Storage), for the Settings cache size line. */
  cacheBytes(): Promise<number>;
};

/** Transformers.js stores model files in this Cache Storage cache (env.cacheKey). */
const CACHE_NAME = 'transformers-cache';

/** Model id -> latest progress (0..1) of a download started in this session. */
const downloads = new Map<string, number>();

const abortError = () => new DOMException('Download cancelled', 'AbortError');

const cacheStorage = (): CacheStorage | undefined => (typeof caches === 'undefined' ? undefined : caches);

async function openCache(): Promise<Cache | undefined> {
  const storage = cacheStorage();
  if (!storage) return undefined;
  try {
    return await storage.open(CACHE_NAME);
  } catch {
    return undefined;
  }
}

async function repoRequests(cache: Cache, repo: string): Promise<Request[]> {
  return (await cache.keys()).filter((req) => req.url.includes(repo));
}

const promptState = (status: PromptApiStatus): DownloadState => {
  switch (status) {
    case 'available':
      return 'ready';
    case 'downloadable':
      return 'not-downloaded';
    case 'downloading':
      return 'downloading';
    default:
      return 'unavailable';
  }
};

async function transformersState(model: OnDeviceModel): Promise<DownloadState> {
  if (downloads.has(model.id)) return 'downloading';
  const cache = await openCache();
  if (!cache) return 'unavailable';
  return (await repoRequests(cache, model.repo ?? '')).length > 0 ? 'ready' : 'not-downloaded';
}

async function transformersDownload(model: OnDeviceModel, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw abortError();
  const { transformersJS } = await import('@browser-ai/transformers-js');
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  if (signal?.aborted) {
    worker.terminate();
    throw abortError();
  }

  let onAbort: (() => void) | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => {
      worker.terminate();
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

  downloads.set(model.id, 0);
  try {
    const lm = transformersJS(model.repo ?? '', { device: 'webgpu', dtype: model.dtype ?? 'q1', worker });
    const session = lm.createSessionWithProgress((p) => {
      downloads.set(model.id, p);
      onProgress(p);
    });
    await Promise.race([session, cancelled]);
  } finally {
    downloads.delete(model.id);
    signal?.removeEventListener('abort', onAbort!);
    worker.terminate();
  }
}

async function promptDownload(onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw abortError();
  const { browserAI } = await import('@browser-ai/core');
  // Must run from the user's click: Chrome only starts a Prompt API download on a user gesture.
  const session = browserAI().createSessionWithProgress(onProgress);
  // Chrome keeps the download running if the page stops waiting, so this only stops the UI.
  let onAbort: (() => void) | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });
  });
  try {
    await Promise.race([session, cancelled]);
  } finally {
    signal?.removeEventListener('abort', onAbort!);
  }
}

export const manager: OnDeviceManager = {
  async state(model) {
    if (model.runtime === 'transformers') return transformersState(model);
    if (downloads.has(model.id)) return 'downloading';
    return promptState(await promptApiAvailability());
  },

  async download(model, onProgress, signal) {
    if (model.runtime === 'transformers') return transformersDownload(model, onProgress, signal);
    return promptDownload(onProgress, signal);
  },

  async remove(model) {
    if (model.runtime !== 'transformers') {
      throw new Error('Chrome manages this model. Remove it at chrome://on-device-internals');
    }
    const cache = await openCache();
    if (!cache) return;
    for (const req of await repoRequests(cache, model.repo ?? '')) await cache.delete(req);
  },

  async cacheBytes() {
    const cache = await openCache();
    if (!cache) return 0;
    let total = 0;
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      if (!res) continue;
      const length = Number(res.headers.get('content-length'));
      if (Number.isFinite(length) && length > 0) {
        total += length;
      } else {
        total += (await res.clone().blob()).size;
      }
    }
    return total;
  },
};
