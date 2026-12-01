import { db, apiKeysToRows, getSetting, PROFILE_ID } from './db';
import type { ApiKeys, AppPreferences, GeneratedResume, ProfileBackup, ProfileData } from '../store/useStore';

export const LEGACY_STORAGE_KEY = 'skilldb-storage';
export const LEGACY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

type LegacyStorage = Pick<Storage, 'getItem' | 'removeItem'>;

type V1State = {
  profile?: ProfileData;
  apiKeys?: Partial<ApiKeys>;
  resumes?: GeneratedResume[];
  preferences?: AppPreferences;
  backups?: ProfileBackup[];
};

export type MigrationResult = 'migrated' | 'skipped' | 'none';

export const migrateV1 = async (
  storage: LegacyStorage = localStorage,
  now: Date = new Date(),
): Promise<MigrationResult> => {
  if (await getSetting<string>('migratedV1At')) return 'skipped';

  const raw = storage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return 'none';

  let state: V1State;
  try {
    state = (JSON.parse(raw)?.state ?? {}) as V1State;
  } catch {
    return 'none';
  }

  await db.transaction('rw', [db.profile, db.resumes, db.keys, db.settings, db.backups], async () => {
    if (state.profile) await db.profile.put({ id: PROFILE_ID, data: state.profile });
    await db.keys.bulkPut(apiKeysToRows(state.apiKeys));
    if (state.resumes?.length) await db.resumes.bulkPut(state.resumes);
    if (state.backups?.length) await db.backups.bulkPut(state.backups);
    if (state.preferences) await db.settings.put({ key: 'preferences', value: state.preferences });
    await db.settings.put({ key: 'migratedV1At', value: now.toISOString() });
    await db.settings.put({
      key: 'legacyKeyRemoveAfter',
      value: new Date(now.getTime() + LEGACY_RETENTION_MS).toISOString(),
    });
  });

  return 'migrated';
};

export const cleanupLegacy = async (
  storage: LegacyStorage = localStorage,
  now: Date = new Date(),
): Promise<boolean> => {
  const removeAfter = await getSetting<string>('legacyKeyRemoveAfter');
  if (!removeAfter || now.getTime() <= new Date(removeAfter).getTime()) return false;
  storage.removeItem(LEGACY_STORAGE_KEY);
  return true;
};
