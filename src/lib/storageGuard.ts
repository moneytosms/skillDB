import { db } from './db';
import { useStore } from '../store/useStore';

// File System Access types are not in TypeScript 5.8's DOM lib.
type PermissionMode = { mode: 'read' | 'readwrite' };
type WritableFile = { write: (data: string) => Promise<void>; close: () => Promise<void> };
export type BackupFolder = {
  name: string;
  queryPermission: (opts: PermissionMode) => Promise<PermissionState>;
  getFileHandle: (name: string, opts: { create: boolean }) => Promise<{ createWritable: () => Promise<WritableFile> }>;
};
type WindowWithPicker = Window & {
  showDirectoryPicker?: (opts: PermissionMode) => Promise<BackupFolder>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTO_BACKUP_INTERVAL_MS = DAY_MS;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

export function isSafari(ua: string = navigator.userAgent): boolean {
  return /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(ua);
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function daysSince(iso: string | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return null;
  return Math.floor((now.getTime() - time) / DAY_MS);
}

export function shouldNag(lastExportAt: string | undefined, nagDays: number, now: Date = new Date()): boolean {
  if (nagDays <= 0) return false;
  const days = daysSince(lastExportAt, now);
  return days === null || days >= nagDays;
}

export function supportsFolderBackup(): boolean {
  return 'showDirectoryPicker' in window;
}

export async function chooseBackupFolder(): Promise<BackupFolder | null> {
  const picker = (window as WindowWithPicker).showDirectoryPicker;
  if (!picker) return null;
  try {
    const handle = await picker({ mode: 'readwrite' });
    await setSetting('backupDir', handle);
    return handle;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export async function runAutoBackup(): Promise<boolean> {
  try {
    const handle = await getSetting<BackupFolder | undefined>('backupDir', undefined);
    if (!handle) return false;
    if ((await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') return false;

    const { profile, resumes, preferences, apiKeys } = useStore.getState();
    const { buildExport, DEFAULT_GROUPS } = await import('./exportData');
    const payload = buildExport({ profile, resumes, preferences, apiKeys }, DEFAULT_GROUPS);
    const name = `skilldb-backup-${new Date().toISOString().split('T')[0]}.json`;

    const file = await handle.getFileHandle(name, { create: true });
    const writable = await file.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();

    await setSetting('lastAutoBackupAt', new Date().toISOString());
    return true;
  } catch (err) {
    console.error('Automatic folder backup failed', err);
    return false;
  }
}

export async function recordExport(): Promise<void> {
  await setSetting('lastExportAt', new Date().toISOString());
}

async function requestPersist(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // The browser may refuse or lack the API; persistence is best effort.
  }
}

export async function initStorageGuard(): Promise<void> {
  try {
    const unsubscribe = useStore.subscribe(() => {
      unsubscribe();
      void requestPersist();
    });

    const handle = await getSetting<BackupFolder | undefined>('backupDir', undefined);
    if (!handle) return;
    const lastAutoBackupAt = await getSetting<string | undefined>('lastAutoBackupAt', undefined);
    const last = lastAutoBackupAt ? new Date(lastAutoBackupAt).getTime() : 0;
    if (Date.now() - last > AUTO_BACKUP_INTERVAL_MS) await runAutoBackup();
  } catch (err) {
    console.error('Storage guard failed to start', err);
  }
}
