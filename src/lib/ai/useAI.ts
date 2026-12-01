import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureVaultUnlocked } from '../../store/useStore';
import { classifyError } from './errors';

export function useAI() {
  const controllerRef = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const run = useCallback(async <T,>(fn: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRunning(true);
    try {
      // A locked vault asks for the passphrase first; cancelling ends the run quietly, like Stop.
      if (!(await ensureVaultUnlocked()) || controller.signal.aborted) return undefined;
      return await fn(controller.signal);
    } catch (err) {
      // A stopped run resolves quietly instead of surfacing an error.
      if (controller.signal.aborted || classifyError(err) === 'aborted') return undefined;
      throw err;
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setRunning(false);
      }
    }
  }, []);

  return { run, stop, running };
}

export function aiErrorMessage(err: unknown): string {
  switch (classifyError(err)) {
    case 'rate_limit':
      return 'Rate limit reached on every key. Try again in a minute.';
    case 'quota':
      return 'Out of credits on every key.';
    case 'auth':
      return 'The provider rejected your key. Check Settings > Providers & Keys.';
    case 'cors_blocked':
      return 'The endpoint blocked this site (CORS) or is not running. See its setup steps in Settings > Providers & Keys.';
    case 'network':
      return 'Network error. Check your connection.';
    default:
      return err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.';
  }
}
