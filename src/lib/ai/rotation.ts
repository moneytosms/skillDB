import type { ApiKeyList } from '../../store/useStore';
import { isEncrypted } from '../vault';
import { classifyError, isRotatable } from './errors';

export type RotationPolicy = 'priority' | 'round-robin';
export type KeyRef = { id: string; key: string };

/** Enabled, non-empty keys in priority order. Vault ciphertext (`enc:`) is never a usable key. */
export function parseKeys(keysInput: ApiKeyList | undefined): KeyRef[] {
  if (typeof keysInput === 'string') {
    return keysInput.split(',').map((k) => k.trim()).filter((k) => k && !isEncrypted(k)).map((key) => ({ id: key, key }));
  }
  if (Array.isArray(keysInput)) {
    return keysInput
      .filter((k) => k.enabled !== false)
      .map((k) => ({ id: k.id, key: (k.key || '').trim() }))
      .filter((k) => k.key.length > 0 && !isEncrypted(k.key));
  }
  return [];
}

// In-memory per session; round-robin only needs to spread load, not survive reloads.
const cursors = new Map<string, number>();

export function orderKeys(providerName: string, keys: KeyRef[], policy: RotationPolicy = 'priority'): KeyRef[] {
  if (policy !== 'round-robin' || keys.length < 2) return keys;
  const start = cursors.get(providerName) ?? 0;
  cursors.set(providerName, start + 1);
  const i = start % keys.length;
  return [...keys.slice(i), ...keys.slice(0, i)];
}

export async function executeWithRotation<T>(
  providerName: string,
  keysInput: ApiKeyList | undefined,
  operation: (key: string, keyId: string) => Promise<T>,
  opts: { keyOptional?: boolean; policy?: RotationPolicy } = {},
): Promise<T> {
  const keys = parseKeys(keysInput);
  if (keys.length === 0 && opts.keyOptional) return operation('', '');
  if (keys.length === 0) throw new Error(`No ${providerName.toUpperCase()} API key found. Please add it in settings.`);

  let lastError: unknown = null;
  for (const { id, key } of orderKeys(providerName, keys, opts.policy)) {
    try {
      return await operation(key, id);
    } catch (error) {
      lastError = error;
      if (!isRotatable(classifyError(error))) throw error;
      console.warn(`[${providerName}] Key hit a limit or was rejected, trying the next key...`);
    }
  }
  throw lastError;
}
