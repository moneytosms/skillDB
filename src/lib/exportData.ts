import type { AppPreferences, ApiKeys, GeneratedResume, ProfileData } from '../store/useStore';
import { decryptBlob, encryptBlob, VAULT_ITERATIONS, type EncryptedBlob } from './vault';
import { PROVIDER_IDS, PROVIDER_NAMES } from './ai/providerIds';
import { z } from 'zod';
import { normalizeProfile } from './profile';
import { fromJsonResume, isJsonResume } from './jsonResume';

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
      if (item.key) masked.push({ provider: PROVIDER_NAMES[id], label: item.name, last4: item.key.slice(-4) });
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

const looseList = z.array(z.unknown()).optional();

const profileSchema = z.looseObject({
  personalInfo: z.looseObject({}).optional(),
  experience: looseList,
  projects: looseList,
  education: looseList,
  skills: looseList,
  miscellaneous: looseList,
});

const dataSchema = z.looseObject({
  profile: profileSchema,
  resumes: z.array(z.looseObject({ id: z.string() })).optional(),
  preferences: z.looseObject({}).optional(),
  apiKeys: z.looseObject({}).optional(),
  apiKeysEncrypted: z.looseObject({}).optional(),
});

export type DetectedImport =
  | { kind: 'skilldb'; payload: ImportPayload }
  | { kind: 'json-resume'; payload: ImportPayload }
  | { kind: 'invalid'; error: string };

const NOT_RECOGNISED = 'This JSON is not a skillDB export or JSON Resume';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** skillDB v2 (`format: 'skilldb'`), v1 (plain object with `profile`) or JSON Resume. The profile is always normalized. */
export function detectImport(json: unknown): DetectedImport {
  if (!isObject(json)) return { kind: 'invalid', error: NOT_RECOGNISED };

  if (json.format === 'skilldb') {
    if (json.version !== 2) return { kind: 'invalid', error: `Unsupported skillDB export version ${String(json.version)}` };
    return fromData(json.data);
  }
  if ('profile' in json) return fromData(json);
  if (isJsonResume(json)) return { kind: 'json-resume', payload: { profile: fromJsonResume(json) } };
  return { kind: 'invalid', error: NOT_RECOGNISED };
}

function fromData(data: unknown): DetectedImport {
  const parsed = dataSchema.safeParse(data);
  if (!parsed.success) return { kind: 'invalid', error: NOT_RECOGNISED };
  const source = parsed.data;
  const payload: ImportPayload = { profile: normalizeProfile(source.profile) };
  if (source.resumes !== undefined) payload.resumes = source.resumes as GeneratedResume[];
  if (source.preferences !== undefined) payload.preferences = source.preferences as AppPreferences;
  if (source.apiKeys !== undefined) payload.apiKeys = source.apiKeys as ApiKeys;
  if (source.apiKeysEncrypted !== undefined) payload.apiKeysEncrypted = source.apiKeysEncrypted as EncryptedBlob;
  return { kind: 'skilldb', payload };
}

/** Same as detectImport, for the raw text of a file. */
export function detectImportText(text: string): DetectedImport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { kind: 'invalid', error: 'This file is not JSON' };
  }
  return detectImport(json);
}
