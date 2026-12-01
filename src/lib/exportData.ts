import type { AppPreferences, ApiKeys, GeneratedResume, ProfileData } from '../store/useStore';
import { decryptBlob, encryptBlob, VAULT_ITERATIONS, type EncryptedBlob } from './vault';
import { PROVIDER_IDS, PROVIDERS } from './ai/providers';

export type ExportGroup = 'profile' | 'resumes' | 'preferences' | 'apiKeys';

export const DEFAULT_GROUPS: ExportGroup[] = ['profile', 'resumes', 'preferences'];

export type ExportState = {
  profile: ProfileData;
  resumes: GeneratedResume[];
  preferences: AppPreferences;
  apiKeys: ApiKeys;
};

export type ImportPayload = {
  profile?: ProfileData;
  resumes?: GeneratedResume[];
  preferences?: AppPreferences;
  apiKeys?: ApiKeys;
  apiKeysEncrypted?: EncryptedBlob;
};

/** Encrypts keys with a passphrase for export, independent of the vault passphrase. */
export const encryptApiKeys = (apiKeys: ApiKeys, passphrase: string, iterations = VAULT_ITERATIONS) =>
  encryptBlob(passphrase, JSON.stringify(apiKeys), iterations);

/** Throws WrongPassphraseError on a wrong passphrase. */
export const decryptApiKeys = async (blob: EncryptedBlob, passphrase: string): Promise<ApiKeys> =>
  JSON.parse(await decryptBlob(blob, passphrase)) as ApiKeys;

export type MaskedKey = { provider: string; label: string; last4: string };

/** Provider name, label and last 4 characters only, for reviewing imported keys. */
export function maskApiKeys(apiKeys: Partial<ApiKeys>): MaskedKey[] {
  const masked: MaskedKey[] = [];
  for (const id of PROVIDER_IDS) {
    const value = apiKeys[id];
    const items =
      typeof value === 'string'
        ? value.split(',').map((key) => ({ name: 'Legacy Key', key: key.trim() }))
        : Array.isArray(value)
          ? value
          : [];
    for (const item of items) {
      if (item.key) masked.push({ provider: PROVIDERS[id].name, label: item.name, last4: item.key.slice(-4) });
    }
  }
  return masked;
}

/** With `apiKeysEncrypted` given, plaintext keys are never written, whatever the groups say. */
export function buildExport(state: ExportState, groups: ExportGroup[], now: Date = new Date(), apiKeysEncrypted?: EncryptedBlob) {
  const data: Partial<ExportState> & { apiKeysEncrypted?: EncryptedBlob } = {};
  if (groups.includes('profile')) data.profile = state.profile;
  if (groups.includes('resumes')) data.resumes = state.resumes;
  if (groups.includes('preferences')) data.preferences = state.preferences;
  if (apiKeysEncrypted) data.apiKeysEncrypted = apiKeysEncrypted;
  else if (groups.includes('apiKeys')) data.apiKeys = state.apiKeys;

  return {
    format: 'skilldb' as const,
    version: 2 as const,
    exportedAt: now.toISOString(),
    data,
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseImport(json: unknown): ImportPayload {
  if (!isObject(json)) throw new Error('Not a skillDB export');

  // v2 wraps the payload in `data`; v1 is the plain object.
  const source = json.format === 'skilldb' && isObject(json.data) ? json.data : json;

  if (!isObject(source.profile)) throw new Error('Not a skillDB export');

  const result: ImportPayload = { profile: source.profile as ProfileData };
  if (source.resumes !== undefined) result.resumes = source.resumes as GeneratedResume[];
  if (source.preferences !== undefined) result.preferences = source.preferences as AppPreferences;
  if (source.apiKeys !== undefined) result.apiKeys = source.apiKeys as ApiKeys;
  if (isObject(source.apiKeysEncrypted)) result.apiKeysEncrypted = source.apiKeysEncrypted as EncryptedBlob;
  return result;
}
