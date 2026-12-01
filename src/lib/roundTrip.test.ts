import { beforeEach, describe, expect, it } from 'vitest';
import v1 from '../test/fixtures/v1-export.json';
import { DEFAULT_PREFERENCES, useStore, whenPersisted, type GeneratedResume } from '../store/useStore';
import { db, loadAll } from './db';
import { buildExport, DEFAULT_GROUPS, detectImport, detectImportText } from './exportData';
import { normalizeProfile } from './profile';

const initial = useStore.getState();
const fixture = (v1 as any).state;

const reset = async () => {
  await whenPersisted();
  useStore.setState(initial, true);
  await whenPersisted();
  await Promise.all(db.tables.map((t) => t.clear()));
};

const seed = async () => {
  useStore.setState({
    profile: normalizeProfile(fixture.profile),
    resumes: fixture.resumes as GeneratedResume[],
    preferences: { ...DEFAULT_PREFERENCES, ...fixture.preferences },
  });
  await whenPersisted();
};

beforeEach(reset);

describe('export then import', () => {
  it('restores an identical database', async () => {
    await seed();
    const before = await loadAll();
    const file = JSON.stringify(buildExport(useStore.getState(), DEFAULT_GROUPS));

    await reset();
    const detected = detectImport(JSON.parse(file));
    if (detected.kind !== 'skilldb') throw new Error(`expected a skillDB export, got ${detected.kind}`);
    const { profile, resumes, preferences } = detected.payload;
    useStore.getState().applyImportResult(profile!, { resumes, preferences });
    await whenPersisted();

    const after = await loadAll();
    expect(after.profile).toEqual(before.profile);
    expect(after.resumes).toEqual(before.resumes);
    expect(after.preferences).toEqual(before.preferences);
    expect(after.apiKeys).toEqual(before.apiKeys);
  });

  it('writes nothing for an invalid file', async () => {
    await seed();
    const before = await loadAll();
    const stateBefore = useStore.getState();

    for (const text of ['not json', '{"format":"skilldb","version":3,"data":{}}', '{"hello":"world"}', '{"profile":{"experience":"nope"}}']) {
      expect(detectImportText(text).kind).toBe('invalid');
    }
    await whenPersisted();

    expect(useStore.getState()).toBe(stateBefore);
    expect(await loadAll()).toEqual(before);
  });
});

describe('applyImportResult', () => {
  it('saves a snapshot first that restores the previous profile', async () => {
    await seed();
    const previous = useStore.getState().profile;
    const incoming = { ...previous, skills: [] };

    const backupId = useStore.getState().applyImportResult(incoming);
    await whenPersisted();
    expect(useStore.getState().backups.map((b) => b.id)).toEqual([backupId]);
    expect((await loadAll()).profile.skills).toEqual([]);

    useStore.getState().restoreBackup(backupId);
    await whenPersisted();
    expect(useStore.getState().profile).toEqual(previous);
    expect((await loadAll()).profile).toEqual(previous);
  });

  it('merges resumes by id without deleting any', async () => {
    await seed();
    const existing = useStore.getState().resumes;
    const updated = { ...existing[0], jobDescription: 'Updated' };
    const added = { ...existing[0], id: 'res-new', createdAt: new Date(0).toISOString() } as GeneratedResume;

    useStore.getState().applyImportResult(useStore.getState().profile, { resumes: [updated, added] });
    const ids = useStore.getState().resumes.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([...existing.map((r) => r.id), 'res-new']));
    expect(ids).toHaveLength(existing.length + 1);
    expect(useStore.getState().resumes.find((r) => r.id === existing[0].id)?.jobDescription).toBe('Updated');
  });
});
