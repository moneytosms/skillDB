import { beforeEach, describe, expect, it } from 'vitest';
import { useStore, whenPersisted } from '../store/useStore';
import { apiKeysToRows, db, loadAll, MAX_BACKUPS, rowsToApiKeys } from './db';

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
      openai: [],
      anthropic: [],
      groq: [{ id: 'c', name: 'C', key: 'kc' }],
    };
    const rows = apiKeysToRows(keys);
    expect(rows.map((r) => [r.providerId, r.priority])).toEqual([
      ['gemini', 0],
      ['gemini', 1],
      ['groq', 0],
    ]);
    expect(rowsToApiKeys([...rows].reverse())).toEqual(keys);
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
