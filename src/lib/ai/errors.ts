export type AIErrorKind = 'rate_limit' | 'quota' | 'auth' | 'network' | 'cors_blocked' | 'aborted' | 'unknown';

const getStatus = (err: any): number | undefined => {
  const status = err?.statusCode ?? err?.status ?? err?.response?.status;
  return typeof status === 'number' ? status : undefined;
};

export function classifyError(err: unknown): AIErrorKind {
  const e = err as any;
  if (!e) return 'unknown';

  // AI SDK wraps retried failures in a RetryError; classify the last attempt.
  if (e.lastError && e !== e.lastError) return classifyError(e.lastError);

  if (e.name === 'AbortError') return 'aborted';
  if (e.name === 'CorsBlockedError') return 'cors_blocked';

  const status = getStatus(e);
  const msg = String(e.message ?? '').toLowerCase();

  if (status === 429) return 'rate_limit';
  if (status === 402 || /quota|credit|billing/.test(msg)) return 'quota';
  if (status === 401 || status === 403) return 'auth';
  // Gemini answers a bad key with 400 API_KEY_INVALID.
  if (status === 400 && /api.?key/.test(msg)) return 'auth';
  if (e instanceof TypeError && /fetch|network|load failed/.test(msg)) return 'network';

  if (e.cause && e.cause !== e) {
    const inner = classifyError(e.cause);
    if (inner !== 'unknown') return inner;
  }
  return 'unknown';
}

export function isRotatable(kind: AIErrorKind): boolean {
  return kind === 'rate_limit' || kind === 'quota' || kind === 'auth';
}
