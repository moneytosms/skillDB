import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { useStore, whenPersisted } from '../store/useStore';
import { apiKeysToRows, db, getPdf, loadAll, MAX_BACKUPS, rowsToApiKeys, saveResumes, savePdf } from './db';
import { setSessionKey, WrongPassphraseError } from './vault';
import { parseKeys } from './ai/rotation';

const initial = useStore.getState();

beforeEach(async () => {
  await whenPersisted();
  useStore.setState(initial, true);
  await whenPersisted();
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('api key mapping', () => {
  it('round-trips structured keys with priority order', () => {
    const keys = {
      gemini: [
        { id: 'a', name: 'A', key: 'ka' },
        { id: 'b', name: 'B', key: 'kb' },
      ],
      groq: [{ id: 'c', name: 'C', key: 'kc' }],
    };
    const rows = apiKeysToRows(keys);
    expect(rows.map((r) => [r.providerId, r.priority])).toEqual([
      ['gemini', 0],
      ['gemini', 1],
      ['groq', 0],
    ]);
    expect(rowsToApiKeys([...rows].reverse())).toMatchObject({ ...keys, openai: [], ollama: [] });
  });
});

describe('store write-through', () => {
  it('persists mutations to Dexie and hydrates them back', async () => {
    const s = useStore.getState();
    s.updatePersonalInfo({ name: 'Ada' });
    s.addSkill({ category: 'Languages', items: ['Go'] });
    s.saveResume({ jobDescription: 'JD', content: '{}' });
    s.updatePreferences({ theme: 'dark' });
    s.updateApiKeys({ openai: [{ id: 'k', name: 'K', key: 'sk-1' }] });
    await whenPersisted();

    const data = await loadAll();
    expect(data.profile?.personalInfo.name).toBe('Ada');
    expect(data.profile?.skills[0].items).toEqual(['Go']);
    expect(data.resumes).toHaveLength(1);
    expect(data.preferences?.theme).toBe('dark');
    expect(data.apiKeys.openai).toEqual([{ id: 'k', name: 'K', key: 'sk-1' }]);

  });

  it('hydrates state from Dexie without writing back', async () => {
    const profile = { ...initial.profile, personalInfo: { ...initial.profile.personalInfo, name: 'Grace' } };
    await db.profile.put({ id: 'me', data: profile });
    await db.resumes.put({ id: 'r1', jobDescription: 'JD', content: '{}', createdAt: '2026-01-01T00:00:00.000Z' });

    await useStore.getState().hydrate();
    await whenPersisted();
    expect(useStore.getState().profile).toEqual(profile);
    expect(useStore.getState().resumes).toHaveLength(1);
    expect(await db.keys.count()).toBe(0);
  });

  it('keeps the last 10 backups in Dexie', async () => {
    for (let i = 0; i < 12; i++) {
      useStore.getState().updatePersonalInfo({ name: `v${i}` });
      useStore.getState().createBackup();
    }
    await whenPersisted();

    expect(useStore.getState().backups).toHaveLength(MAX_BACKUPS);
    expect(await db.backups.count()).toBe(MAX_BACKUPS);
    const names = (await loadAll()).backups.map((b) => b.profile.personalInfo.name);
    expect(names).toContain('v11');
    expect(names).not.toContain('v0');
    expect(names).not.toContain('v1');
  });

  it('restores and deletes backups', async () => {
    useStore.getState().updatePersonalInfo({ name: 'before' });
    useStore.getState().createBackup();
    useStore.getState().updatePersonalInfo({ name: 'after' });
    const id = useStore.getState().backups[0].id;
    useStore.getState().restoreBackup(id);
    expect(useStore.getState().profile.personalInfo.name).toBe('before');
    useStore.getState().deleteBackup(id);
    await whenPersisted();
    expect(await db.backups.count()).toBe(0);
    expect((await loadAll()).profile?.personalInfo.name).toBe('before');
  });
});

describe('vault lock', () => {
  const ITER = 1000;
  const SECRET = 'sk-plain-SECRET-9876';

  const rowsText = async () => JSON.stringify(await db.keys.toArray());

  it('stores only ciphertext in Dexie while the vault is on', async () => {
    useStore.getState().updateApiKeys({ openai: [{ id: 'k', name: 'K', key: SECRET }] });
    await whenPersisted();
    expect(await rowsText()).toContain(SECRET);

    await useStore.getState().enableVault('passphrase', ITER);
    await whenPersisted();
    const rows = await db.keys.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].key.startsWith('enc:v1:')).toBe(true);
    expect(await rowsText()).not.toContain(SECRET);
    expect(await db.settings.get('vault')).toBeDefined();

    // edits while unlocked are sealed too
    useStore.getState().updateApiKeys({ groq: [{ id: 'g', name: 'G', key: 'gsk-OTHER-5555' }] });
    await whenPersisted();
    expect(await rowsText()).not.toContain('gsk-OTHER');

    await useStore.getState().lockVault();
    await whenPersisted();
    expect(await rowsText()).not.toContain(SECRET);
  });

  it('locks again after a reload and unlocks with the passphrase', async () => {
    useStore.getState().updateApiKeys({ openai: [{ id: 'k', name: 'K', key: SECRET }] });
    await useStore.getState().enableVault('passphrase', ITER);
    await whenPersisted();

    setSessionKey(null);
    await useStore.getState().hydrate();
    const s = useStore.getState();
    expect(s.vault.unlocked).toBe(false);
    expect(parseKeys(s.apiKeys.openai)).toEqual([]);

    s.updateApiKeys({ openai: [{ id: 'x', name: 'X', key: 'sk-new' }] });
    expect(JSON.stringify(useStore.getState().apiKeys)).not.toContain('sk-new');

    await expect(s.unlockVault('wrong')).rejects.toBeInstanceOf(WrongPassphraseError);
    await useStore.getState().unlockVault('passphrase');
    expect(parseKeys(useStore.getState().apiKeys.openai).map((k) => k.key)).toEqual([SECRET]);
    await whenPersisted();
    expect(await rowsText()).not.toContain(SECRET);
  });

  it('changes the passphrase and turns the vault off', async () => {
    useStore.getState().updateApiKeys({ openai: [{ id: 'k', name: 'K', key: SECRET }] });
    await useStore.getState().enableVault('passphrase', ITER);
    await useStore.getState().changeVaultPassphrase('passphrase', 'new passphrase');
    await whenPersisted();
    expect(await rowsText()).not.toContain(SECRET);

    await useStore.getState().lockVault();
    await expect(useStore.getState().disableVault('passphrase')).rejects.toBeInstanceOf(WrongPassphraseError);
    await useStore.getState().disableVault('new passphrase');
    await whenPersisted();
    expect(await rowsText()).toContain(SECRET);
    expect(await db.settings.get('vault')).toBeUndefined();
  });
});

