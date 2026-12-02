import Dexie, { type Table } from 'dexie';
import { v4 as uuidv4 } from 'uuid';
import { PROVIDER_IDS, type ProviderId } from './ai/providerIds';
import type {
  ApiKeyItem,
  ApiKeyList,
  ApiKeys,
  AppPreferences,
  GeneratedResume,
  ProfileBackup,
  ProfileData,
} from '../store/useStore';
import { isEncrypted, sealKey, type VaultMeta } from './vault';
import type { Job, JobEvent } from './jobs/types';
import type { CoverLetter } from './coverLetter/types';
import type { Thread } from './chat/threads';

export { PROVIDER_IDS, type ProviderId };

export type ApiKey = {
  id: string;
  providerId: string;
  name: string;
  key: string;
  enabled: boolean;
  priority: number;
};

export type ProfileRow = { id: 'me'; data: ProfileData };

export type SettingRow = { key: string; value: unknown };

export const PROFILE_ID = 'me';
export const MAX_BACKUPS = 10;

export class SkillDB extends Dexie {
  profile!: Table<ProfileRow, string>;
  resumes!: Table<GeneratedResume, string>;
  keys!: Table<ApiKey, string>;
  settings!: Table<SettingRow, string>;
  backups!: Table<ProfileBackup, string>;
  files!: Table<{ id: string; pdf: Uint8Array; createdAt: string }, string>;
  threads!: Table<Thread, string>;
  jobs!: Table<Job, string>;
  jobEvents!: Table<JobEvent, string>;
  coverLetters!: Table<CoverLetter, string>;

  constructor() {
    super('skilldb');
    this.version(1).stores({
      profile: 'id',
      resumes: 'id, createdAt',
      keys: 'id, providerId',
      settings: 'key',
      backups: 'id, timestamp',
    });
    this.version(2).stores({
      files: 'id',
    });
    this.version(3).stores({
      threads: 'id, updatedAt',
    });
    this.version(4).stores({
      resumes: 'id, createdAt, jobId',
      jobs: 'id, stage, updatedAt, company',
      jobEvents: 'id, jobId, at',
    });
    this.version(5).stores({
      coverLetters: 'id, jobId, updatedAt',
    });
  }
}

export const db = new SkillDB();

export const toKeyItems = (val: ApiKeyList | undefined): ApiKeyItem[] => {
  if (typeof val === 'string') {
    return val
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0)
      .map((k) => ({ id: uuidv4(), name: 'Legacy Key', key: k }));
  }
  if (Array.isArray(val)) return val;
  return [];
};

export const apiKeysToRows = (apiKeys: Partial<ApiKeys> | undefined): ApiKey[] => {
  const rows: ApiKey[] = [];
  for (const providerId of PROVIDER_IDS) {
    toKeyItems(apiKeys?.[providerId]).forEach((item, index) => {
      rows.push({ id: item.id, providerId, name: item.name, key: item.key, enabled: item.enabled !== false, priority: index });
    });
  }
  return rows;
};

export const rowsToApiKeys = (rows: ApiKey[]): ApiKeys => {
  const result = Object.fromEntries(PROVIDER_IDS.map((id) => [id, []])) as unknown as ApiKeys;
  const sorted = [...rows].sort((a, b) => a.priority - b.priority);
  for (const row of sorted) {
    const list = result[row.providerId as ProviderId];
    if (Array.isArray(list)) list.push({ id: row.id, name: row.name, key: row.key, ...(row.enabled === false && { enabled: false }) });
  }
  return result;
};

export const sortBackups = (backups: ProfileBackup[]): ProfileBackup[] =>
  [...backups].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

export const sortResumes = (resumes: GeneratedResume[]): GeneratedResume[] =>
  [...resumes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export type LoadedData = {
  profile?: ProfileData;
  apiKeys: ApiKeys;
  resumes: GeneratedResume[];
  preferences?: AppPreferences;
  backups: ProfileBackup[];
  vaultMeta?: VaultMeta;
};

export const loadAll = async (): Promise<LoadedData> =>
  db.transaction('r', [db.profile, db.resumes, db.keys, db.settings, db.backups], async () => {
    const [profileRow, resumes, keys, prefsRow, backups, vaultRow] = await Promise.all([
      db.profile.get(PROFILE_ID),
      db.resumes.toArray(),
      db.keys.toArray(),
      db.settings.get('preferences'),
      db.backups.toArray(),
      db.settings.get('vault'),
    ]);
    return {
      profile: profileRow?.data,
      apiKeys: rowsToApiKeys(keys),
      resumes: sortResumes(resumes),
      preferences: prefsRow?.value as AppPreferences | undefined,
      backups: sortBackups(backups),
      vaultMeta: vaultRow?.value as VaultMeta | undefined,
    };
  });

export const saveProfile = (profile: ProfileData) =>
  db.profile.put({ id: PROFILE_ID, data: profile });

export const savePreferences = (preferences: AppPreferences) =>
  db.settings.put({ key: 'preferences', value: preferences });

/**
 * With the vault on, every key is sealed before it reaches Dexie; plaintext is never written.
 * Already sealed keys (vault locked) pass through unchanged.
 */
export const saveApiKeys = async (apiKeys: ApiKeys, vault?: { key: CryptoKey | null }) => {
  let rows = apiKeysToRows(apiKeys);
  if (vault) {
    const { key } = vault;
    rows = await Promise.all(
      rows.map(async (row) => {
        if (isEncrypted(row.key)) return row;
        if (!key) throw new Error('Vault is locked: refusing to write plaintext API keys');
        return { ...row, key: await sealKey(key, row.key) };
      }),
    );
  }
  await db.transaction('rw', db.keys, async () => {
    await db.keys.clear();
    await db.keys.bulkPut(rows);
  });
};

export const saveVaultMeta = (meta: VaultMeta | null) =>
  meta ? db.settings.put({ key: 'vault', value: meta }) : db.settings.delete('vault');

export const saveResumes = (resumes: GeneratedResume[]) =>
  db.transaction('rw', db.resumes, async () => {
    await db.resumes.clear();
    await db.resumes.bulkPut(resumes);
  });

/** Exact PDF bytes a user downloaded, keyed by resume id. saveResumes never touches this table. */
export const savePdf = (id: string, pdf: Uint8Array) =>
  db.files.put({ id, pdf, createdAt: new Date().toISOString() });

export const getPdf = async (id: string): Promise<Uint8Array | undefined> => (await db.files.get(id))?.pdf;

export const deletePdf = (id: string) => db.files.delete(id);

export const saveBackups = (backups: ProfileBackup[]) =>
  db.transaction('rw', db.backups, async () => {
    await db.backups.clear();
    await db.backups.bulkPut(sortBackups(backups).slice(0, MAX_BACKUPS));
  });

export const getSetting = async <T>(key: string): Promise<T | undefined> =>
  (await db.settings.get(key))?.value as T | undefined;
