import { describe, it, expect } from 'vitest';
import { buildExport, decryptApiKeys, encryptApiKeys, maskApiKeys, detectImport, detectImportText, DEFAULT_GROUPS, type ExportState } from './exportData';
import { WrongPassphraseError } from './vault';
import { DEFAULT_PREFERENCES, emptyApiKeys } from '../store/useStore';

const SECRET = 'sk-test-SECRET-123';

const state: ExportState = {
  profile: {
    personalInfo: {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '',
      location: '',
      website: '',
      linkedin: '',
      github: '',
      leetcode: '',
      codeforces: '',
      summary: '',
    },
    experience: [],
    projects: [],
    education: [],
    skills: [],
    miscellaneous: [],
  },
  resumes: [{ id: 'r1', jobDescription: 'JD', content: '{}', createdAt: '2026-01-01T00:00:00.000Z' }],
  preferences: { ...DEFAULT_PREFERENCES, theme: 'dark' },
  apiKeys: { ...emptyApiKeys(), gemini: [{ id: 'k1', name: 'Key 1', key: SECRET }] },
};

describe('buildExport', () => {
  it('omits apiKeys by default', () => {
    const out = buildExport(state, DEFAULT_GROUPS, new Date('2026-02-03T04:05:06.000Z'));
    const text = JSON.stringify(out);
    expect(text).not.toContain('apiKeys');
    expect(text).not.toContain(SECRET);
    expect(out.data).not.toHaveProperty('apiKeys');
  });

  it('includes apiKeys only when that group is selected', () => {
    const out = buildExport(state, [...DEFAULT_GROUPS, 'apiKeys']);
    expect(out.data).toHaveProperty('apiKeys');
    expect(JSON.stringify(out)).toContain(SECRET);
  });

  it('sets format, version and exportedAt', () => {
    const now = new Date('2026-02-03T04:05:06.000Z');
    const out = buildExport(state, DEFAULT_GROUPS, now);
    expect(out.format).toBe('skilldb');
    expect(out.version).toBe(2);
    expect(out.exportedAt).toBe('2026-02-03T04:05:06.000Z');
  });

  it('only includes the selected groups', () => {
    const out = buildExport(state, ['resumes']);
    expect(Object.keys(out.data)).toEqual(['resumes']);
  });
});

const payloadOf = (json: unknown) => {
  const result = detectImport(json);
  if (result.kind === 'invalid') throw new Error(result.error);
  return result.payload;
};

describe('detectImport', () => {
  it('accepts a v2 export', () => {
    const v2 = buildExport(state, DEFAULT_GROUPS);
    const result = detectImport(JSON.parse(JSON.stringify(v2)));
    expect(result.kind).toBe('skilldb');
    const parsed = payloadOf(JSON.parse(JSON.stringify(v2)));
    expect(parsed.profile).toEqual(state.profile);
    expect(parsed.resumes).toEqual(state.resumes);
    expect(parsed.preferences).toEqual(state.preferences);
    expect(parsed.apiKeys).toBeUndefined();
  });

  it('accepts the v1 shape and normalizes the profile', () => {
    const oldProfile = { ...state.profile, experience: [{ id: 'e1', company: 'X', role: 'Dev', description: '- a\n- b' }] };
    const v1 = { profile: oldProfile, apiKeys: state.apiKeys, resumes: state.resumes, preferences: state.preferences, extra: 1 };
    const parsed = payloadOf(v1);
    expect(parsed.profile?.experience[0].bullets.map((b) => b.text)).toEqual(['a', 'b']);
    expect(parsed.profile?.experience[0]).not.toHaveProperty('description');
    expect(parsed.apiKeys).toEqual(state.apiKeys);
    expect(parsed.resumes).toEqual(state.resumes);
  });

  it('accepts JSON Resume', () => {
    const result = detectImport({ basics: { name: 'Ada' }, work: [{ name: 'X', position: 'Dev', highlights: ['Shipped'] }] });
    expect(result.kind).toBe('json-resume');
    const parsed = payloadOf({ basics: { name: 'Ada' }, work: [{ name: 'X', position: 'Dev', highlights: ['Shipped'] }] });
    expect(parsed.profile?.personalInfo.name).toBe('Ada');
    expect(parsed.profile?.experience[0]).toMatchObject({ company: 'X', role: 'Dev' });
  });

  it('rejects garbage with a specific error', () => {
    const NOT = 'This JSON is not a skillDB export or JSON Resume';
    expect(detectImport(null)).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport('hello')).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport([1, 2, 3])).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport({ foo: 'bar' })).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport({ format: 'skilldb', version: 2, data: {} })).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport({ profile: 'not-an-object' })).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport({ profile: { experience: 'nope' } })).toEqual({ kind: 'invalid', error: NOT });
    expect(detectImport({ format: 'skilldb', version: 3, data: { profile: {} } })).toEqual({ kind: 'invalid', error: 'Unsupported skillDB export version 3' });
    expect(detectImportText('{not json')).toEqual({ kind: 'invalid', error: 'This file is not JSON' });
  });
});

describe('encrypted API key export', () => {
  const ITER = 1000;

  it('round-trips keys through an encrypted export without plaintext', async () => {
    const blob = await encryptApiKeys(state.apiKeys, 'export pass', ITER);
    const file = buildExport(state, [...DEFAULT_GROUPS, 'apiKeys'], new Date('2026-02-01T00:00:00.000Z'), blob);
    const text = JSON.stringify(file);
    expect(text).not.toContain(SECRET);
    expect(file.data.apiKeys).toBeUndefined();

    const parsed = payloadOf(JSON.parse(text));
    expect(parsed.apiKeys).toBeUndefined();
    expect(parsed.apiKeysEncrypted).toBeDefined();
    const keys = await decryptApiKeys(parsed.apiKeysEncrypted!, 'export pass');
    expect(keys).toEqual(state.apiKeys);
  });

  it('fails cleanly with a wrong passphrase', async () => {
    const blob = await encryptApiKeys(state.apiKeys, 'export pass', ITER);
    await expect(decryptApiKeys(blob, 'wrong pass')).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('masks keys to provider, label and last 4 characters', () => {
    const masked = maskApiKeys(state.apiKeys);
    expect(masked).toEqual([{ provider: 'Google Gemini', label: 'Key 1', last4: '-123' }]);
    expect(JSON.stringify(masked)).not.toContain(SECRET);
  });
});
