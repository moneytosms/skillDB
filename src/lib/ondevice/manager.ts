import type { OnDeviceModel } from './models';

export type DownloadState = 'not-downloaded' | 'downloading' | 'ready' | 'unavailable';

/** Contract of the download manager. Implemented by unit e2. Every download needs an explicit user opt-in in the UI before `download` is called. */
export type OnDeviceManager = {
  state(model: OnDeviceModel): Promise<DownloadState>;
  /** Resolves when the weights are cached. Rejects with an AbortError when cancelled. progress is 0..1. */
  download(model: OnDeviceModel, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void>;
  /** Removes cached weights. */
  remove(model: OnDeviceModel): Promise<void>;
  /** Bytes of cached on-device weights (Cache Storage), for the Settings cache size line. */
  cacheBytes(): Promise<number>;
};

export const manager: OnDeviceManager = {
  state: async () => 'not-downloaded',
  download: async () => {
    throw new Error('not implemented');
  },
  remove: async () => {},
  cacheBytes: async () => 0,
};