describe('stored pdfs', () => {
  const bytes = new Uint8Array([0, 1, 2, 37, 80, 68, 70, 45, 255]);
  const resume = { id: 'r1', jobDescription: 'JD', content: '{}', createdAt: '2026-01-01T00:00:00.000Z' };

  it('returns the exact bytes that were saved', async () => {
    await savePdf('r1', bytes);
    const got = await getPdf('r1');
    expect(Array.from(got!)).toEqual(Array.from(bytes));
    expect(await getPdf('missing')).toBeUndefined();
  });

  it('keeps stored pdfs when resumes are saved', async () => {
    await savePdf('r1', bytes);
    await saveResumes([resume]);
    expect(Array.from((await getPdf('r1'))!)).toEqual(Array.from(bytes));
  });

  it('keeps existing resumes when upgrading a v1 database', async () => {
    await whenPersisted();
    db.close();
    await Dexie.delete('skilldb');

    const v1 = new Dexie('skilldb');
    v1.version(1).stores({
      profile: 'id',
      resumes: 'id, createdAt',
      keys: 'id, providerId',
      settings: 'key',
      backups: 'id, timestamp',
    });
    await v1.table('resumes').put(resume);
    v1.close();

    try {
      await db.open();
      expect(await db.resumes.get('r1')).toEqual(resume);
      await savePdf('r1', bytes);
      expect(Array.from((await getPdf('r1'))!)).toEqual(Array.from(bytes));
    } finally {
      if (!db.isOpen()) await db.open();
    }
  });
});
