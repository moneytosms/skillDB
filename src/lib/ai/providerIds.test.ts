import { describe, expect, it } from 'vitest';
import { PROVIDER_FLAGS, PROVIDER_IDS, PROVIDER_NAMES } from './providerIds';
import { PROVIDERS } from './providers';

describe('providerIds', () => {
  it('matches the PROVIDERS keys, in the same order', () => {
    expect([...PROVIDER_IDS]).toEqual(Object.keys(PROVIDERS));
  });

  it('PROVIDER_FLAGS mirrors the baseURL and keyOptional of PROVIDERS', () => {
    for (const id of PROVIDER_IDS) {
      const def: { baseURL: string; keyOptional?: boolean } = PROVIDERS[id];
      expect(PROVIDER_FLAGS[id].baseURL).toBe(def.baseURL);
      expect(PROVIDER_FLAGS[id].keyOptional ?? false).toBe(def.keyOptional ?? false);
    }
  });

  it('has a display name per provider that equals PROVIDERS[id].name', () => {
    for (const id of PROVIDER_IDS) {
      expect(PROVIDER_NAMES[id]).toBe(PROVIDERS[id].name);
    }
    expect(Object.keys(PROVIDER_NAMES).sort()).toEqual([...PROVIDER_IDS].sort());
  });
});
