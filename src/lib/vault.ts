// Passphrase lock for API keys: PBKDF2-SHA256 -> AES-GCM 256, WebCrypto only.
// Protects keys at rest; the derived key lives in memory for the session only.

export const VAULT_ITERATIONS = 600_000;
export const ENC_PREFIX = 'enc:v1:';
const CHECK_VALUE = 'skilldb-vault-check';

export type VaultMeta = { v: 1; salt: string; iterations: number; check: string };
export type EncryptedBlob = { v: 1; salt: string; iterations: number; iv: string; ct: string };

export class WrongPassphraseError extends Error {
  constructor() {
    super('Wrong passphrase.');
    this.name = 'WrongPassphraseError';
  }
}

const toB64 = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};

const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Returns `<iv>:<ct>` in base64. */
export async function encryptString(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return `${toB64(iv)}:${toB64(new Uint8Array(ct))}`;
}

/** Throws WrongPassphraseError when the key does not match. */
export async function decryptString(key: CryptoKey, payload: string): Promise<string> {
  const [iv, ct] = payload.split(':');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct));
    return new TextDecoder().decode(pt);
  } catch {
    throw new WrongPassphraseError();
  }
}

export const isEncrypted = (value: string | undefined) => !!value && value.startsWith('enc:');

export const sealKey = async (key: CryptoKey, plaintext: string) => ENC_PREFIX + (await encryptString(key, plaintext));

export const openKey = (key: CryptoKey, sealed: string) => decryptString(key, sealed.slice(ENC_PREFIX.length));

export async function createVault(passphrase: string, iterations = VAULT_ITERATIONS): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, iterations);
  const check = await encryptString(key, CHECK_VALUE);
  return { meta: { v: 1, salt: toB64(salt), iterations, check }, key };
}

export async function unlockVault(passphrase: string, meta: VaultMeta): Promise<CryptoKey> {
  const key = await deriveKey(passphrase, fromB64(meta.salt), meta.iterations);
  if ((await decryptString(key, meta.check)) !== CHECK_VALUE) throw new WrongPassphraseError();
  return key;
}

/** Self-contained passphrase encryption for exports (independent of the vault). */
export async function encryptBlob(passphrase: string, plaintext: string, iterations = VAULT_ITERATIONS): Promise<EncryptedBlob> {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, iterations);
  const [iv, ct] = (await encryptString(key, plaintext)).split(':');
  return { v: 1, salt: toB64(salt), iterations, iv, ct };
}

export async function decryptBlob(blob: EncryptedBlob, passphrase: string): Promise<string> {
  const key = await deriveKey(passphrase, fromB64(blob.salt), blob.iterations);
  return decryptString(key, `${blob.iv}:${blob.ct}`);
}

// Session key: memory only, never persisted. A reload locks the vault again.
let sessionKey: CryptoKey | null = null;
export const getSessionKey = () => sessionKey;
export const setSessionKey = (key: CryptoKey | null) => {
  sessionKey = key;
};
