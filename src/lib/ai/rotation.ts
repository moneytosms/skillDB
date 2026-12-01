import type { ApiKeyList } from '../../store/useStore';
import { classifyError, isRotatable } from './errors';

export function parseKeys(keysInput: ApiKeyList | undefined): string[] {
  if (typeof keysInput === 'string') {
    return keysInput.split(',').map((k) => k.trim()).filter((k) => k.length > 0);
  }
  if (Array.isArray(keysInput)) {
    return keysInput
      .map((k) => (typeof k === 'string' ? (k as string).trim() : (k.key || '').trim()))
      .filter((k) => k.length > 0);
  }
  return [];
}

export async function executeWithRotation<T>(
  providerName: string,
  keysInput: ApiKeyList | undefined,
  operation: (key: string) => Promise<T>,
  keyOptional = false,
): Promise<T> {
  const keys = parseKeys(keysInput);
  if (keys.length === 0 && keyOptional) return operation('');
  if (keys.length === 0) throw new Error(`No ${providerName.toUpperCase()} API key found. Please add it in settings.`);

  // Shuffle the keys to balance load
  const availableKeys = [...keys].sort(() => Math.random() - 0.5);
  let lastError: unknown = null;

  for (const key of availableKeys) {
    try {
      return await operation(key);
    } catch (error) {
      lastError = error;
      if (isRotatable(classifyError(error)) && availableKeys.length > 1) {
        console.warn(`[${providerName}] Key hit a limit or was rejected, rotating to next key...`);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}
