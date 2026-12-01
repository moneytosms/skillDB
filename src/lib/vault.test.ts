import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createVault, decryptBlob, encryptBlob, ENC_PREFIX, openKey, sealKey, unlockVault, WrongPassphraseError } from './vault';
import { useAI } from './ai/useAI';
import { settleUnlockPrompt, useStore, whenPersisted } from '../store/useStore';
import { db } from './db';

const ITER = 1000;

describe('vault crypto', () => {
  it('round-trips a key through the vault', async () => {
    const { meta, key } = await createVault('correct horse', ITER);
    const sealed = await sealKey(key, 'sk-secret-1234');
    expect(sealed.startsWith(ENC_PREFIX)).toBe(true);
    expect(sealed).not.toContain('sk-secret');
    const again = await unlockVault('correct horse', meta);
    expect(await openKey(again, sealed)).toBe('sk-secret-1234');
  });

  it('rejects a wrong passphrase cleanly', async () => {
    const { meta } = await createVault('correct horse', ITER);
    await expect(unlockVault('wrong horse', meta)).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('round-trips an export blob and rejects a wrong passphrase', async () => {
    const blob = await encryptBlob('export pass', 'payload', ITER);
    expect(await decryptBlob(blob, 'export pass')).toBe('payload');
    await expect(decryptBlob(blob, 'nope')).rejects.toBeInstanceOf(WrongPassphraseError);
  });
});

describe('useAI vault gate', () => {
  const initial = useStore.getState();

  beforeEach(async () => {
    await whenPersisted();
    useStore.setState(initial, true);
    await whenPersisted();
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('waits for unlock on the first run and does not prompt on the second', async () => {
    const s = useStore.getState();
    s.updateApiKeys({ openai: [{ id: 'k', name: 'K', key: 'sk-1' }] });
    await s.enableVault('passphrase', ITER);
    await useStore.getState().lockVault();
    expect(useStore.getState().vault.unlocked).toBe(false);

    const { result } = renderHook(() => useAI());
    let first!: Promise<string | undefined>;
    act(() => {
      first = result.current.run(async () => 'done');
    });
    await act(async () => {});
    expect(useStore.getState().unlockPromptOpen).toBe(true);

    let settled = false;
    void first.then(() => (settled = true));
    await act(async () => {});
    expect(settled).toBe(false);

    await act(async () => {
      await useStore.getState().unlockVault('passphrase');
      settleUnlockPrompt(true);
    });
    await expect(first).resolves.toBe('done');
    expect(useStore.getState().unlockPromptOpen).toBe(false);

    let second!: Promise<string | undefined>;
    await act(async () => {
      second = result.current.run(async () => 'again');
      await second;
    });
    await expect(second).resolves.toBe('again');
    expect(useStore.getState().unlockPromptOpen).toBe(false);
  });

  it('resolves the run as undefined when the prompt is cancelled', async () => {
    await useStore.getState().enableVault('passphrase', ITER);
    await useStore.getState().lockVault();
    const { result } = renderHook(() => useAI());
    let run!: Promise<string | undefined>;
    act(() => {
      run = result.current.run(async () => 'done');
    });
    await act(async () => {});
    expect(useStore.getState().unlockPromptOpen).toBe(true);
    await act(async () => settleUnlockPrompt(false));
    await expect(run).resolves.toBeUndefined();
  });
});
