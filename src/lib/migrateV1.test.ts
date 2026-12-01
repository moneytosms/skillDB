import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../test/fixtures/v1-export.json';
import { db, getSetting, loadAll } from './db';
import { cleanupLegacy, LEGACY_RETENTION_MS, LEGACY_STORAGE_KEY, migrateV1 } from './migrateV1';

const v1 = fixture.state;

const makeStorage = (value: string | null = JSON.stringify(fixture)) => {
  const data = new Map<string, string>();
  if (value !== null) data.set(LEGACY_STORAGE_KEY, value);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => void data.delete(k),
    has: (k: string) => data.has(k),
  };
};

const snapshot = async () => ({
  profile: await db.profile.toArray(),
  resumes: await db.resumes.toArray(),
  keys: await db.keys.toArray(),
  settings: await db.settings.toArray(),
  backups: await db.backups.toArray(),
});

const now = new Date('2026-07-01T12:00:00.000Z');

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('migrateV1', () => {
  it('migrates a real v1 export losslessly', async () => {
    const storage = makeStorage();
    expect(await migrateV1(storage, now)).toBe('migrated');

    const data = await loadAll();
    expect(data.profile).toEqual(v1.profile);
    expect(data.resumes).toEqual(v1.resumes);
    expect(data.preferences).toEqual(v1.preferences);
    expect(data.backups).toEqual(v1.backups);

    // comma string keys become ApiKeyItem[] in original order
    expect((data.apiKeys.gemini as { key: string }[]).map((k) => k.key)).toEqual(['k1', 'k2']);
    // array keys keep id/name/key
    expect(data.apiKeys.openai).toEqual(v1.apiKeys.openai);
    expect(data.apiKeys.groq).toEqual(v1.apiKeys.groq);
    expect(data.apiKeys.anthropic).toEqual([]);

    const rows = await db.keys.toArray();
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.enabled)).toBe(true);
    expect(rows.find((r) => r.id === 'oa-2')).toMatchObject({ providerId: 'openai', priority: 1 });

    expect(await getSetting('migratedV1At')).toBe(now.toISOString());
    expect(await getSetting('legacyKeyRemoveAfter')).toBe(
      new Date(now.getTime() + LEGACY_RETENTION_MS).toISOString(),
    );
    // old key is kept for now
    expect(storage.has(LEGACY_STORAGE_KEY)).toBe(true);
  });

  it('is idempotent: second run skips and changes nothing', async () => {
    const storage = makeStorage();
    await migrateV1(storage, now);
    const before = await snapshot();

    expect(await migrateV1(storage, new Date(now.getTime() + 1000))).toBe('skipped');
    expect(await snapshot()).toEqual(before);
  });

  it("returns 'none' when there is no v1 data", async () => {
    expect(await migrateV1(makeStorage(null), now)).toBe('none');
    expect(await getSetting('migratedV1At')).toBeUndefined();
  });
});

describe('cleanupLegacy', () => {
  it('keeps the old key until 30 days have passed', async () => {
    const storage = makeStorage();
    await migrateV1(storage, now);

    const boundary = new Date(now.getTime() + LEGACY_RETENTION_MS);
    expect(await cleanupLegacy(storage, boundary)).toBe(false);
    expect(storage.has(LEGACY_STORAGE_KEY)).toBe(true);

    expect(await cleanupLegacy(storage, new Date(boundary.getTime() + 1))).toBe(true);
    expect(storage.has(LEGACY_STORAGE_KEY)).toBe(false);
  });

  it('does nothing when no migration happened', async () => {
    const storage = makeStorage();
    expect(await cleanupLegacy(storage, new Date('2030-01-01'))).toBe(false);
    expect(storage.has(LEGACY_STORAGE_KEY)).toBe(true);
  });
});
