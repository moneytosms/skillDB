import type { AppPreferences, ApiKeys, GeneratedResume, ProfileData } from '../store/useStore';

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
};

export function buildExport(state: ExportState, groups: ExportGroup[], now: Date = new Date()) {
  const data: Partial<ExportState> = {};
  if (groups.includes('profile')) data.profile = state.profile;
  if (groups.includes('resumes')) data.resumes = state.resumes;
  if (groups.includes('preferences')) data.preferences = state.preferences;
  if (groups.includes('apiKeys')) data.apiKeys = state.apiKeys;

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
  return result;
}
